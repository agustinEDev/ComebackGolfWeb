import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useAuthContext } from '../hooks/useAuthContext';
import { googleLoginUseCase, linkGoogleAccountUseCase } from '../composition';
import {
  verifyOAuthState,
  recogeLaVueltaDeGoogleConSuCuenta,
  recogeElVerificadorDeGoogle,
  VUELTA_DE_LA_APP,
} from '../utils/googleOAuth';
import {
  olvidaLaVueltaTrasEntrar,
  vueltaTrasEntrar,
} from '../utils/vueltaTrasEntrar';
import { vuelvenLosAvisosDeCierre } from '../utils/avisoDeCierreForzado';
import { stripSecretsFromAddressBar } from '../utils/stripSecretsFromAddressBar';
import customToast from '../utils/toast';
import { apuntaElRefrescoAlEntrar } from '../services/refrescoDeHandicap';
import FullScreenLoader from '../components/ui/FullScreenLoader';
import { registraElFallo } from '../utils/registraElFallo';
import { esLaAppDeLasTiendas } from '../utils/standalone';
import { saleA } from '../utils/saleA';
import { enlaceDeVueltaALaApp } from '../utils/enlaceDeVueltaALaApp';
import EstadoDeAcceso from '../components/auth/EstadoDeAcceso';
import {
  BOTON_PRINCIPAL,
  ENLACE_PRINCIPAL,
} from '../components/auth/clasesDeAcceso';

