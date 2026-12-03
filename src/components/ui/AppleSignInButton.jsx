import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useLocation } from 'react-router';
import {
  comoEntrarConApple,
  construyeLaIdaAApple,
  entraConAppleNativo,
  esCancelacionDeApple,
} from '../../utils/appleSignIn';
import {
  guardaLaVueltaDeGoogle,
  miraLaVueltaDeGoogleConSuCuenta,
  recogeLaVueltaDeGoogleConSuCuenta,
} from '../../utils/googleOAuth';
import { claveDelErrorDeApple } from '../../utils/erroresDeApple';
import { registraElFallo } from '../../utils/registraElFallo';
import customToast from '../../utils/toast';
import { consultaLaSesion } from '../../services/sesionCompartida';
import { getApiBaseUrl } from '../../composition/http';
import { useVueltaSinEntrar } from '../../hooks/useVueltaSinEntrar';
import { useTrasEntrarConApple } from '../../hooks/useTrasEntrarConApple';
import LogoDeApple from './LogoDeApple';
import { TAMANO_DEL_BOTON_DE_PROVEEDOR } from './clasesDeBotonDeProveedor';

// El tamaño, el mismo que el de Google (`clasesDeBotonDeProveedor.js`)
export { TAMANO_DEL_BOTON_DE_PROVEEDOR };

/**
 * «Iniciar sesión con Apple» (ADR-016). Negro en el tema claro y blanco en el
 * oscuro (HIG), con el logo propio, sin cargar nada de fuera. Va ENCIMA del de
 * Google en todas las pantallas que lo tienen.
 *
 * Fuera de iOS no se pinta sin `VITE_APPLE_SERVICES_ID`. En la app de iOS
 * basta su plugin nativo (la hoja va con el bundle id), y sin él no se pinta:
 * allí el WebView no puede ir a appleid.apple.com.
 *
 * @param {{label?: string, disabled?: boolean, onEnCurso?: (enCurso: boolean) => void}} props
 */
const AppleSignInButton = ({ label, disabled = false, onEnCurso }) => {
  const modo = comoEntrarConApple();
  // Sin Apple aquí no se pinta, ni toca la sesión: las pantallas que lo llevan
  // se siguen pintando igual sin él
  if (!modo) return null;
  return (
    <BotonDeApple
      modo={modo}
      label={label}
      disabled={disabled}
      onEnCurso={onEnCurso}
    />
  );
};

/**
 * El intento de entrar con Apple más reciente, de cualquier botón (el de
 * entrar, el de registrarse, el de la portada). Lo que conteste uno anterior no
 * navega ni avisa; si entró, la API ya puso sus cookies, así que solo se vuelve
 * a leer la sesión compartida. Desmontar el botón no deja viejo su intento.
 */
let ultimoIntento = 0;

/**
 * Por la web, lo que se espera a que la página se vaya tras mandarla a Apple.
 * Si sigue a la vista y no se ha ido (Safari puede cancelar la navegación: le
 * pasó a un doble toque en el móvil, 2.100.0), el botón vuelve a servir.
 */
export const MARGEN_SIN_SALIR_MS = 4000;

/**
 * El botón, ya con Apple disponible (`modo`).
 * `onEnCurso(bool)`: avisa a la pantalla de que hay un intento en marcha, para
 * que no se pueda entrar a la vez por otro lado (el formulario de correo).
 */
