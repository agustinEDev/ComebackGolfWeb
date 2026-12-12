import { useCallback, useEffect, useId, useRef, useState } from 'react';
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

// «Soy otra persona»: entrar sin ocupar un hueco
const NUEVO = '__nuevo__';
// Ninguno marcado a propósito: tras SLOT_TAKEN el que queda no se marca solo,
// porque el ocupado pudo ser justo el suyo
const NINGUNO = '';

const ESTADOS_CONOCIDOS = Object.values(InviteLinkState);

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
 * ADR-066 del backend). Pública: sin sesión enseña la ficha con «Crear cuenta»
 * e «Iniciar sesión», y apunta la entrada para volver aquí al terminar
 * (`utils/entradaPorEnlace`); con sesión, «Entrar», que se pulsa también al
 * volver (no entra sola). En una partida con huecos reservados, con sesión,
 * primero «¿Eres…?».
 */
const PaginaDelEnlace = ({ token }) => {
  // `auth`: el aviso de verificar el correo, que vuelve tras entrar
  const { t, i18n } = useTranslation(['invitations', 'common', 'auth']);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, loading, refetch } = useAuth();
  const grupo = useId();

  const quienMira = user?.id ?? null;
  // La vista previa, o su problema
  const [lectura, setLectura] = useState({ vista: null, problema: null });
  const { cargando, recargar } = useCargaCancelableEffect(
    () => previewInviteLinkUseCase.execute(token),
    // Y otra vez cuando se sabe quién mira: con sesión, la API dice si ya estaba
    // invitado (entra directo, sin aprobación); la primera puede salir anónima
    [token, quienMira],
    {
      alCargar: (datos) => setLectura({ vista: datos, problema: null }),
      // Una recarga silenciosa (tras SLOT_TAKEN) que falla deja la ficha que había
      alFallar: (error, { silenciosa }) => {
        if (!silenciosa)
          setLectura({ vista: null, problema: problemaDe(error) });
      },
    },
  );
  const { vista, problema: problemaAlVer } = lectura;
  const [eleccion, setEleccion] = useState(null);
  // El único hueco de la primera vista, que es el que viene marcado; una
  // recarga que lo cambie por otro no marca el nuevo (`null`: no había uno solo)
  const [unicoDelPrincipio, setUnicoDelPrincipio] = useState(undefined);
  if (vista && unicoDelPrincipio === undefined) {
    const deLaVista = vista.reservedSlots ?? [];
    setUnicoDelPrincipio(
      deLaVista.length === 1 ? deLaVista[0].participantId : null,
    );
  }
  const [enviando, setEnviando] = useState(false);
  const [problemaAlEntrar, setProblemaAlEntrar] = useState(null);
  // Lo que pide la API para entrar, y con qué hueco se intentaba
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

  const huecos = vista?.reservedSlots ?? [];
  // Un estado que no se conoce (o sin él) no deja hacer nada: el aviso genérico
  const estadoConocido = ESTADOS_CONOCIDOS.includes(vista?.state);
  const admiteNuevos = vista?.state === InviteLinkState.OPEN;
  const puedeEntrar =
    Boolean(vista) &&
    estadoConocido &&
    vista.state !== InviteLinkState.REVOKED &&
    (admiteNuevos || huecos.length > 0);
  // El hueco se elige con sesión: sin ella, se elige al volver
  const hayQueElegir = Boolean(user) && huecos.length > 0;
  // Con un solo hueco viene marcado (2.ª pasada): se puede cambiar a «otra
  // persona», y tras un SLOT_TAKEN no se marca nada solo
  const marcada =
    eleccion ??
    (huecos.length === 1 && huecos[0].participantId === unicoDelPrincipio
      ? unicoDelPrincipio
      : NINGUNO);
  const participantIdElegido = marcada && marcada !== NUEVO ? marcada : null;

  const entra = useCallback(
    async (participantId) => {
      if (!vista) return;
      setEnviando(true);
      setProblemaAlEntrar(null);
      try {
        const resultado = await joinByInviteLinkUseCase.execute(vista.token, {
          participantId,
        });
        if (!montada.current) return;
        setFalta(null);
        // Una solicitud no es estar dentro (W9): se queda aquí diciéndolo
        if (resultado.pendingApproval) {
          setSolicitudEnviada(true);
          return;
        }
        // Un solo aviso al entrar (2.ª pasada): quien acaba de crear la cuenta
        // traía «Cuenta creada», «Bienvenido» y «Verifica tu correo», y los
        // cuatro apilados tapaban «Anotar»
        customToast.dismiss();
        customToast.success(
          t(
            resultado.alreadyIn
              ? 'inviteLink.done.alreadyIn'
              : 'inviteLink.done.joined',
          ),
        );
        // Salvo «Verifica tu correo», que vuelve detrás si sigue sin verificar
        if (user?.email_verified === false) {
          customToast.info(t('auth:login.verifyEmailMessage'), {
            duration: 5000,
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
        // Otro lo ocupó: la lista de huecos ya no es la que se ve
        if (problema === InviteLinkProblem.SLOT_TAKEN) {
          setEleccion(NINGUNO);
          recargar({ silenciosa: true });
        }
      } finally {
        setEnviando(false);
      }
    },
    [vista, t, navigate, recargar, user],
  );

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
    // Con el hueco elegido ahora, aunque se cambiara mientras se completaba el perfil
    await entra(participantIdElegido);
  };

  const sinEleccion = hayQueElegir && marcada === NINGUNO;
  // Quién guardó el sitio (en una partida, su creador: solo él saca el enlace)
  // y para quién: el enlace puede llegarle a cualquiera, así que no se le dice
  // que el sitio es suyo
  const quienInvita = vista?.inviterName ?? null;
  const paraQuien =
    huecos.length > 0
      ? new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(
          huecos.map((h) => h.name),
        )
      : '';

  return (
    <div className="relative flex h-auto min-h-screen w-full flex-col bg-fondo">
      <div className="layout-container flex h-full grow flex-col">
        {/* Que no se indexe: robots.txt deja rastrear /i/ para que los robots de
            vista previa pidan la tarjeta (el Worker también manda noindex). React 19
            lo lleva al <head> mientras la página está montada */}
        <meta name="robots" content="noindex" />
        {user ? <HeaderAuth user={user} /> : <Header />}
        <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-8 pb-[calc(3rem+env(safe-area-inset-bottom))]">
          {cargando && !vista ? (
            <BlockLoader texto={t('inviteLink.loading')} />
          ) : problemaAlVer ? (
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
          ) : (
            <div className="grid gap-4">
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
                    {hayQueElegir && (
                      <section className="rounded-tarjeta border border-contorno bg-tarjeta p-5">
                        <h2
                          id={grupo}
                          className="text-lg font-semibold text-tinta"
                        >
                          {t('inviteLink.slots.legend')}
                        </h2>
                        <p className="mt-1 text-sm text-tinta-suave">
                          {quienInvita
                            ? t('inviteLink.slots.hintNamed', {
                                name: quienInvita,
                              })
                            : t('inviteLink.slots.hint')}
                        </p>
                        <div
                          role="radiogroup"
                          aria-labelledby={grupo}
                          className="mt-4 grid gap-2"
                        >
                          {[
                            ...huecos.map((h) => ({
                              valor: h.participantId,
                              texto: t('inviteLink.slots.slot', {
                                name: h.name,
                              }),
                            })),
                            ...(admiteNuevos
                              ? [
                                  {
                                    valor: NUEVO,
                                    texto: t('inviteLink.slots.newPlayer'),
                                  },
                                ]
                              : []),
                          ].map(({ valor, texto }) => (
                            <label
                              key={valor}
                              className="flex min-w-0 cursor-pointer items-center gap-3 rounded-lg border border-borde bg-fondo px-3 py-3 text-tinta"
                            >
                              <input
                                type="radio"
                                name="hueco"
                                value={valor}
                                checked={marcada === valor}
                                onChange={() => setEleccion(valor)}
                                className="size-5 shrink-0 accent-current"
                              />
                              <span className="min-w-0 break-words">
                                {texto}
                              </span>
                            </label>
                          ))}
                        </div>
                      </section>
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
                            disabled={enviando || sinEleccion}
                            onClick={() => entra(participantIdElegido)}
                            className={`w-full px-5 py-3 ${PRINCIPAL} ${AL_PULSAR_BOTON}`}
                          >
                            {enviando
                              ? t('inviteLink.actions.sending')
                              : t(
                                  vista.requiresApproval &&
                                    !participantIdElegido
                                    ? 'inviteLink.actions.requestJoin'
                                    : 'inviteLink.actions.join',
                                )}
                          </button>
                        ) : (
                          <>
                            {huecos.length > 0 && (
                              // Antes de crear la cuenta, que sepa que tiene
                              // sitio (2.ª pasada): la API ya da los huecos
                              <p className="font-semibold text-tinta">
                                {quienInvita
                                  ? t('inviteLink.slots.savedForNamed', {
                                      name: quienInvita,
                                      slots: paraQuien,
                                    })
                                  : t('inviteLink.slots.savedFor', {
                                      slots: paraQuien,
                                    })}
                              </p>
                            )}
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
                        {sinEleccion && !loading && (
                          <p className="text-sm text-tinta-suave">
                            {t('inviteLink.slots.chooseFirst')}
                          </p>
                        )}
                      </section>
                    )}
                  </>
                )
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
