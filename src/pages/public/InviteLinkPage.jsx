import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import Header from '../../components/layout/Header';
import HeaderAuth from '../../components/layout/HeaderAuth';
import Footer from '../../components/layout/Footer';
import BlockLoader from '../../components/ui/BlockLoader';
import FichaDelEnlace from '../../components/invite_link/FichaDelEnlace';
import DatoQueFalta from '../../components/invite_link/DatoQueFalta';
import {
  AL_PULSAR_BOTON,
  AL_PULSAR_ENLACE,
  PRINCIPAL,
  SECUNDARIO,
} from '../../components/ui/clasesDeBoton';
import { useAuth } from '../../hooks/useAuth';
import { useCargaCancelableEffect } from '../../hooks/useCargaCancelableEffect';
import {
  updateManualHandicapUseCase,
  updateUserProfileUseCase,
} from '../../composition';
import {
  joinByInviteLinkUseCase,
  previewInviteLinkUseCase,
} from '../../composition/enlacesDeInvitacion';
import {
  InviteLinkProblem,
  InviteLinkState,
  InviteTargetKind,
  esUnDatoQueFaltaEnElPerfil,
} from '../../domain/value_objects/InviteLink';
import {
  guardaLaEntradaPorEnlace,
  tomaLaEntradaPorEnlace,
} from '../../utils/entradaPorEnlace';
import { estadoParaElLogin } from '../../utils/vueltaTrasEntrar';
import customToast from '../../utils/toast';
import { nombreDeLaBarra } from '../../utils/nombreDeLaBarra';
import BotonDeGooglePlay from '../../components/invite_link/BotonDeGooglePlay';
import BotonAbrirEnLaApp from '../../components/ui/BotonAbrirEnLaApp';
import { esDispositivoIOS, esLaAppDeLasTiendas } from '../../utils/standalone';
import { ENLACE_DE_LA_APP_STORE } from '../../utils/tiendaDeApple';

// Aparte: la usa el arranque (el aviso de abajo), y así no cambia su reparto
const InsigniaDeLaAppStore = lazy(
  () => import('../../components/ui/InsigniaDeLaAppStore'),
);

const ESTADOS_CONOCIDOS = Object.values(InviteLinkState);
// Los motivos de no entrar que la ficha releída ya dice por sí misma
const OCULTOS_TRAS_RELEER = new Set([
  InviteLinkProblem.ALREADY_USED,
  InviteLinkProblem.ALREADY_PLAYING,
]);

const problemaDe = (error) => error?.problem ?? InviteLinkProblem.UNKNOWN;

/** Dentro del torneo o de la partida en que se ha entrado. */
const destinoDe = ({ targetKind, targetId }) => {
  const id = encodeURIComponent(targetId ?? '');
  return targetKind === InviteTargetKind.QUICK_MATCH
    ? `/quick-matches/${id}/scoring`
    : `/competitions/${id}`;
};

/**
 * La página de un enlace de invitación por WhatsApp, `/i/:token` (W6-W9,
 * ADR-066 y ADR-067 del backend). Pública: sin sesión enseña la ficha con
 * «Crear cuenta» e «Iniciar sesión», y apunta la entrada para volver aquí al
 * terminar (`utils/entradaPorEnlace`); con sesión, «Entrar», que se pulsa
 * también al volver (no entra sola). Uno personal lleva a su sitio sin elegir
 * nada, con la barra que le guardaron a la vista. Sin la app, el banner de la
 * App Store (y Google Play en Android), y en iOS su insignia; con
 * ella o en el iPhone, «Abrir en la app».
 */