const GoogleCallback = () => {
  const { t } = useTranslation('auth');
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { setUser, updateCsrfToken } = useAuthContext();
  const hasProcessed = useRef(false);
  const [error, setError] = useState(null);
  const [flow, setFlow] = useState('login');
  // El fallo se arregla entrando con correo y contraseña: el botón lo dice
  const [conCorreo, setConCorreo] = useState(false);
  // Si hay que devolver la vuelta a la app, y su enlace: en un ref, no en el DOM
  const [hayQueVolverALaApp, setHayQueVolverALaApp] = useState(false);
  const enlaceALaApp = useRef(null);

  // El code y el state, ya leidos por el router: fuera de la barra, antes de
  // que Replay grabe el href de la pagina y de que acabe en el Referer
  // (utils/stripSecretsFromAddressBar.js)
  useEffect(() => {
    stripSecretsFromAddressBar();
  }, []);

  // La vuelta de Google se procesa UNA vez: el código solo se canjea una (A07),
  // y el verifier de PKCE se lee y se borra al recogerlo. Es un evento del
  // efecto y no el efecto: lee la URL, `t` y `navigate` del momento en que se
  // lanza, sin que un cambio de idioma o un repintado lo vuelvan a lanzar
  const procesaLaVuelta = useEffectEvent(async () => {
    const code = searchParams.get('code');
    const errorParam = searchParams.get('error');
    const stateParam = searchParams.get('state');

    // Y la página de vuelta guardada (lleva el token del enlace de cambio de correo):
    // se recoge antes de cualquier salida temprana, para que no se quede guardada
    // (/code-review). Solo la usa la entrada; vincular no la guarda
    const vuelta = recogeLaVueltaDeGoogleConSuCuenta();

    // Verify CSRF nonce from state parameter
    const {
      flow: parsedFlow,
      valid,
      deLaApp,
      conservaLaIda,
    } = verifyOAuthState(stateParam);
    setFlow(parsedFlow);
    // El verifier de PKCE se recoge enseguida, antes de cualquier salida, y así
    // se borra pase lo que pase: bien, mal o con la vuelta rechazada (fase 3).
    // Menos dentro de la app cuando la vuelta es de OTRO intento: el guardado
    // sigue en marcha y es suyo (ADR-014)
    const codeVerifier = recogeElVerificadorDeGoogle({
      conservar: conservaLaIda === true,
    });

    // La ida salió de la app de las tiendas y la vuelta ha acabado en el
    // navegador: Android no se la entregó a la app (ADR-014). Aquí no hay ni
    // nonce ni verifier, así que no es un error: se devuelve a la app, que es
    // quien los tiene y quien la comprobará. Sin mirar el sistema en el
    // userAgent: la marca solo la pone la app de Android, y su vuelta llega al
    // navegador de ese mismo aparato, que en una tableta o con «sitio de
    // escritorio» no dice «Android»
    if (!valid && deLaApp && !esLaAppDeLasTiendas()) {
      const enlace = enlaceDeVueltaALaApp(searchParams, VUELTA_DE_LA_APP, [
        'code',
        'error',
        'state',
      ]);
      if (enlace) {
        enlaceALaApp.current = enlace;
        setHayQueVolverALaApp(true);
        return;
      }
    }

    if (!valid) {
      setError(t('google.callbackError'));
      return;
    }

    // Handle Google OAuth error
    if (errorParam) {
      setError(t('google.callbackError'));
      return;
    }

    // Missing authorization code
    if (!code) {
      setError(t('google.missingCode'));
      return;
    }

    // Sin verifier (la vuelta llegó a otra pestaña, o el almacenamiento se vació) el
    // backend no canjearía el código: ni se le pregunta
    if (!codeVerifier) {
      setError(
        t(
          parsedFlow === 'link'
            ? 'google.missingVerifierLink'
            : 'google.missingVerifier',
        ),
      );
      return;
    }

    try {
      if (parsedFlow === 'link') {
        // Link Google account flow
        await linkGoogleAccountUseCase.execute(code, codeVerifier, {
          desdeLaApp: deLaApp === true,
        });
        customToast.success(t('google.linkSuccess'));
        navigate('/profile/edit?seccion=cuentas', { replace: true });
      } else {
        // Login/register flow. La vuelta ya se recogió arriba
        // `deLaApp` con un state valido: el nonce guardado lleva la marca, asi
        // que esta ida salio de la app, con su direccion de vuelta
        const { user, csrfToken, isNewUser } = await googleLoginUseCase.execute(
          code,
          codeVerifier,
          { desdeLaApp: deLaApp === true },
        );

        // Update auth context
        setUser(user);
        updateCsrfToken(csrfToken);
        // Entrar refresca el hándicap con la RFEG, también aquí (21 dic 2026)
        apuntaElRefrescoAlEntrar();

        if (isNewUser) {
          // Se entró: acaba el silencio de un cierre de sesión anterior (C5). Un alta
          // es otra cuenta y no vuelve a ninguna página: la guardada se olvida
          vuelvenLosAvisosDeCierre();
          olvidaLaVueltaTrasEntrar();
          // Con el id de la bienvenida: el enlace de invitación la cierra al entrar
          customToast.info(t('google.welcomeNewUser'), {
            id: 'aviso-bienvenida',
          });
          navigate('/auth/complete-profile', { replace: true });
        } else {
          vuelvenLosAvisosDeCierre();
          customToast.success(
            t('login.welcomeMessage', { name: user.firstName }),
            { id: 'aviso-bienvenida' },
          );
          // A la página de la que se vino: la que trae Google (confirmar el correo) o
          // la guardada por una redirección dura, que se gasta; si no, al panel
          // Con la cuenta que la apuntó: si es otra la que entra, a su panel (FE #1064)
          const url = vuelta
            ? new globalThis.URL(vuelta.ruta, globalThis.location.origin)
            : null;
          const desdeGoogle = url
            ? {
                pathname: url.pathname,
                search: url.search,
                hash: url.hash,
                cuenta: vuelta.cuenta,
              }
            : null;
          navigate(
            vueltaTrasEntrar(desdeGoogle ?? undefined, { cuenta: user?.id }),
            { replace: true },
          );
        }
      }
    } catch (err) {
      registraElFallo(
        'GoogleCallback.google-oauth-callback-error',
        'Google OAuth callback error:',
        err,
      );
      // La página guardada se conserva: solo una entrada con éxito la gasta, y quien
      // entre después con contraseña vuelve a ella (Agustín, 8 nov 2026)

      // Sin 423: el bloqueo por fallos de contraseña no frena a Google (BE #732)
      if (err.errorCode === 'GOOGLE_LINK_NEEDS_VERIFIED_EMAIL') {
        // Vincular Google pide el correo de la cuenta verificado (BE #749)
        setError(t('google.linkNeedsVerifiedEmail'));
      } else if (err.errorCode === 'REAUTHENTICATION_REQUIRED') {
        // Vincular pide la contraseña confirmada hace menos de 5 minutos
        // (BE #753): caducó o no se confirmó. Desde el perfil se vuelve a pedir
        setError(t('google.reauthRequired'));
      } else if (err.errorCode === 'GOOGLE_EMAIL_NOT_VERIFIED') {
        // Google no verificó el correo: ni alta ni vínculo (backend, revisión
        // del registro con Google)
        setError(t('google.emailNotVerified'));
      } else if (err.errorCode === 'ACCOUNT_DEACTIVATED') {
        // Reintentar no sirve: que lo diga
        setError(t('google.accountDeactivated'));
      } else if (err.errorCode === 'GOOGLE_ACCOUNT_LINKED_TO_ANOTHER_GOOGLE') {
        // La cuenta de ese correo ya tiene OTRO Google: se entra con el correo,
        // se quita el viejo desde el perfil y se vincula este (Agustín, 2 dic 2026)
        setError(t('google.linkedToAnotherGoogle'));
        setConCorreo(true);
      } else if (err.status === 429) {
        setError(t('google.rateLimited'));
      } else if (err.status === 409) {
        setError(t('google.alreadyLinked'));
      } else {
        // Texto propio y traducido: el del backend no sigue el idioma de la app
        setError(
          parsedFlow === 'link'
            ? t('google.linkError')
            : t('google.genericError'),
        );
      }
    }
  });

  const fallaLaVuelta = useEffectEvent((error) => {
    registraElFallo(
      'GoogleCallback.unexpected-error',
      'GoogleCallback unexpected error:',
      error,
    );
    setError(t('google.genericError'));
  });

  useEffect(() => {
    // StrictMode monta los efectos dos veces en desarrollo: el ref, que sobrevive
    // a ese doble montaje, deja pasar solo la primera
    if (hasProcessed.current) return;
    hasProcessed.current = true;
    // Cualquier fallo antes de llegar a la API (leer lo guardado, la URL, el
    // almacenamiento bloqueado) acaba en la pantalla de error, nunca en una
    // espera sin fin (revisión de seguridad, M-2)
    procesaLaVuelta().catch(fallaLaVuelta);
  }, []);

  if (hayQueVolverALaApp) {
    // El texto vale igual si en Google se canceló, y dice qué hacer si el
    // navegador no sabe abrir la app (no todos los de Android entienden el enlace)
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
          flow === 'link' ? t('google.linkErrorTitle') : t('google.errorTitle')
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

  // La misma espera que el resto del arranque: entrar con Google es otro camino
  // de entrada, y cambiar de dibujo a mitad es lo que se nota como parpadeo
  return <FullScreenLoader />;
};

export default GoogleCallback;