const BotonDeApple = ({ modo, label, disabled, onEnCurso }) => {
  const { t } = useTranslation('auth');
  const location = useLocation();
  const trasEntrar = useTrasEntrarConApple();
  // Una sola ida a la vez: otra pisaría el state y el nonce de la primera.
  // `yendo` desactiva el botón al repintar; `enMarcha` corta ya el segundo
  // toque que llega antes de ese repintado (doble toque en el móvil, 2.100.0)
  const [yendo, setYendo] = useState(false);
  const enMarcha = useRef(false);
  // El plazo de «la página no se fue» (por la web), para poder cancelarlo
  const red = useRef(null);
  const quitaLaRed = () => {
    red.current?.();
    red.current = null;
  };
  /** El intento acabó sin irse de la página: el botón sirve otra vez. */
  const libera = () => {
    quitaLaRed();
    enMarcha.current = false;
    setYendo(false);
  };
  // Si el botón sigue en pantalla. Si no, la sesión que abrió su intento se
  // pone (usuario y CSRF: la API ya puso las cookies) y se vuelve a leer, pero
  // sin navegar ni avisar: la persona ya está en otra pantalla
  const montado = useRef(true);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      // El plazo de la web, si lo había: desmontado ya no hay botón que liberar
      red.current?.();
      red.current = null;
    };
  }, []);
  // El intento se avisa mientras dura, también por la web: mientras se prepara
  // la ida (el SHA-256 es asíncrono) y, en la app de Android, mientras Apple
  // está en la pestaña de encima y la página sigue aquí
  const avisaDelIntento = useEffectEvent((enCurso) => onEnCurso?.(enCurso));
  useEffect(() => {
    avisaDelIntento(yendo);
  }, [yendo]);

  // Dentro de la app de Android salir a Apple no descarga la página: si se
  // vuelve sin haber entrado, el botón sirve otra vez (ADR-014)
  useVueltaSinEntrar(yendo && modo === 'web', libera);
  const liberaAlVolver = useEffectEvent(() => libera());

  // Y en el navegador, al volver atrás con la página guardada (bfcache): la
  // página vuelve tal cual se fue, con el intento «en marcha». Sin esto el
  // formulario se quedaba bloqueado
  useEffect(() => {
    if (!yendo || modo !== 'web') return undefined;
    const alVolver = (evento) => {
      if (evento.persisted) liberaAlVolver();
    };
    globalThis.addEventListener('pageshow', alVolver);
    return () => globalThis.removeEventListener('pageshow', alVolver);
  }, [yendo, modo]);

  /**
   * Si a los `MARGEN_SIN_SALIR_MS` la página sigue a la vista y no empezó a
   * irse (`pagehide`, `beforeunload`), la navegación no ocurrió: el botón
   * vuelve a servir. Mientras la página se va, nunca.
   */
  const armaLaRed = () => {
    quitaLaRed();
    const seVa = () => quitaLaRed();
    const plazo = globalThis.setTimeout(() => {
      quitaLaRed();
      if (document.visibilityState === 'visible' && montado.current) libera();
    }, MARGEN_SIN_SALIR_MS);
    globalThis.addEventListener('pagehide', seVa);
    globalThis.addEventListener('beforeunload', seVa);
    red.current = () => {
      globalThis.clearTimeout(plazo);
      globalThis.removeEventListener('pagehide', seVa);
      globalThis.removeEventListener('beforeunload', seVa);
    };
  };

  const vaPorLaWeb = async () => {
    const url = await construyeLaIdaAApple('login', getApiBaseUrl());
    // Si se vino al login desde una página que lo pide (confirmar el cambio de
    // correo), a ella se vuelve: la misma marca que usa Google. Solo con la ida
    // ya preparada: si prepararla falla, no queda una vuelta guardada sin ida
    guardaLaVueltaDeGoogle(location.state?.from);
    globalThis.location.href = url;
    armaLaRed();
  };

  const entraConLaHojaNativa = async (este) => {
    const vigente = () => este === ultimoIntento;
    let credencial;
    try {
      credencial = await entraConAppleNativo();
    } catch (error) {
      if (!vigente()) return;
      libera();
      // Cerrar la hoja no es un fallo: no se avisa
      if (esCancelacionDeApple(error)) return;
      throw error;
    }
    if (!vigente()) return;
    // La misma página de vuelta que por la web, con el mismo filtro. Se mira
    // ahora y se gasta solo si entrar sale bien: si la API falla (un 429), el
    // reintento la sigue teniendo
    guardaLaVueltaDeGoogle(location.state?.from);
    const vuelta = miraLaVueltaDeGoogleConSuCuenta();
    try {
      // Diferido: la composición no entra en el trozo de las pantallas de acceso
      const { appleLoginUseCase } = await import('../../composition');
      const resultado = await appleLoginUseCase.execute(credencial);
      if (!vigente()) {
        // Otro intento empezó después: este no navega ni avisa, pero entró y la
        // API puso sus cookies; que la interfaz lo sepa
        consultaLaSesion({ forzar: true }).catch(() => {});
        return;
      }
      if (!montado.current) {
        // Se salió de la pantalla con la petición en vuelo: solo la sesión. La
        // página de vuelta guardada no se toca: puede ser ya de otra ida
        trasEntrar(resultado, vuelta, { soloLaSesion: true });
        consultaLaSesion({ forzar: true }).catch(() => {});
        return;
      }
      recogeLaVueltaDeGoogleConSuCuenta();
      trasEntrar(resultado, vuelta);
    } catch (error) {
      if (!vigente()) return;
      libera();
      registraElFallo(
        'AppleSignInButton.native-sign-in-error',
        'Apple native sign-in error:',
        error,
      );
      // Sin el botón, la persona ya está en otra pantalla: no se le avisa
      if (montado.current)
        customToast.error(t(claveDelErrorDeApple(error, 'login')));
    }
  };

  const handleClick = async () => {
    // El segundo toque antes de repintar no hace nada
    if (enMarcha.current) return;
    enMarcha.current = true;
    setYendo(true);
    try {
      // Solo la hoja nativa cuenta intentos: por la web la página se va
      if (modo === 'nativo') {
        ultimoIntento += 1;
        await entraConLaHojaNativa(ultimoIntento);
      } else await vaPorLaWeb();
    } catch (error) {
      registraElFallo(
        'AppleSignInButton.apple-sign-in-start-error',
        'Apple sign-in start error:',
        error,
      );
      if (montado.current) customToast.error(t('apple.genericError'));
      libera();
    }
  };

  const desactivado = disabled || yendo;
  return (
    <motion.button
      type="button"
      onClick={handleClick}
      disabled={desactivado}
      whileHover={{ scale: desactivado ? 1 : 1.02 }}
      whileTap={{ scale: desactivado ? 1 : 0.98 }}
      data-testid="boton-de-apple"
      className={`${TAMANO_DEL_BOTON_DE_PROVEEDOR} bg-apple text-sobre-apple transition-all duration-200 enabled:hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      <LogoDeApple className="shrink-0" tamano={18} />
      {label || t('apple.signIn')}
    </motion.button>
  );
};

export default AppleSignInButton;
