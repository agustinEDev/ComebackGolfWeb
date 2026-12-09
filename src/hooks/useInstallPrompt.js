import { useState, useEffect } from 'react';
import { detectStandalone } from './useStandalone';
import { esLaAppDeLasTiendas } from '../utils/standalone';
import {
  getCapturedInstallPrompt,
  onInstallPromptCaptured,
  startCapturingInstallPrompt,
} from '../utils/installPromptCapture';

const DISMISSED_KEY = 'pwa_install_dismissed';
// El de la App Store guarda su propio cierre: quien cerró el viejo («Añadir a
// pantalla de inicio») ve el nuevo una vez (Agustín, 9 dic 2026)
const APP_STORE_DISMISSED_KEY = 'app_store_notice_dismissed';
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
function detectIOS() {
  const ua = navigator.userAgent;
  const isIOS = /iphone|ipad|ipod/i.test(ua);
  // iPadOS 13+ reports as MacIntel with touch support
  const isIPadOS =
    (/macintosh/i.test(ua) || navigator.platform === 'MacIntel') &&
    navigator.maxTouchPoints > 1;
  return (isIOS || isIPadOS) && !esLaAppDeLasTiendas();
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
  const [isDesktopSafari] = useState(
    () => !detectIOS() && detectDesktopSafari(),
  );
  const [isInstalled, setIsInstalled] = useState(() => detectStandalone());
  const [canInstall, setCanInstall] = useState(() =>
    detectIOS()
      ? !isDismissed(APP_STORE_DISMISSED_KEY)
      : !isDismissed() &&
        (detectDesktopSafari() || getCapturedInstallPrompt() !== null),
  );

  useEffect(() => {
    if (isDismissed() || isIOS || isDesktopSafari) return;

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
  }, [isIOS, isDesktopSafari]);

  const install = async () => {
    if (!deferredPrompt) return;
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
        isIOS ? APP_STORE_DISMISSED_KEY : DISMISSED_KEY,
        String(Date.now()),
      );
    } catch {
      // Sin almacenamiento: volverá a salir en la próxima visita
    }
  };

  return {
    canInstall,
    isIOS,
    isDesktopSafari,
    isInstalled,
    install,
    dismiss,
  };
}
