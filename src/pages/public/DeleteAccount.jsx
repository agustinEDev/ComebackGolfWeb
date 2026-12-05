import { useEffect, useId, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CheckCircle } from 'lucide-react';
import Header from '../../components/layout/Header';
import HeaderAuth from '../../components/layout/HeaderAuth';
import Footer from '../../components/layout/Footer';
import BlockLoader from '../../components/ui/BlockLoader';
import LoQueSigueEnJuego from '../../components/ui/LoQueSigueEnJuego';
import {
  AL_PULSAR_BOTON,
  AL_PULSAR_ENLACE,
  PELIGRO,
  PRINCIPAL,
  SECUNDARIO,
} from '../../components/ui/clasesDeBoton';
import { useAuth } from '../../hooks/useAuth';
import { useLogout } from '../../hooks/useLogout';
import {
  requestAccountDeletionCodeUseCase,
  deleteOwnAccountUseCase,
} from '../../composition';
import {
  bloqueosDelBorrado,
  claveDelErrorAlEliminar,
  claveDelErrorAlPedirElCodigo,
} from '../../utils/erroresDeBorrarYDenunciar';
import { estadoParaElLogin } from '../../utils/vueltaTrasEntrar';
import { inicioSinSesion } from '../../utils/standalone';
import { olvidaLoDeLaCuentaEnEsteMovil } from '../../utils/loDeLaCuentaEnEsteMovil';

/** Lo que se espera antes de poder pedir otro código. */
export const ESPERA_PARA_REENVIAR_S = 60;

const LO_QUE_PASA = ['now', 'kept', 'blocked', 'terms'];

const CAMPO =
  'bg-fondo w-full rounded-lg border border-borde px-3 py-2 text-base text-tinta focus:outline-none focus-visible:border-tinta';

/**
 * «Eliminar mi cuenta» (1 dic 2026). Pública a propósito: es la dirección que
 * pide Google Play para explicar cómo se borra una cuenta, y también donde quien
 * tiene sesión lo confirma (se llega desde el perfil).
 *
 * - Sin sesión: lo que pasa, «Entrar» (volviendo aquí) y el correo si no puede.
 * - Con contraseña: la contraseña. Sin ella (solo Google): un código por correo.
 * - Al terminar, el backend ya ha borrado las cookies: el dispositivo se limpia
 *   AL MOMENTO —por si se cierra la aplicación ahí mismo—, pero la página se
 *   queda para decir qué pasó, y «Ir al inicio» recarga.
 */
const DeleteAccount = () => {
  const { t, i18n } = useTranslation(['profile', 'common']);
  const location = useLocation();
  const { user, loading } = useAuth();
  const { logout } = useLogout();
  const [resultado, setResultado] = useState(null);

  // La sesión ya se limpió: se sale recargando a la portada (en la app, la suya)
  const irAlInicio = () => {
    globalThis.location.href = inicioSinSesion();
  };

  const alEliminar = async (r) => {
    // Primero lo que se ve: limpiar la sesión cambia la cabecera, no el resultado
    setResultado(r);
    // Lo que el móvil guardaba de esta cuenta y sobrevive a cerrar sesión (B5)
    olvidaLoDeLaCuentaEnEsteMovil(user?.id);
    await logout({ skipBackendCall: true, quedarseEnLaPagina: true });
  };

  // Con sesión, el título lo pinta la cabecera en el móvil: dos títulos de nivel 1 no
  const conSesion = Boolean(user) && !resultado;

  return (
    <div className="relative flex h-auto min-h-screen w-full flex-col bg-fondo">
      <div className="layout-container flex h-full grow flex-col">
        {conSesion ? <HeaderAuth user={user} /> : <Header />}
        <main className="flex-1 max-w-2xl mx-auto w-full px-4 pt-8 pb-[calc(3rem+env(safe-area-inset-bottom))]">
          <h1
            className={`${conSesion ? 'hidden md:block' : ''} text-2xl md:text-3xl font-bold text-tinta mb-4`}
          >
            {t('deleteAccount.title')}
          </h1>

          {resultado ? (
            <Resultado onInicio={irAlInicio} t={t} />
          ) : (
            <>
              <section className="mb-6">
                <p className="text-tinta mb-3">{t('deleteAccount.intro')}</p>
                <ul className="list-disc pl-5 space-y-2 text-tinta-suave">
                  {LO_QUE_PASA.map((clave) => (
                    <li key={clave}>
                      {t(`deleteAccount.whatHappens.${clave}`)}
                    </li>
                  ))}
                </ul>
                <Link
                  to="/privacy"
                  className="mt-3 inline-block text-sm font-semibold text-tinta underline"
                >
                  {t('deleteAccount.privacyLink')}
                </Link>
              </section>

              <section
                data-testid="eliminar-cuenta-accion"
                className="mb-6 rounded-tarjeta border border-contorno bg-tarjeta p-4"
              >
                {loading ? (
                  <BlockLoader texto={t('common:loading')} sinRelleno />
                ) : !user ? (
                  <SinSesion location={location} t={t} />
                ) : (
                  <Confirmacion
                    user={user}
                    alEliminar={alEliminar}
                    idioma={i18n?.language}
                    t={t}
                  />
                )}
              </section>

              <section>
                <h2 className="text-lg font-semibold text-tinta mb-2">
                  {t('deleteAccount.keepAccount.title')}
                </h2>
                <p className="text-sm text-tinta-suave break-words">
                  {t('deleteAccount.keepAccount.text')}
                </p>
              </section>
            </>
          )}
        </main>
        <Footer />
      </div>
    </div>
  );
};

