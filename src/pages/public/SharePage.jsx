import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import BlockLoader from '../../components/ui/BlockLoader';
import { Wordmark } from '../../components/ui/BrandMark';
import InsigniaDeLaAppStore from '../../components/ui/InsigniaDeLaAppStore';
import BotonDeGooglePlay from '../../components/invite_link/BotonDeGooglePlay';
import BotonAbrirEnLaApp from '../../components/ui/BotonAbrirEnLaApp';
import {
  AL_PULSAR_BOTON,
  AL_PULSAR_ENLACE,
  PRINCIPAL,
  SECUNDARIO,
} from '../../components/ui/clasesDeBoton';
import { useCargaCancelableEffect } from '../../hooks/useCargaCancelableEffect';
import { useAuth } from '../../hooks/useAuth';
import { useTema } from '../../hooks/useTema';
import { verCompartidoUseCase } from '../../composition/compartidos';
import {
  EstadoDelCompartido,
  ProblemaDelCompartido,
} from '../../domain/value_objects/Compartido';
import { seOfreceLaAppStore } from '../../utils/tiendaDeApple';
import { seOfreceGooglePlay } from '../../utils/tiendaDeGooglePlay';
import { esLaAppDeLasTiendas } from '../../utils/standalone';
import { estadoParaAbrirLoCompartido } from '../../utils/pestanaDeLoCompartido';
import { estadoParaElLogin } from '../../utils/vueltaTrasEntrar';
import {
  guardaLaEntradaPorEnlace,
  tomaLaEntradaPorEnlace,
} from '../../utils/entradaPorEnlace';

// Si no se sabe aún si hay sesión, cuánto se espera antes de ofrecer entrar: que
// nunca se quede sin salida, y que quien tiene sesión no vea parpadear los botones
const TOPE_DE_LA_SESION_MS = 3000;

// Qué se ha compartido, para la frase de quien lo comparte: por su tipo, y una
// clasificación de un partido (de la Ryder) es un partido. Un tipo que no se
// conoce, una clasificación
const queSeComparte = ({ tipo, alcance }) => {
  if (tipo === 'SCORECARD' || tipo === 'STATS') return tipo;
  return alcance === 'RYDER_MATCH' ? 'MATCH' : 'STANDINGS';
};

// La imagen de la web para compartir: la que se pinta si la de lo compartido no carga
const IMAGEN_GENERICA = '/images/compartir/comebackgolf-1200x630.png';

/** El logo grande de arriba (el nombre en una línea, en la tinta del tema). */
const Logo = () => (
  <Wordmark
    forma="linea"
    title="Comeback Golf"
    className="mx-auto h-[76px] w-[300px] max-w-full"
  />
);

/** Las tiendas: la App Store (no en Android) y Google Play (solo en Android). */
const Tiendas = () => (
  <div className="mt-6 grid justify-items-center gap-3">
    {seOfreceLaAppStore(false) && <InsigniaDeLaAppStore alto={52} />}
    <BotonDeGooglePlay />
  </div>
);

/**
 * La imagen compartida, solo la del tema que se ve (en claro todo claro), con
 * prioridad: la del otro tema no se pide hasta que haga falta. Si no carga, la del
 * otro tema; si tampoco, la genérica de la web; si tampoco, nada.
 */
const ImagenCompartida = ({ imagenes, alt }) => {
  const { tema } = useTema();
  const [fallidas, setFallidas] = useState(() => new Set());
  const [primera, segunda] =
    tema === 'oscuro'
      ? [imagenes.dark, imagenes.light]
      : [imagenes.light, imagenes.dark];
  const src = [primera, segunda, IMAGEN_GENERICA].find(
    (url) => !fallidas.has(url),
  );
  if (!src) return null;
  return (
    <img
      src={src}
      alt={alt}
      width={1200}
      height={630}
      fetchPriority="high"
      referrerPolicy="no-referrer"
      onError={() => setFallidas((antes) => new Set(antes).add(src))}
      className="block h-auto w-full rounded-2xl"
    />
  );
};

/**
 * La página de lo compartido por WhatsApp, `/c/:token` (ADR-069 del backend,
 * casos C y E; artboard `movil-enlace`). Pública, como la de un enlace de
 * invitación (`useAuth`, sin echar a /login): enseña la imagen, quién la comparte
 * y las tiendas; si la API da una pantalla que la enseña (solo con sesión),
 * «Ver en Comeback Golf». Si ya no existe (o el token no vale), la genérica con
 * las tiendas; sin red o con otro fallo, su aviso y «Reintentar».
 *
 * Siempre hay salida: con sesión, «Ir a Comeback Golf» cuando no hay pantalla
 * que abrir. Sin sesión, «Iniciar sesión» y «Crear cuenta» (D4 del Kind: en el
 * ordenador y en Android no había por dónde entrar), que vuelven aquí al terminar,
 * registro y Google incluidos (la vuelta se apunta como la de `/i/`). Con tiendas,
 * tras ellas y los dos secundarios; sin tienda que ofrecer (Android, o dentro de
 * la app, sin «Descarga la app»), «Iniciar sesión» es el principal. Mientras no
 * se sabe si hay sesión, no salen (no parpadean), y si tarda, tras un tope sí.
 * Fuera de la app y si existe, «Abrir en la app» (ADR-021).
 * Sin la cabecera de la aplicación: el diseño lleva el logo grande, y la marca
 * pide uno solo por vista (DECISIÓN).
 *
 * El token se queda en la barra (sin él no hay página): Sentry lo tapa, Replay no
 * graba aquí (`llevaSuTokenEnLaBarra`) y la página no manda Referer.
 */
