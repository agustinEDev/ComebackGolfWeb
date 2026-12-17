import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../hooks/useAuth';
import { PANTALLA_MENOS_BARRA_INFERIOR } from '../../utils/barraInferior';
import { marcaDeAgua } from '../../utils/marcaDeAgua';
import {
  AL_PULSAR_ENLACE,
  PRINCIPAL,
  SECUNDARIO,
} from '../../components/ui/clasesDeBoton';
import { buscaVersionNueva } from '../../utils/versionNuevaDelServiceWorker';

// Lo más que se espera a la versión nueva (y a su recarga) antes de dar el 404
const TOPE_DE_LA_VERSION_MS = 15_000;

const BOTON = 'inline-flex items-center justify-center h-10 px-5 text-sm';

/**
 * La dirección no lleva a ninguna pantalla (FE #544).
 *
 * Una tarjeta centrada y no la cabecera pública: esa ofrece «Registrarse» y
 * «Entrar», que a quien tiene sesión le sobran. Los botones salen de `useAuth`
 * y no del `user` de `AuthContext`, que sobrevive a las cookies; mientras se
 * pregunta, el mensaje solo. Esto solo elige qué enlace enseñar y no redirige a
 * nadie: `useAuth` puede devolver un usuario sin confirmar (`sinConfirmar`,
 * FE #529), y entonces el panel lo resuelve su propio guardia.
 *
 * Con un service worker, antes del 404 se pregunta por una versión nueva: la de
 * la caché puede no conocer la dirección (`/c/` desde WhatsApp, 17 dic 2026). Si la
 * hay, «Buscando la versión más reciente…» hasta que llegue la recarga, que hace el
 * `controllerchange` del registro (aquí no se recarga); si se descarta o no llega
 * en el tope, el 404. Ayuda desde esta versión: quien tenga en caché una anterior
 * verá ese 404 una vez.
 */
const NotFound = () => {
  const { t } = useTranslation('common');
  const { user, loading } = useAuth();
  const [buscando, setBuscando] = useState(() =>
    Boolean(globalThis.navigator?.serviceWorker?.controller),
  );
  // Una pregunta por visita, también con el doble montaje de StrictMode
  const pregunta = useRef(null);
  useEffect(() => {
    if (!buscando) return undefined;
    let vivo = true;
    let nuevo = null;
    const da404 = () => {
      if (vivo) setBuscando(false);
    };
    const siSeDescarta = () => {
      if (nuevo?.state === 'redundant') da404();
    };
    pregunta.current ??= buscaVersionNueva();
    pregunta.current.then((trabajador) => {
      if (!vivo) return;
      if (!trabajador) {
        da404();
        return;
      }
      nuevo = trabajador;
      nuevo.addEventListener('statechange', siSeDescarta);
    }, da404);
    const tope = setTimeout(da404, TOPE_DE_LA_VERSION_MS);
    return () => {
      vivo = false;
      clearTimeout(tope);
      nuevo?.removeEventListener('statechange', siSeDescarta);
    };
  }, [buscando]);

  // La pantalla menos el hueco de la barra inferior, si App la pinta (21 oct)
  return (
    <main
      data-fondo-de-la-pagina="gris"
      className={`flex ${PANTALLA_MENOS_BARRA_INFERIOR} items-center justify-center [--fondo-de-agua:var(--color-gray-50)] px-4 py-12 ${marcaDeAgua('bunker-rastrillo')}`}
    >
      <div className="w-full max-w-md rounded-lg bg-white px-6 py-10 text-center shadow-sm">
        {buscando ? (
          <h1 aria-live="polite" className="text-xl font-bold text-gray-900">
            {t('notFound.checking')}
          </h1>
        ) : (
          <>
            <p
              aria-hidden="true"
              className="mb-4 text-5xl font-bold text-primary"
            >
              404
            </p>
            <h1 className="mb-2 text-2xl font-bold text-gray-900">
              {t('notFound.title')}
            </h1>
            <p className="mb-8 text-gray-600">{t('notFound.message')}</p>

            {!loading && (
              <div className="flex flex-wrap justify-center gap-3">
                {user ? (
                  <Link
                    to="/dashboard"
                    className={`${BOTON} ${PRINCIPAL} ${AL_PULSAR_ENLACE}`}
                  >
                    {t('notFound.goToDashboard')}
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/"
                      className={`${BOTON} ${SECUNDARIO} ${AL_PULSAR_ENLACE}`}
                    >
                      {t('notFound.goHome')}
                    </Link>
                    <Link
                      to="/login"
                      className={`${BOTON} ${PRINCIPAL} ${AL_PULSAR_ENLACE}`}
                    >
                      {t('notFound.login')}
                    </Link>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
};

export default NotFound;