const PaginaDelEnlace = ({ token }) => {
  // `auth`: el aviso de verificar el correo, que vuelve tras entrar
  const { t } = useTranslation(['invitations', 'common', 'auth']);
  const { t: tCampos } = useTranslation('golfCourses');
  const location = useLocation();
  const navigate = useNavigate();
  const { user, loading, refetch } = useAuth();

  const quienMira = user?.id ?? null;
  // La vista previa, o su problema
  const [lectura, setLectura] = useState({ vista: null, problema: null });
  const [problemaAlEntrar, setProblemaAlEntrar] = useState(null);
  const { cargando, recargar } = useCargaCancelableEffect(
    () => previewInviteLinkUseCase.execute(token),
    // Y otra vez cuando se sabe quién mira: con sesión, la API dice si ya estaba
    // invitado (entra directo, sin aprobación); la primera puede salir anónima
    [token, quienMira],
    {
      alCargar: (datos) => {
        setLectura({ vista: datos, problema: null });
        // Ya usado o ya dentro, y la ficha releída ya no deja entrar: ella
        // dice por qué, y el aviso no se repite (ni vuelve si reabre)
        if (datos?.state !== InviteLinkState.OPEN)
          setProblemaAlEntrar((antes) =>
            OCULTOS_TRAS_RELEER.has(antes) ? null : antes,
          );
      },
      // Una recarga silenciosa que falla deja la ficha que había
      alFallar: (error, { silenciosa }) => {
        if (!silenciosa)
          setLectura({ vista: null, problema: problemaDe(error) });
      },
    },
  );
  const { vista, problema: problemaAlVer } = lectura;
  const [enviando, setEnviando] = useState(false);
  // Lo que pide la API para entrar
  const [falta, setFalta] = useState(null);
  const [solicitudEnviada, setSolicitudEnviada] = useState(false);
  // Si la página sigue montada: al cambiar de enlace (otra instancia) o salir, una
  // entrada que acabe tarde no avisa ni navega
  const montada = useRef(true);
  useEffect(() => {
    montada.current = true;
    return () => {
      montada.current = false;
    };
  }, []);

  // Un estado que no se conoce (o sin él) no deja hacer nada: el aviso genérico.
  // Solo se entra con OPEN: USED, ALREADY_PLAYING, CLOSED, FULL y REVOKED dicen
  // por qué no (ADR-067)
  const estadoConocido = ESTADOS_CONOCIDOS.includes(vista?.state);
  const puedeEntrar =
    Boolean(vista) && estadoConocido && vista.state === InviteLinkState.OPEN;
  // La barra que le guardaron, en uno personal de partida. Se enseña fija: la
  // vista previa no trae las del campo para elegir otra. Solo sale con «Entrar»
  const suBarra =
    vista?.personal && vista.teeColor
      ? nombreDeLaBarra(tCampos, {
          color: vista.teeColor,
          gender: vista.teeGender,
        })
      : null;

  const entra = useCallback(async () => {
    if (!vista) return;
    setEnviando(true);
    setProblemaAlEntrar(null);
    try {
      const resultado = await joinByInviteLinkUseCase.execute(vista.token);
      if (!montada.current) return;
      setFalta(null);
      // Una solicitud no es estar dentro (W9): se queda aquí diciéndolo
      if (resultado.pendingApproval) {
        setSolicitudEnviada(true);
        return;
      }
      // Un solo aviso al entrar (2.ª pasada): quien acaba de crear la cuenta
      // traía «Cuenta creada», «Bienvenido» y «Verifica tu correo», y los
      // cuatro apilados tapaban «Anotar». Se quitan esos, por su id; los
      // demás avisos se quedan
      // Los ids, los de SignInForm y Register (sus tests fijan los mismos)
      customToast.dismiss('aviso-cuenta-creada');
      customToast.dismiss('aviso-bienvenida');
      customToast.success(
        t(
          resultado.alreadyIn
            ? 'inviteLink.done.alreadyIn'
            : 'inviteLink.done.joined',
        ),
      );
      // «Verifica tu correo», detrás, si sigue sin verificar: con su id, el
      // que hubiera se reemplaza en vez de apilarse
      if (user?.email_verified === false) {
        customToast.info(t('auth:login.verifyEmailMessage'), {
          duration: 5000,
          id: 'aviso-verifica-el-correo',
        });
      }
      navigate(destinoDe(resultado), { replace: true });
    } catch (error) {
      if (!montada.current) return;
      const problema = problemaDe(error);
      if (esUnDatoQueFaltaEnElPerfil(problema)) {
        setFalta(problema);
        return;
      }
      setFalta(null);
      setProblemaAlEntrar(problema);
      // Ya usado o ya dentro: la ficha se pone al día, sin espera
      if (
        problema === InviteLinkProblem.ALREADY_USED ||
        problema === InviteLinkProblem.ALREADY_PLAYING
      )
        recargar({ silenciosa: true });
    } finally {
      setEnviando(false);
    }
  }, [vista, t, navigate, user, recargar]);

  // De vuelta con sesión tras crear la cuenta o entrar, la entrada apuntada de
  // este enlace ya ha servido para volver aquí: se gasta, y NO entra sola (Agustín,
  // 11 dic 2026): quien vuelve pulsa «Entrar» o «Pedir entrar»
  useEffect(() => {
    if (!loading && user) tomaLaEntradaPorEnlace(token);
  }, [loading, user, token]);

  const vaA = (ruta, opciones) => {
    guardaLaEntradaPorEnlace({ token });
    navigate(ruta, opciones);
  };
  // Iniciar sesión volviendo aquí: también si la sesión caducó al ver o al entrar
  const iniciaSesion = () =>
    vaA('/login', { state: estadoParaElLogin(location) });
  const botonDeIniciarSesion = (
    <button
      type="button"
      onClick={iniciaSesion}
      className={`mt-4 w-full px-5 py-3 ${SECUNDARIO} ${AL_PULSAR_BOTON}`}
    >
      {t('inviteLink.actions.signIn')}
    </button>
  );

  const guardaLoQueFalta = async (valor) => {
    if (falta === InviteLinkProblem.GENDER_REQUIRED) {
      await updateUserProfileUseCase.execute(user.id, { gender: valor });
    } else {
      await updateManualHandicapUseCase.execute({
        userId: user.id,
        handicap: valor,
      });
    }
    // Para que la sesión sepa el dato nuevo, como el perfil, y sin que un fallo
    // al refrescar estropee la entrada
    Promise.resolve(refetch?.()).catch(() => {});
    await entra();
  };

  // El banner de la App Store (Smart App Banner, R16): sin la app, «Ver» la
  // instala; con ella, «Abrir» le pasa este enlace. Solo mientras la página está
  // montada (React 19 lo lleva al <head>), que es donde Replay no graba
  // El id, el de la insignia de la landing: sin él, sin banner
  const idDeLaApp = /id(\d+)/.exec(ENLACE_DE_LA_APP_STORE)?.[1];
  const deLaApp = `app-id=${idDeLaApp}${
    vista?.token
      ? `, app-argument=${globalThis.location.origin}/i/${vista.token}`
      : ''
  }`;

  return (
    <div className="relative flex h-auto min-h-screen w-full flex-col bg-fondo">
      <div className="layout-container flex h-full grow flex-col">
        {/* Que no se indexe: robots.txt deja rastrear /i/ para que los robots de
            vista previa pidan la tarjeta (el Worker también manda noindex). React 19
            lo lleva al <head> mientras la página está montada */}
        <meta name="robots" content="noindex" />
        {idDeLaApp && <meta name="apple-itunes-app" content={deLaApp} />}
        {user ? <HeaderAuth user={user} /> : <Header />}
        <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-8 pb-[calc(3rem+env(safe-area-inset-bottom))]">
          {cargando && !vista ? (
            <BlockLoader texto={t('inviteLink.loading')} />
          ) : problemaAlVer ? (
            // Con Google Play también aquí: en `/i/` el aviso de abajo no sale en
            // Android, y un enlace que falla no puede dejarle sin dónde bajarla
            <div className="grid gap-4">
              <section className="rounded-tarjeta border border-contorno bg-tarjeta p-5">
                <h1 className="text-xl font-bold text-tinta">
                  {t(`inviteLink.problems.${problemaAlVer}`)}
                </h1>
                {problemaAlVer === InviteLinkProblem.NOT_FOUND && (
                  <p className="mt-2 text-tinta-suave">
                    {t('inviteLink.problems.NOT_FOUND_HINT')}
                  </p>
                )}
                {problemaAlVer === InviteLinkProblem.SESSION_EXPIRED &&
                  botonDeIniciarSesion}
                {(problemaAlVer === InviteLinkProblem.UNKNOWN ||
                  problemaAlVer === InviteLinkProblem.OFFLINE) && (
                  <button
                    type="button"
                    onClick={() => recargar()}
                    className={`mt-4 w-full px-5 py-3 ${SECUNDARIO} ${AL_PULSAR_BOTON}`}
                  >
                    {t('inviteLink.actions.retry')}
                  </button>
                )}
              </section>
              <BotonDeGooglePlay />
            </div>
          ) : (
            <div className="grid gap-4">
              <BotonDeGooglePlay />
              <FichaDelEnlace vista={vista} />

              {!puedeEntrar && (
                <p className="rounded-tarjeta border border-contorno bg-tarjeta p-5 font-semibold text-tinta">
                  {t(
                    `inviteLink.problems.${estadoConocido ? vista.state : InviteLinkProblem.UNKNOWN}`,
                  )}
                </p>
              )}

              {solicitudEnviada ? (
                <section
                  role="status"
                  className="rounded-tarjeta bg-exito-suave p-5 text-tinta"
                >
                  <h2 className="text-lg font-semibold">
                    {t('inviteLink.done.requestSentTitle')}
                  </h2>
                  <p className="mt-1">{t('inviteLink.done.requestSent')}</p>
                  <p className="mt-1 text-sm">
                    {t('inviteLink.done.requestSentHint')}
                  </p>
                  <Link
                    to="/dashboard"
                    className={`mt-4 block w-full px-5 py-3 ${SECUNDARIO} ${AL_PULSAR_ENLACE}`}
                  >
                    {t('inviteLink.actions.goHome')}
                  </Link>
                </section>
              ) : (
                puedeEntrar && (
                  <>
                    {suBarra && (
                      <p className="rounded-tarjeta border border-contorno bg-tarjeta p-5 text-tinta">
                        {t('inviteLink.personal.tee', { tee: suBarra })}
                      </p>
                    )}

                    {falta && user ? (
                      <DatoQueFalta
                        // Un campo nuevo para cada dato: el género no pasa al hándicap
                        key={falta}
                        falta={falta}
                        enviando={enviando}
                        onGuardar={guardaLoQueFalta}
                      />
                    ) : (
                      <section className="grid gap-3">
                        {loading ? (
                          <BlockLoader texto={t('common:loading')} sinRelleno />
                        ) : user ? (
                          <button
                            type="button"
                            disabled={enviando}
                            onClick={() => entra()}
                            className={`w-full px-5 py-3 ${PRINCIPAL} ${AL_PULSAR_BOTON}`}
                          >
                            {enviando
                              ? t('inviteLink.actions.sending')
                              : t(
                                  vista.requiresApproval
                                    ? 'inviteLink.actions.requestJoin'
                                    : 'inviteLink.actions.join',
                                )}
                          </button>
                        ) : (
                          <>
                            <p className="text-sm text-tinta-suave">
                              {t('inviteLink.actions.signInHint')}
                            </p>
                            <button
                              type="button"
                              onClick={() => vaA('/register')}
                              className={`w-full px-5 py-3 ${PRINCIPAL} ${AL_PULSAR_BOTON}`}
                            >
                              {t('inviteLink.actions.signUp')}
                            </button>
                            <button
                              type="button"
                              onClick={iniciaSesion}
                              className={`w-full px-5 py-3 ${SECUNDARIO} ${AL_PULSAR_BOTON}`}
                            >
                              {t('inviteLink.actions.signIn')}
                            </button>
                          </>
                        )}
                      </section>
                    )}
                  </>
                )
              )}

              {/* En el navegador: en el iPhone siempre, en Android si la tiene. Solo
                  si se puede usar, con el token que da la API (como el banner), y
                  tras los botones: en Android aparece tarde y así no empuja nada */}
              {puedeEntrar && (
                <BotonAbrirEnLaApp tipo="i" token={vista.token} />
              )}
              {/* La App Store en iOS fuera de la app, también en el iPad que se
                  declara Mac: el banner de Safari puede no salir (cerrado, otro
                  navegador) y app.comebackgolf.com manda a www a quien dice ser un
                  Mac. Al final: no empuja nada */}
              {esDispositivoIOS() && !esLaAppDeLasTiendas() && (
                <div className="justify-self-center">
                  <Suspense fallback={null}>
                    <InsigniaDeLaAppStore alto={52} />
                  </Suspense>
                </div>
              )}

              {problemaAlEntrar && (
                <div>
                  <p
                    role="alert"
                    className="rounded-lg bg-error-suave px-3 py-2 text-sm text-error"
                  >
                    {t(`inviteLink.problems.${problemaAlEntrar}`)}
                  </p>
                  {problemaAlEntrar === InviteLinkProblem.SESSION_EXPIRED &&
                    botonDeIniciarSesion}
                  {problemaAlEntrar === InviteLinkProblem.TERMS_PENDING && (
                    // Al aceptarlos, de vuelta aquí
                    <Link
                      to="/accept-terms"
                      state={{ from: location }}
                      className={`mt-4 block w-full px-5 py-3 ${PRINCIPAL} ${AL_PULSAR_ENLACE}`}
                    >
                      {t('inviteLink.actions.acceptTerms')}
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}
        </main>
        <Footer />
      </div>
    </div>
  );
};

/**
 * Una instancia por enlace: de `/i/A` a `/i/B` en la misma pestaña no queda nada
 * de A (su ficha, lo elegido, su token para entrar).
 */
const InviteLinkPage = () => {
  const { token } = useParams();
  return <PaginaDelEnlace key={token} token={token} />;
};

export default InviteLinkPage;