const PaginaDelCompartido = ({ token }) => {
  const { t } = useTranslation('invitations');
  const { user, loading: sinSaberLaSesion } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const enLaApp = esLaAppDeLasTiendas();
  const hayTienda =
    !enLaApp && (seOfreceLaAppStore(false) || seOfreceGooglePlay());
  const quienMira = user?.id ?? null;
  const [tardaLaSesion, setTardaLaSesion] = useState(false);
  useEffect(() => {
    if (!sinSaberLaSesion) return undefined;
    const espera = setTimeout(
      () => setTardaLaSesion(true),
      TOPE_DE_LA_SESION_MS,
    );
    return () => clearTimeout(espera);
  }, [sinSaberLaSesion]);
  // Ya con sesión, la vuelta apuntada a esta página se gasta
  useEffect(() => {
    if (!sinSaberLaSesion && user)
      tomaLaEntradaPorEnlace(token, Date.now(), 'c');
  }, [sinSaberLaSesion, user, token]);
  const [lectura, setLectura] = useState({ ficha: null, problema: null });
  const { cargando, recargar } = useCargaCancelableEffect(
    () => verCompartidoUseCase.execute(token),
    // Y otra vez cuando se sabe quién mira: con sesión, la API da su pantalla
    [token, quienMira],
    {
      alCargar: (datos) => setLectura({ ficha: datos, problema: null }),
      // Una recarga que falla deja la ficha que había (la de sin sesión)
      alFallar: (error, { silenciosa }) => {
        if (silenciosa) return;
        setLectura((antes) =>
          antes.ficha
            ? antes
            : {
                ficha: null,
                problema: error?.problem ?? ProblemaDelCompartido.UNKNOWN,
              },
        );
      },
    },
  );
  const { ficha, problema } = lectura;
  const conImagen =
    ficha?.estado === EstadoDelCompartido.OK &&
    Boolean(ficha.imagenes?.light && ficha.imagenes?.dark);

  // Reintentar quita el aviso y enseña la espera hasta que llegue
  const reintenta = () => {
    setLectura({ ficha: null, problema: null });
    recargar();
  };
  const botonDeReintentar = (
    <button
      type="button"
      disabled={cargando}
      onClick={reintenta}
      className={`mt-6 w-full px-5 py-3 ${SECUNDARIO} ${AL_PULSAR_BOTON}`}
    >
      {t('share.retry')}
    </button>
  );
  // Con las tiendas también: en `/c/` el aviso de abajo no sale en el móvil, y
  // un fallo al cargar no puede dejarle sin dónde bajarla. Fuera del `alert`:
  // no son parte de lo que se anuncia
  const aviso = (clave) => (
    <>
      <section role="alert">
        <h1 className="text-2xl font-black text-tinta">
          {t(`share.${clave}.title`)}
        </h1>
        <p className="mt-3 text-tinta-suave">{t(`share.${clave}.body`)}</p>
        {botonDeReintentar}
      </section>
      {!enLaApp && <Tiendas />}
    </>
  );
  // La salida a la aplicación: a la pantalla de lo compartido si la API la da; si
  // no, con sesión, a su panel
  // Con el `state` de lo compartido: la pestaña de una partida rápida (abría en la
  // anotación) o, en la clasificación de un torneo, volver a su ficha (la de una Ryder
  // volvía a la agenda; Agustín, 18 dic 2026)
  const salida = (rutaParaAbrir) => {
    if (rutaParaAbrir) {
      return {
        ruta: rutaParaAbrir,
        texto: t('share.open.inApp'),
        state: estadoParaAbrirLoCompartido(ficha),
      };
    }
    if (user) return { ruta: '/dashboard', texto: t('share.goToApp') };
    return null;
  };
  // Al login o al registro, volviendo aquí al terminar: la vuelta apuntada (el
  // registro y Google no traen `from`) y, al login, también su `state`
  const vaA = (ruta) => {
    guardaLaEntradaPorEnlace({ token, tipo: 'c' });
    navigate(ruta, { state: estadoParaElLogin(location) });
  };
  const paraEntrar = (
    <>
      <button
        type="button"
        onClick={() => vaA('/login')}
        className={`${hayTienda ? `mt-4 ${SECUNDARIO}` : `mt-6 ${PRINCIPAL}`} w-full px-5 py-3 ${AL_PULSAR_BOTON}`}
      >
        {t('inviteLink.actions.signIn')}
      </button>
      <button
        type="button"
        onClick={() => vaA('/register')}
        className={`mt-3 w-full px-5 py-3 ${SECUNDARIO} ${AL_PULSAR_BOTON}`}
      >
        {t('inviteLink.actions.signUp')}
      </button>
    </>
  );
  const seSabeLaSesion = !sinSaberLaSesion || tardaLaSesion;
  const botones = (rutaParaAbrir) => {
    const destino = salida(rutaParaAbrir);
    return (
      <>
        {destino && (
          <Link
            to={destino.ruta}
            state={destino.state}
            className={`mt-6 block w-full px-5 py-3 text-center ${PRINCIPAL} ${AL_PULSAR_ENLACE}`}
          >
            {destino.texto}
          </Link>
        )}
        {!enLaApp && <Tiendas />}
        {/* Sin destino es que no hay sesión: entonces, entrar (sabiéndolo ya) */}
        {!destino && seSabeLaSesion && paraEntrar}
        {/* En el navegador: en el iPhone siempre, en Android si la tiene. Solo si
            existe (uno que ya no existe no tiene nada que abrir), y lo último: en
            Android aparece tras preguntar a Chrome y así no empuja nada */}
        {ficha?.estado === EstadoDelCompartido.OK && (
          <BotonAbrirEnLaApp tipo="c" token={token} className="mt-4" />
        )}
      </>
    );
  };

  let contenido;
  if (cargando && !ficha && !problema) {
    contenido = <BlockLoader texto={t('share.loading')} />;
  } else if (problema === ProblemaDelCompartido.OFFLINE) {
    contenido = aviso('offline');
  } else if (problema === ProblemaDelCompartido.UNKNOWN) {
    contenido = aviso('error');
  } else if (!conImagen) {
    contenido = (
      <section>
        <h1 className="text-[2rem] leading-tight font-black tracking-tight text-tinta">
          {t('share.generic.title')}
        </h1>
        <p className="mt-3 font-medium text-tinta-suave">
          {t(enLaApp ? 'share.generic.bodyInApp' : 'share.generic.body')}
        </p>
        {/* Un compartido que existe sin imagen que enseñar sigue llevando a su
            pantalla; uno que ya no existe no trae ninguna */}
        {botones(ficha?.rutaParaAbrir ?? null)}
      </section>
    );
  } else {
    const quien = ficha.quienComparte;
    contenido = (
      <section>
        <ImagenCompartida
          imagenes={ficha.imagenes}
          alt={ficha.titulo || ficha.etiqueta || ''}
        />
        {(ficha.etiqueta || ficha.chip) && (
          <p className="mt-6 text-[0.8125rem] font-extrabold tracking-[0.1em] text-tinta-suave uppercase">
            {[ficha.etiqueta, ficha.chip].filter(Boolean).join(' · ')}
          </p>
        )}
        <h1 className="mt-2 text-[2rem] leading-tight font-black tracking-tight text-tinta">
          {t('share.open.title')}
        </h1>
        <p className="mt-3 font-medium text-tinta">
          {quien
            ? t(`share.sharedWithYou.${queSeComparte(ficha)}`, { name: quien })
            : t('share.sharedWithYou.anonymous')}
        </p>
        {!enLaApp && (
          <p className="mt-1 font-medium text-tinta-suave">
            {t('share.open.hint')}
          </p>
        )}
        {botones(ficha.rutaParaAbrir)}
      </section>
    );
  }

  return (
    <div className="flex min-h-screen w-full flex-col bg-fondo text-tinta">
      {/* Que no se indexe (el Worker también manda noindex a los robots) y que el
          token no salga en el Referer. React 19 los lleva al <head> mientras la
          página está montada */}
      <meta name="robots" content="noindex" />
      <meta name="referrer" content="no-referrer" />
      {/* Arriba, el hueco de la barra de estado: dentro de la app (y en la web añadida
          a la pantalla de inicio) la página empieza debajo de la hora */}
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-[calc(2.5rem+env(safe-area-inset-top))] pb-8">
        <Logo />
        <div className="mt-8">{contenido}</div>
      </main>
      <footer className="pb-[calc(1.75rem+env(safe-area-inset-bottom))] text-center text-sm font-semibold text-tinta">
        {t('share.footer')}
      </footer>
    </div>
  );
};

/**
 * Una instancia por compartido: de `/c/A` a `/c/B` en la misma pestaña no queda
 * nada de A.
 */
const SharePage = () => {
  const { token } = useParams();
  return <PaginaDelCompartido key={token} token={token} />;
};

export default SharePage;
