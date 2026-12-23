import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { appleLoginUseCase, linkAppleAccountUseCase } from '../composition';
import {
  compruebaLaVueltaDeApple,
  VUELTA_DE_APPLE_EN_LA_APP,
} from '../utils/appleSignIn';
import { recogeLaVueltaDeGoogleConSuCuenta } from '../utils/googleOAuth';
import {
  claveDelErrorDeApple,
  seArreglaEntrandoConCorreo,
} from '../utils/erroresDeApple';
import { stripSecretsFromAddressBar } from '../utils/stripSecretsFromAddressBar';
import { enlaceDeVueltaALaApp } from '../utils/enlaceDeVueltaALaApp';
import { esLaAppDeLasTiendas } from '../utils/standalone';
import { registraElFallo } from '../utils/registraElFallo';
import { saleA } from '../utils/saleA';
import customToast from '../utils/toast';
import { consultaLaSesion } from '../services/sesionCompartida';
import { useTrasEntrarConApple } from '../hooks/useTrasEntrarConApple';
import FullScreenLoader from '../components/ui/FullScreenLoader';
import EstadoDeAcceso from '../components/auth/EstadoDeAcceso';
import {
  BOTON_PRINCIPAL,
  ENLACE_PRINCIPAL,
} from '../components/auth/clasesDeAcceso';

/**
 * La vuelta de Apple (ADR-016): `/auth/apple/callback`, y `/auth/apple/app-callback`
 * en la app de Android. La API ya recibió el `form_post` de Apple y vuelve aquí
 * con `?ticket=…&state=…`, o con `?error=…` (con o sin state).
 *
 *   #   vuelta                                   | se hace
 *   ----|----------------------------------------|----------------------------------------
 *   1   cualquiera                               | el ticket y el state salen de la barra,
 *                                                | ANTES del POST
 *   2   state que no es el guardado              | error, y NO se llama a la API
 *   3   state de la app, en el navegador         | botón para devolverla a la app
 *   4   `error=user_cancelled_authorize`         | «cancelaste» (entrar o vincular), sin API
 *   5   otro `error`, o sin ticket               | error genérico, sin llamar a la API
 *   6   sin el nonce guardado                    | error, sin llamar a la API
 *   7   login                                    | POST /auth/apple {ticket, nonce}
 *   8   link                                     | POST /auth/apple/link; al perfil
 *   9   fallo de la API                          | su texto (erroresDeApple.js)
 *
 * Lo guardado (state y nonce) se gasta al comprobar la vuelta, salga bien o mal.
 */
