import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import BlockLoader from '../../components/ui/BlockLoader';
import { Wordmark } from '../../components/ui/BrandMark';
import InsigniaDeLaAppStore from '../../components/ui/InsigniaDeLaAppStore';
import BotonDeGooglePlay from '../../components/invite_link/BotonDeGooglePlay';
import {
  AL_PULSAR_BOTON,
  AL_PULSAR_ENLACE,
  PRINCIPAL,
  SECUNDARIO,
} from '../../components/ui/clasesDeBoton';
import { useCargaCancelableEffect } from '../../hooks/useCargaCancelableEffect';
import { useAuth } from '../../hooks/useAuth';
import { verCompartidoUseCase } from '../../composition/compartidos';
// Sin usar nada de ella: la composition root ya va en el arranque, y alcanzarla
// entera desde aquí (como la página de un enlace) evita que el empaquetador saque
// del arranque trozos sueltos (el cliente de la API, el usuario) solo porque esta
// página usa algunos: cada trozo de más pesa en el presupuesto del arranque (#374)
import '../../composition';
import {
  EstadoDelCompartido,
  ProblemaDelCompartido,
} from '../../domain/value_objects/Compartido';
import { seOfreceLaAppStore } from '../../utils/tiendaDeApple';
import { esLaAppDeLasTiendas } from '../../utils/standalone';

// Qué se ha compartido, para la frase de quien lo comparte. Un partido (de la
// Ryder) lo dice su alcance; lo demás, su tipo. Uno que no se conoce, una
// clasificación
const QUE_SE_COMPARTE = new Set(['STANDINGS', 'SCORECARD', 'STATS']);
const queSeComparte = ({ tipo, alcance }) => {
  if (alcance === 'RYDER_MATCH') return 'MATCH';
  return QUE_SE_COMPARTE.has(tipo) ? tipo : 'STANDINGS';
};

/** El logo grande de arriba (el nombre en una línea, en la tinta del tema). */
const Logo = () => (
  <Wordmark
    forma="linea"
    title="Comeback Golf"
    className="mx-auto h-[76px] w-[300px] max-w-full"
  />
);

/** Las tiendas: la App Store (no en Android ni dentro de la app) y Google Play. */
const Tiendas = () => (
  <div className="mt-6 grid justify-items-center gap-3">
    {seOfreceLaAppStore(esLaAppDeLasTiendas()) && (
      <InsigniaDeLaAppStore alto={52} />
    )}
    <BotonDeGooglePlay />
  </div>
);

/**
 * La página de lo compartido por WhatsApp, `/c/:token` (ADR-068 del backend,
 * casos C y E; artboard `movil-enlace`). Pública, como la de un enlace de
 * invitación (`useAuth`, sin echar a /login): sin sesión enseña la imagen,
 * quién la comparte y las tiendas; con sesión y una pantalla que la enseñe,
 * además «Ver en Comeback Golf». Si ya no existe (o el token no vale), la
 * genérica con las tiendas; sin red, el aviso y «Reintentar».
 *
 * La imagen va en los dos temas, y se ve la del tema de quien la abre: en claro
 * todo claro, en oscuro todo oscuro. El token se queda en la barra (sin él no
 * hay página): Sentry lo tapa, Replay no graba aquí (`llevaSuTokenEnLaBarra`) y
 * la página no manda Referer.
 */
const PaginaDelCompartido = ({ token }) => {
  const { t } = useTranslation('invitations');
  const { user } = useAuth();
  const quienMira = user?.id ?? null;
  const [lectura, setLectura] = useState({ ficha: null, problema: null });
  const { cargando, recargar } = useCargaCancelableEffect(
    () => verCompartidoUseCase.execute(token),
    // Y otra vez cuando se sabe quién mira: con sesión, la API da su pantalla
    [token, quienMira],
    {
      alCargar: (datos) => setLectura({ ficha: datos, problema: null }),
      alFallar: (error, { silenciosa }) => {
        if (!silenciosa)
          setLectura({
            ficha: null,
            problema: error?.problem ?? ProblemaDelCompartido.UNKNOWN,
          });
      },
    },
  );
  const { ficha, problema } = lectura;
  const conImagen =
    ficha?.estado === EstadoDelCompartido.OK && Boolean(ficha.imagenes);

  const botonDeReintentar = (
    <button
      type="button"
      onClick={() => recargar()}
      className={`mt-6 w-full px-5 py-3 ${SECUNDARIO} ${AL_PULSAR_BOTON}`}
    >
      {t('share.retry')}
    </button>
  );

  let contenido;
  if (cargando && !ficha && !problema) {
    contenido = <BlockLoader texto={t('share.loading')} />;
  } else if (problema === ProblemaDelCompartido.OFFLINE) {
    contenido = (
      <section role="alert">
        <h1 className="text-2xl font-black text-tinta">
          {t('share.offline.title')}
        </h1>
        <p className="mt-3 text-tinta-suave">{t('share.offline.body')}</p>
        {botonDeReintentar}
      </section>
    );
  } else if (!conImagen) {
    contenido = (
      <section>
        <h1 className="text-[2rem] leading-tight font-black tracking-tight text-tinta">
          {t('share.generic.title')}
        </h1>
        <p className="mt-3 font-medium text-tinta-suave">
          {t('share.generic.body')}
        </p>
        <Tiendas />
        {problema === ProblemaDelCompartido.UNKNOWN && botonDeReintentar}
      </section>
    );
  } else {
    const alt = ficha.titulo || ficha.etiqueta || '';
    const quien = ficha.quienComparte;
    contenido = (
      <section>
        <div className="overflow-hidden rounded-2xl">
          {['light', 'dark'].map((tema) => (
            <img
              key={tema}
              src={ficha.imagenes[tema] ?? undefined}
              alt={alt}
              width={1200}
              height={630}
              loading="lazy"
              referrerPolicy="no-referrer"
              className={`block h-auto w-full ${tema === 'light' ? 'solo-claro' : 'solo-oscuro'}`}
            />
          ))}
        </div>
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
        <p className="mt-1 font-medium text-tinta-suave">
          {t('share.open.hint')}
        </p>
        {user && ficha.rutaParaAbrir && (
          <Link
            to={ficha.rutaParaAbrir}
            className={`mt-6 block w-full px-5 py-3 text-center ${PRINCIPAL} ${AL_PULSAR_ENLACE}`}
          >
            {t('share.open.inApp')}
          </Link>
        )}
        <Tiendas />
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
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-10 pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <Logo />
        <div className="mt-8">{contenido}</div>
      </main>
      <footer className="pb-[calc(1.75rem+env(safe-area-inset-bottom))] text-center text-sm font-semibold text-tinta">
        comebackgolf.com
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
