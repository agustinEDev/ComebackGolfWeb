import { lazy, Suspense, useCallback, useState } from 'react';
import { VARIABLE_ALTO_AVISO_INSTALAR } from '../../utils/barraInferior';
import { useTranslation } from 'react-i18next';
import { useInstallPrompt } from '../../hooks/useInstallPrompt';
import { cargarConReintento } from '../../utils/lazyWithRetry';
import { AL_PULSAR_BOTON, PRINCIPAL } from './clasesDeBoton';
import InsigniaDeLaAppStore from './InsigniaDeLaAppStore';
import InsigniaDeGooglePlay from './InsigniaDeGooglePlay';

// Fuera del arranque (presupuesto, 23 nov 2026): solo hace falta en Safari del
// Mac, y allí se pide en cuanto sale el aviso, no al pulsar, así que al tocar
// «cómo instalar» ya está. Con su reintento; y si aun así no llega, no se pinta
// nada (el aviso no puede tirar la aplicación entera) y queda marcada para
// pedirla otra vez al pulsar: `lazy` guarda lo que resolvió, y sin una nueva el
// botón no haría nada en toda la visita (CodeRabbit, FE #1229)
const nuevaGuia = () => {
  const guia = { fallo: false };
  guia.Guia = lazy(() =>
    cargarConReintento(() => import('./InstallInstructionsModal')).catch(() => {
      guia.fallo = true;
      return { default: () => null };
    }),
  );
  return guia;
};

const CloseButton = ({ onClick, label }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className="text-sand/70 hover:text-sand transition-colors p-1 shrink-0"
  >
    <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
      <path
        fillRule="evenodd"
        d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
        clipRule="evenodd"
      />
    </svg>
  </button>
);

/**
 * @param {boolean} aboveBottomNav - Sube el banner por encima de la navegación
 *   inferior en móvil para que no se solapen (FE #306)
 * @param {boolean} [laPaginaOfreceSusTiendas] - En `/c/` e `/i/`: si lo que
 *   ofrecería el aviso es esa misma tienda (la App Store en iPhone y iPad; Google
 *   Play en Android), no sale (Agustín, 17 dic 2026). En el ordenador,
 *   «Instalar» la web sigue
 */
const InstallBanner = ({
  aboveBottomNav = false,
  laPaginaOfreceSusTiendas = false,
}) => {
  const { t } = useTranslation('common');
  const { canInstall, isIOS, isAndroid, isDesktopSafari, install, dismiss } =
    useInstallPrompt();
  const [showInstructions, setShowInstructions] = useState(false);
  const [guia, setGuia] = useState(nuevaGuia);
  const abrirLaGuia = () => {
    if (guia.fallo) setGuia(nuevaGuia());
    setShowInstructions(true);
  };

  // Su alto, mientras se ve, para el hueco del final de la página; cambia si el
  // texto ocupa otra línea (al girar el móvil, en otro idioma)
  // Con React 19 la ref devuelve su limpieza: no se la vuelve a llamar con null
  const publicaSuAlto = useCallback((aviso) => {
    const raiz = document.documentElement.style;
    const mide = () =>
      raiz.setProperty(VARIABLE_ALTO_AVISO_INSTALAR, `${aviso.offsetHeight}px`);
    mide();
    const Observador = globalThis.ResizeObserver;
    const observador = Observador ? new Observador(mide) : null;
    observador?.observe(aviso);
    return () => {
      observador?.disconnect();
      raiz.removeProperty(VARIABLE_ALTO_AVISO_INSTALAR);
    };
  }, []);

  if (!canInstall) return null;
  if (laPaginaOfreceSusTiendas && (isIOS || isAndroid)) return null;

  // Con nav inferior el banner no puede apoyarse en el borde: la nav ya ocupa
  // ese espacio (y su propio safe-area), así que se apila justo encima. Los
  // 4rem, la altura de la barra (`h-16` en BottomNav)
  const positionClasses = aboveBottomNav
    ? 'bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-0 pb-0 md:pb-[env(safe-area-inset-bottom)]'
    : 'bottom-0 pb-[env(safe-area-inset-bottom)]';

  return (
    <>
      {/* La guía solo existe para Safari en el Mac: en iOS y en Android el
          aviso lleva a su tienda, y en los demás el navegador instala solo */}
      {isDesktopSafari && (
        <Suspense fallback={null}>
          <guia.Guia
            isOpen={showInstructions}
            onClose={() => setShowInstructions(false)}
          />
        </Suspense>
      )}
      <div
        ref={publicaSuAlto}
        data-testid="install-banner"
        className={`fixed left-0 right-0 z-50 bg-forest text-sand border-t border-lime/40 shadow-lg [--cbg-foco:var(--cbg-lime)] ${positionClasses}`}
      >
        <div className="max-w-screen-xl mx-auto flex items-center justify-between gap-4 px-4 py-3">
          {isIOS ? (
            // En iPhone y iPad, la app de la App Store (Agustín, 9 dic 2026):
            // trae avisos y número en el icono, y añadir la web a la pantalla
            // de inicio eran cuatro pasos a mano
            <>
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-xl shrink-0">⛳</span>
                <div className="min-w-0 space-y-2">
                  <p className="text-sm leading-snug">
                    {t('installBanner.appStore')}
                  </p>
                  <InsigniaDeLaAppStore fondo="oscuro" />
                </div>
              </div>
              <CloseButton
                onClick={dismiss}
                label={t('installBanner.dismiss')}
              />
            </>
          ) : isAndroid ? (
            // En Android, la app de Google Play (Agustín, 25 dic 2026), como la
            // de la App Store en el iPhone: la web instalada no trae avisos
            <>
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-xl shrink-0">⛳</span>
                <div className="min-w-0 space-y-2">
                  <p className="text-sm leading-snug">
                    {t('installBanner.googlePlay')}
                  </p>
                  <InsigniaDeGooglePlay />
                </div>
              </div>
              <CloseButton
                onClick={dismiss}
                label={t('installBanner.dismiss')}
              />
            </>
          ) : isDesktopSafari ? (
            <>
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-xl shrink-0">⛳</span>
                <div className="min-w-0">
                  <p className="text-sm leading-snug">
                    {t(
                      'installBanner.safariHint',
                      'Instala la app: Archivo → Añadir al Dock…',
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={abrirLaGuia}
                    className="mt-1 min-h-[32px] text-sm font-semibold text-sand/80 underline underline-offset-2 transition-colors hover:text-sand"
                  >
                    {t('installModal.howTo')}
                  </button>
                </div>
              </div>
              <CloseButton
                onClick={dismiss}
                label={t('installBanner.dismiss')}
              />
            </>
          ) : (
            <>
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-xl shrink-0">⛳</span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold leading-tight">
                    {t('installBanner.title')}
                  </p>
                  <p className="text-xs text-sand/80 leading-tight hidden sm:block">
                    {t('installBanner.subtitle')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={install}
                  className={`text-sm px-4 py-1.5 ${PRINCIPAL} ${AL_PULSAR_BOTON}`}
                >
                  {t('installBanner.install')}
                </button>
                <CloseButton
                  onClick={dismiss}
                  label={t('installBanner.dismiss')}
                />
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default InstallBanner;