const AppleCallback = () => {
  const { t } = useTranslation('auth');
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const trasEntrar = useTrasEntrarConApple();
  const hasProcessed = useRef(false);
  const [error, setError] = useState(null);
  const [flow, setFlow] = useState('login');
  const [conCorreo, setConCorreo] = useState(false);
  const [hayQueVolverALaApp, setHayQueVolverALaApp] = useState(false);
  const enlaceALaApp = useRef(null);

  // El ticket y el state, ya leídos por el router: fuera de la barra antes de
  // que Replay grabe el href y de que acaben en el Referer
  useEffect(() => {
    stripSecretsFromAddressBar();
  }, []);

  // Se procesa UNA vez: el ticket solo vale una, y lo guardado se gasta al leerlo
  const procesaLaVuelta = useEffectEvent(async () => {
    const ticket = searchParams.get('ticket');
    const errorParam = searchParams.get('error');
    const stateParam = searchParams.get('state');
    // Ya leídos: fuera de la barra ANTES de llamar a la API (el efecto de arriba
    // lo hace igual; aquí, por si el orden de los efectos cambiara)
    stripSecretsFromAddressBar();

    // La página de vuelta guardada al salir (confirmar el cambio de correo), la
    // misma que usa Google: se recoge siempre, para que no se quede guardada
    const vuelta = recogeLaVueltaDeGoogleConSuCuenta();

    const {
      flow: flujo,
      valid,
      deLaApp,
      nonce,
    } = compruebaLaVueltaDeApple(stateParam);
    setFlow(flujo);

    // La ida salió de la app de Android y la vuelta acabó en el navegador: aquí
    // no hay nonce, así que se devuelve a la app, que lo tiene (ADR-014)
    if (!valid && deLaApp && !esLaAppDeLasTiendas()) {
      const enlace = enlaceDeVueltaALaApp(
        searchParams,
        VUELTA_DE_APPLE_EN_LA_APP,
        ['ticket', 'error', 'state'],
      );
      if (enlace) {
        enlaceALaApp.current = enlace;
        setHayQueVolverALaApp(true);
        return;
      }
    }

    if (!valid) {
      setError(t('apple.callbackError'));
      return;
    }
    if (errorParam === 'user_cancelled_authorize') {
      setError(t(flujo === 'link' ? 'apple.cancelledLink' : 'apple.cancelled'));
      return;
    }
    if (errorParam || !ticket) {
      setError(t(flujo === 'link' ? 'apple.linkError' : 'apple.genericError'));
      return;
    }
    if (!nonce) {
      setError(
        t(flujo === 'link' ? 'apple.missingNonceLink' : 'apple.missingNonce'),
      );
      return;
    }

    try {
      if (flujo === 'link') {
        await linkAppleAccountUseCase.execute({ ticket, nonce });
        // La sesión otra vez, antes de volver al perfil: si no, la fila de Apple
        // diría «No conectada» hasta la próxima carga. Como `refetch` de
        // `useAuth`, pero sin montar `useAuth` aquí, que preguntaría por la sesión
        // al abrir también la vuelta de entrar, antes de tenerla. Si falla, el
        // vínculo está hecho igual
        try {
          await consultaLaSesion({ forzar: true });
        } catch (errorAlRecargar) {
          console.warn(
            '[AppleCallback] Session refresh after linking failed:',
            errorAlRecargar,
          );
        }
        customToast.success(t('apple.linkSuccess'));
        navigate('/profile/edit?seccion=cuentas', { replace: true });
        return;
      }
      trasEntrar(await appleLoginUseCase.execute({ ticket, nonce }), vuelta);
    } catch (err) {
      registraElFallo(
        'AppleCallback.apple-callback-error',
        'Apple sign-in callback error:',
        err,
      );
      setError(t(claveDelErrorDeApple(err, flujo)));
      setConCorreo(seArreglaEntrandoConCorreo(err));
    }
  });

  const fallaLaVuelta = useEffectEvent((error) => {
    registraElFallo(
      'AppleCallback.unexpected-error',
      'AppleCallback unexpected error:',
      error,
    );
    setError(t('apple.genericError'));
  });

  useEffect(() => {
    // StrictMode monta los efectos dos veces en desarrollo: solo la primera
    if (hasProcessed.current) return;
    hasProcessed.current = true;
    // Cualquier fallo antes de llegar a la API (leer lo guardado, la URL, el
    // almacenamiento bloqueado) acaba en la pantalla de error, nunca en una
    // espera sin fin (revisión de seguridad, M-2)
    procesaLaVuelta().catch(fallaLaVuelta);
  }, []);

  if (hayQueVolverALaApp) {
    return (
      <EstadoDeAcceso
        dibujo="green"
        titulo={t('google.backToAppTitle')}
        texto={t('google.backToAppText')}
        enfocarTitulo
      >
        <button
          type="button"
          onClick={() => saleA(enlaceALaApp.current)}
          className={BOTON_PRINCIPAL}
        >
          {t('google.backToApp')}
        </button>
      </EstadoDeAcceso>
    );
  }

  if (error) {
    return (
      <EstadoDeAcceso
        dibujo="bunker"
        titulo={
          flow === 'link' ? t('apple.linkErrorTitle') : t('apple.errorTitle')
        }
        texto={error}
      >
        <Link
          to={flow === 'link' ? '/profile/edit?seccion=cuentas' : '/login'}
          className={ENLACE_PRINCIPAL}
        >
          {flow === 'link'
            ? t('google.backToProfile')
            : conCorreo
              ? t('appStart.signInWithEmail')
              : t('login.signInButton')}
        </Link>
      </EstadoDeAcceso>
    );
  }

  return <FullScreenLoader />;
};

export default AppleCallback;