const SinSesion = ({ location, t }) => (
  <div>
    {/* Tras entrar, de vuelta aquí: la misma vuelta que las rutas protegidas */}
    <Link
      to="/login"
      state={estadoParaElLogin(location)}
      className={`block w-full px-5 py-3 ${PRINCIPAL} ${AL_PULSAR_ENLACE}`}
    >
      {t('deleteAccount.signIn')}
    </Link>
    <p className="mt-3 text-sm text-tinta-suave break-words">
      {t('deleteAccount.cantSignIn')}
    </p>
  </div>
);

/**
 * La confirmación: la contraseña o, sin ella, el código del correo. Si el
 * backend dice que la cuenta sí tiene contraseña, se pasa a pedirla.
 */
const Confirmacion = ({ user, alEliminar, idioma, t }) => {
  // Se deduce en cada pintado: la copia sin conexión no guarda `has_password`, y al
  // confirmarse la sesión llega el de verdad. Sin saberlo, se pide la contraseña
  const [tieneContrasena, setTieneContrasena] = useState(false);
  // Y si la API dice que no la tiene (`CONFIRMATION_METHOD_MISMATCH` con la
  // contraseña), el código, aunque la copia del usuario no lo supiera
  const [sinContrasena, setSinContrasena] = useState(false);
  const conContrasena =
    tieneContrasena || (!sinContrasena && user?.has_password !== false);
  const [password, setPassword] = useState('');
  const [codigo, setCodigo] = useState('');
  const [codigoPedido, setCodigoPedido] = useState(false);
  const [pidiendo, setPidiendo] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  // Lo que impide eliminarla (409): se enseña hasta que se vuelve a intentar
  const [bloqueos, setBloqueos] = useState(null);
  const campo = useId();
  const delError = useId();

  // La cuenta atrás para reenviar el código, de segundo en segundo. Un solo
  // intervalo mientras dura, no uno por segundo
  const contando = segundos > 0;
  useEffect(() => {
    if (!contando) return undefined;
    const intervalo = setInterval(
      () => setSegundos((s) => Math.max(0, s - 1)),
      1000,
    );
    return () => clearInterval(intervalo);
  }, [contando]);

  const pideElCodigo = async () => {
    if (pidiendo || segundos > 0) return;
    setPidiendo(true);
    setError(null);
    try {
      await requestAccountDeletionCodeUseCase.execute();
      setCodigoPedido(true);
      setSegundos(ESPERA_PARA_REENVIAR_S);
    } catch (fallo) {
      const clave = claveDelErrorAlPedirElCodigo(fallo);
      if (fallo?.errorCode === 'ACCOUNT_HAS_PASSWORD') setTieneContrasena(true);
      setError(clave);
    } finally {
      setPidiendo(false);
    }
  };

  const elimina = async (e) => {
    e.preventDefault();
    if (enviando) return;
    if (!conContrasena && codigo.length !== 6) {
      setError('deleteAccount.errors.codeIncomplete');
      return;
    }
    setEnviando(true);
    setError(null);
    setBloqueos(null);
    let resultado;
    try {
      resultado = await deleteOwnAccountUseCase.execute(
        conContrasena ? { password } : { code: codigo },
      );
    } catch (fallo) {
      // En algo que no ha terminado: qué es y dónde, en vez de una línea de error
      const enJuego = bloqueosDelBorrado(fallo, idioma);
      if (enJuego) {
        setBloqueos(enJuego);
        setEnviando(false);
        return;
      }
      const clave = claveDelErrorAlEliminar(fallo);
      if (clave === 'deleteAccount.errors.methodMismatch') {
        // Se mandó lo que no era: se pasa al método de la cuenta y se explica
        if (conContrasena) {
          setSinContrasena(true);
          setTieneContrasena(false);
          setError('deleteAccount.errors.noPassword');
        } else {
          setTieneContrasena(true);
          setError('deleteAccount.errors.hasPassword');
        }
      } else {
        setError(clave);
      }
      setEnviando(false);
      return;
    }
    await alEliminar(resultado);
  };

  const aviso = error && (
    <p id={delError} role="alert" className="mt-2 text-sm text-error">
      {t(error)}
    </p>
  );

  const avisoDeBloqueo = bloqueos && (
    <div
      role="alert"
      data-testid="eliminar-cuenta-bloqueada"
      className="mt-3 flex gap-2 rounded-lg border border-aviso bg-aviso-suave p-3"
    >
      <AlertTriangle
        className="mt-0.5 h-5 w-5 flex-shrink-0 text-aviso"
        aria-hidden="true"
      />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-tinta">
          {t('deleteAccount.blocked.title')}
        </p>
        <p className="mt-1 text-sm text-tinta-suave">
          {t('deleteAccount.blocked.text')}
        </p>
        <LoQueSigueEnJuego bloqueos={bloqueos} conEnlaces />
      </div>
    </div>
  );

  // Sin contraseña y sin el código pedido: solo el botón de pedirlo
  if (!conContrasena && !codigoPedido) {
    return (
      <div>
        <p className="text-sm text-tinta-suave mb-3">
          {t('deleteAccount.codeExplanation')}
        </p>
        <button
          type="button"
          onClick={pideElCodigo}
          disabled={pidiendo}
          className={`w-full px-5 py-3 ${SECUNDARIO} ${AL_PULSAR_BOTON}`}
        >
          {pidiendo
            ? t('deleteAccount.sendingCode')
            : t('deleteAccount.sendCode')}
        </button>
        {aviso}
      </div>
    );
  }

  const listo = conContrasena ? password !== '' : codigo !== '';

  return (
    <form onSubmit={elimina} noValidate>
      {conContrasena ? (
        <>
          <label
            htmlFor={campo}
            className="block text-sm font-medium text-tinta mb-1"
          >
            {t('deleteAccount.passwordLabel')}
          </label>
          <input
            id={campo}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
            aria-invalid={error ? 'true' : 'false'}
            aria-describedby={error ? delError : undefined}
            className={CAMPO}
          />
        </>
      ) : (
        <>
          <p className="text-sm text-tinta-suave mb-3">
            {t('deleteAccount.codeSent')}
          </p>
          <label
            htmlFor={campo}
            className="block text-sm font-medium text-tinta mb-1"
          >
            {t('deleteAccount.codeLabel')}
          </label>
          <input
            id={campo}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            value={codigo}
            onChange={(e) => {
              setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6));
              setError(null);
            }}
            aria-invalid={error ? 'true' : 'false'}
            aria-describedby={error ? delError : undefined}
            className={`${CAMPO} tracking-[0.3em]`}
          />
        </>
      )}
      {aviso}
      {avisoDeBloqueo}
      <button
        type="submit"
        disabled={!listo || enviando}
        className={`mt-4 w-full px-5 py-3 ${PELIGRO} ${AL_PULSAR_BOTON}`}
      >
        {enviando ? t('deleteAccount.deleting') : t('deleteAccount.submit')}
      </button>
      {!conContrasena && (
        <button
          type="button"
          onClick={pideElCodigo}
          disabled={pidiendo || segundos > 0}
          className="mt-3 w-full text-sm font-semibold text-tinta underline enabled:cursor-pointer disabled:no-underline disabled:text-tinta-suave"
        >
          {segundos > 0
            ? t('deleteAccount.resendCodeIn', { segundos })
            : t('deleteAccount.resendCode')}
        </button>
      )}
    </form>
  );
};

// Siempre «eliminada»: desde el 2 dic 2026 no hay otro resultado
const Resultado = ({ onInicio, t }) => {
  return (
    <section
      data-testid="eliminar-cuenta-resultado"
      className="rounded-tarjeta border border-contorno bg-tarjeta p-6 text-center"
    >
      <CheckCircle
        className="mx-auto mb-3 h-10 w-10 text-exito"
        aria-hidden="true"
      />
      {/* Se anuncia al aparecer: el formulario desaparece y el foco con él */}
      <div role="status">
        <h2 className="text-xl font-bold text-tinta">
          {t('deleteAccount.result.deleted')}
        </h2>
      </div>
      <button
        type="button"
        onClick={onInicio}
        className={`mt-6 w-full px-5 py-3 ${PRINCIPAL} ${AL_PULSAR_BOTON}`}
      >
        {t('deleteAccount.goHome')}
      </button>
    </section>
  );
};

export default DeleteAccount;
