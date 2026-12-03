import { useState } from 'react';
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
  recogeLaVueltaDeGoogleConSuCuenta,
} from '../../utils/googleOAuth';
import { claveDelErrorDeApple } from '../../utils/erroresDeApple';
import { registraElFallo } from '../../utils/registraElFallo';
import customToast from '../../utils/toast';
import { getApiBaseUrl } from '../../composition/http';
import { useVueltaSinEntrar } from '../../hooks/useVueltaSinEntrar';
import { useTrasEntrarConApple } from '../../hooks/useTrasEntrarConApple';
import LogoDeApple from './LogoDeApple';

/**
 * El tamaño, igual que el de Google (`GoogleSignInButton`): los dos botones van
 * uno encima del otro y Apple pide que el suyo no sea más pequeño que los demás.
 * Lo vigila un test.
 */
export const TAMANO_DEL_BOTON_DE_PROVEEDOR =
  'w-full min-h-11 flex items-center justify-center gap-2 py-3 px-3 whitespace-nowrap rounded-none font-semibold text-sm';

/**
 * «Iniciar sesión con Apple» (ADR-016). Negro en el tema claro y blanco en el
 * oscuro (HIG), con el logo propio, sin cargar nada de fuera. Va ENCIMA del de
 * Google en todas las pantallas que lo tienen.
 *
 * No se pinta sin `VITE_APPLE_SERVICES_ID`, ni en la app de iOS sin su plugin
 * nativo: allí el WebView no puede ir a appleid.apple.com.
 *
 * @param {{label?: string, disabled?: boolean}} props
 */
const AppleSignInButton = ({ label, disabled = false }) => {
  const modo = comoEntrarConApple();
  // Sin Apple aquí no se pinta, ni toca la sesión: las pantallas que lo llevan
  // se siguen pintando igual sin él
  if (!modo) return null;
  return <BotonDeApple modo={modo} label={label} disabled={disabled} />;
};

/** El botón, ya con Apple disponible (`modo`). */
const BotonDeApple = ({ modo, label, disabled }) => {
  const { t } = useTranslation('auth');
  const location = useLocation();
  const trasEntrar = useTrasEntrarConApple();
  // Una sola ida a la vez: otra pisaría el state y el nonce de la primera
  const [yendo, setYendo] = useState(false);

  // Dentro de la app de Android salir a Apple no descarga la página: si se
  // vuelve sin haber entrado, el botón sirve otra vez (ADR-014)
  useVueltaSinEntrar(yendo && modo === 'web', () => setYendo(false));

  const vaPorLaWeb = async () => {
    const url = await construyeLaIdaAApple('login', getApiBaseUrl());
    // Si se vino al login desde una página que lo pide (confirmar el cambio de
    // correo), a ella se vuelve: la misma marca que usa Google. Solo con la ida
    // ya preparada: si prepararla falla, no queda una vuelta guardada sin ida
    guardaLaVueltaDeGoogle(location.state?.from);
    globalThis.location.href = url;
  };

  const entraConLaHojaNativa = async () => {
    let credencial;
    try {
      credencial = await entraConAppleNativo();
    } catch (error) {
      setYendo(false);
      // Cerrar la hoja no es un fallo: no se avisa
      if (esCancelacionDeApple(error)) return;
      throw error;
    }
    // La misma página de vuelta que por la web, con el mismo filtro: se guarda
    // y se recoge aquí mismo, porque la página no se va
    guardaLaVueltaDeGoogle(location.state?.from);
    const vuelta = recogeLaVueltaDeGoogleConSuCuenta();
    try {
      // Diferido: la composición no entra en el trozo de las pantallas de acceso
      const { appleLoginUseCase } = await import('../../composition');
      trasEntrar(await appleLoginUseCase.execute(credencial), vuelta);
    } catch (error) {
      setYendo(false);
      registraElFallo(
        'AppleSignInButton.native-sign-in-error',
        'Apple native sign-in error:',
        error,
      );
      customToast.error(t(claveDelErrorDeApple(error, 'login')));
    }
  };

  const handleClick = async () => {
    setYendo(true);
    try {
      if (modo === 'nativo') await entraConLaHojaNativa();
      else await vaPorLaWeb();
    } catch (error) {
      registraElFallo(
        'AppleSignInButton.apple-sign-in-start-error',
        'Apple sign-in start error:',
        error,
      );
      customToast.error(t('apple.genericError'));
      setYendo(false);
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
