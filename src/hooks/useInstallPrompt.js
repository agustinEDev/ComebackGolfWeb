import { useState, useEffect } from 'react';
import { detectStandalone } from './useStandalone';
import { esDispositivoIOS, esLaAppDeLasTiendas } from '../utils/standalone';
import {
  getCapturedInstallPrompt,
  olvidaElAvisoCapturado,
  onInstallPromptCaptured,
  startCapturingInstallPrompt,
} from '../utils/installPromptCapture';
import { seOfreceGooglePlay } from '../utils/tiendaDeGooglePlay';

const DISMISSED_KEY = 'pwa_install_dismissed';
// El de la App Store guarda su propio cierre: quien cerró el viejo («Añadir a
// pantalla de inicio») ve el nuevo una vez (Agustín, 9 dic 2026)
const APP_STORE_DISMISSED_KEY = 'app_store_notice_dismissed';
// Y el de Google Play, el suyo: quien cerró «Instalar» ve el nuevo una vez
const GOOGLE_PLAY_DISMISSED_KEY = 'google_play_notice_dismissed';
const DISMISS_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function isDismissed(key = DISMISSED_KEY) {
  const raw = localStorage.getItem(key);
  if (!raw) return false;
  try {
    const ts = parseInt(raw, 10);
    if (isNaN(ts)) return false; // legacy '1' value → treat as not dismissed
    return Date.now() - ts < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

/**
 * iPhone o iPad fuera de la app de las tiendas: en una pestaña o con la web
 * instalada en la pantalla de inicio. A los dos se les ofrece la App Store,
 * que trae avisos y número en el icono (Agustín, 9 dic 2026); dentro de la app
 * de la tienda, nada.
 */
// iPhone o iPad (también iPadOS, que se declara Mac) y no la app de las tiendas
function detectIOS() {
  return esDispositivoIOS() && !esLaAppDeLasTiendas();
}

/**
 * Android fuera de la app de las tiendas: en una pestaña o con la web instalada
 * desde Chrome. A los dos se les ofrece Google Play, como la App Store en el
 * iPhone (Agustín, 25 dic 2026); dentro de la app de la tienda, nada.
 */
function detectAndroid() {
  return seOfreceGooglePlay() && !esLaAppDeLasTiendas();
}

// De qué cierre depende el aviso: el de su tienda o el de «Instalar»
function claveDelCierre(isIOS, isAndroid) {
  if (isIOS) return APP_STORE_DISMISSED_KEY;
  return isAndroid ? GOOGLE_PLAY_DISMISSED_KEY : DISMISSED_KEY;
}

function detectDesktopSafari() {
  const ua = navigator.userAgent;
  const isSafari = /safari/i.test(ua) && !/chrome|chromium|android/i.test(ua);
  const isMac = /macintosh/i.test(ua) && navigator.maxTouchPoints === 0;
  return isSafari && isMac;
}

export function useInstallPrompt() {
  // El evento pudo llegar antes de montar: se recoge ya capturado (FE #334)
  const [deferredPrompt, setDeferredPrompt] = useState(() =>
    getCapturedInstallPrompt(),
  );
  const [isIOS] = useState(() => detectIOS());
  const [isAndroid] = useState(() => detectAndroid());
  const [isDesktopSafari] = useState(
    () => !detectIOS() && detectDesktopSafari(),
  );
  const [isInstalled, setIsInstalled] = useState(() => detectStandalone());
  const [canInstall, setCanInstall] = useState(() =>
    detectIOS() || detectAndroid()
      ? !isDismissed(claveDelCierre(detectIOS(), detectAndroid()))
      : !isDismissed() &&
        (detectDesktopSafari() || getCapturedInstallPrompt() !== null),
  );

  useEffect(() => {
    if (isDismissed() || isIOS || isAndroid || isDesktopSafari) return;

    // No hace nada si main.jsx ya la arranco; cubre el caso de que no
    startCapturingInstallPrompt();

    // La suscripcion avisa tambien de lo ya capturado, asi que cubre por igual
    // el evento que llego antes de montar y el que llegue despues
    const unsubscribe = onInstallPromptCaptured((event) => {
      setDeferredPrompt(event);
      setCanInstall(event !== null);
      if (event === null) setIsInstalled(true);
    });

    return unsubscribe;
  }, [isIOS, isAndroid, isDesktopSafari]);

  const install = async () => {
    if (!deferredPrompt) return;
    // De un solo uso: que otro aviso montado después no lo ofrezca gastado
    olvidaElAvisoCapturado();
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    setCanInstall(false);
    if (outcome === 'dismissed') {
      localStorage.setItem(DISMISSED_KEY, String(Date.now()));
    }
  };

  const dismiss = () => {
    // Primero se cierra: si guardarlo falla (Safari privado, sin espacio), el
    // aviso se va igual en esta visita y solo se pierde que no vuelva
    setCanInstall(false);
    try {
      localStorage.setItem(
        claveDelCierre(isIOS, isAndroid),
        String(Date.now()),
      );
    } catch {
      // Sin almacenamiento: volverá a salir en la próxima visita
    }
  };

  return {
    canInstall,
    isIOS,
    isAndroid,
    isDesktopSafari,
    isInstalled,
    install,
    dismiss,
  };
}
