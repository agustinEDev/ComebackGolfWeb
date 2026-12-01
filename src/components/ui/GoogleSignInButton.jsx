import { AL_PASAR } from './clasesDeComportamiento';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useLocation } from 'react-router';
import {
  buildGoogleOAuthUrl,
  guardaLaVueltaDeGoogle,
} from '../../utils/googleOAuth';
import customToast from '../../utils/toast';

const GoogleSignInButton = ({ flow = 'login', label, disabled = false }) => {
  const { t } = useTranslation('auth');
  const location = useLocation();

  const defaultLabel =
    flow === 'login'
      ? t('google.continueWithGoogle')
      : t('google.signUpWithGoogle');

  // Mientras se calcula el reto y se sale a Google, el botón queda desactivado: un
  // segundo clic generaría otro par de PKCE y pisaría el verifier del primero. React
  // pinta el cambio antes del siguiente clic (evento discreto), así que basta el
  // estado. Si aun así salieran dos idas, vale la última: cada una guarda su par
  // justo antes de navegar
  const [yendoAGoogle, setYendoAGoogle] = useState(false);

  // Si la página sigue aquí y vuelve a verse, no se entró: el botón sirve otra
  // vez. Pasa dentro de la app de las tiendas (ADR-014), donde Google se abre en
  // una pestaña del navegador por encima y esta página no se descarga, y en un
  // navegador que la recupera de su caché al volver atrás
  useEffect(() => {
    if (!yendoAGoogle) return undefined;
    const alVerse = () => {
      if (document.visibilityState === 'visible') setYendoAGoogle(false);
    };
    const alRecuperarse = (evento) => {
      if (evento.persisted) setYendoAGoogle(false);
    };
    document.addEventListener('visibilitychange', alVerse);
    globalThis.addEventListener('pageshow', alRecuperarse);
    return () => {
      document.removeEventListener('visibilitychange', alVerse);
      globalThis.removeEventListener('pageshow', alRecuperarse);
    };
  }, [yendoAGoogle]);

  // Asíncrono: el reto de PKCE se calcula con `crypto.subtle` (fase 3)
  const handleClick = async () => {
    setYendoAGoogle(true);
    try {
      // Si se vino al login desde una página que lo pide (confirmar el cambio de
      // correo), a ella se vuelve tras Google (BE #753). La guardada por una
      // redirección dura no se toca aquí: la usa y la gasta la vuelta de Google
      guardaLaVueltaDeGoogle(location.state?.from);
      window.location.href = await buildGoogleOAuthUrl(flow);
    } catch (error) {
      console.error('Google OAuth URL error:', error);
      customToast.error(t('google.genericError'));
      setYendoAGoogle(false);
    }
  };

  return (
    <motion.button
      type="button"
      onClick={handleClick}
      disabled={disabled || yendoAGoogle}
      whileHover={{ scale: disabled || yendoAGoogle ? 1 : 1.02 }}
      whileTap={{ scale: disabled || yendoAGoogle ? 1 : 0.98 }}
      className={`w-full flex items-center justify-center gap-2 py-3 px-3 whitespace-nowrap rounded-none bg-fondo text-tinta font-semibold text-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed ${AL_PASAR}`}
    >
      {/* Google logo SVG - official 4 colors */}
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
          fill="#4285F4"
        />
        <path
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          fill="#34A853"
        />
        <path
          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          fill="#FBBC05"
        />
        <path
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          fill="#EA4335"
        />
      </svg>
      {label || defaultLabel}
    </motion.button>
  );
};

export default GoogleSignInButton;
