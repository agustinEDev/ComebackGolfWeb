import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useInstallPrompt } from './useInstallPrompt';
import {
  getCapturedInstallPrompt,
  resetInstallPromptCapture,
  startCapturingInstallPrompt,
} from '../utils/installPromptCapture';

const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36';

const CHROME_ORDENADOR =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36';

const IOS_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/150.0.7871.51 Mobile/15E148 Safari/604.1';

// Node's experimental global `localStorage` shadows jsdom's — mock explicitly (see AuthContext.test.jsx)
const localStorageMock = (() => {
  let store = {};
  return {
    getItem: (key) => store[key] || null,
    setItem: (key, value) => {
      store[key] = value.toString();
    },
    removeItem: (key) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
  };
})();

Object.defineProperty(window, 'localStorage', { value: localStorageMock });

function setUserAgent(ua) {
  Object.defineProperty(navigator, 'userAgent', {
    value: ua,
    configurable: true,
  });
}

function setStandalone(value) {
  Object.defineProperty(window.navigator, 'standalone', {
    value,
    configurable: true,
  });
}

describe('useInstallPrompt', () => {
  beforeEach(() => {
    localStorage.clear();
    setUserAgent(IOS_UA);
    setStandalone(undefined);
  });

  it('H4: on iOS the App Store notice ignores a dismissal of the old «Add to Home Screen» one', () => {
    localStorage.setItem('pwa_install_dismissed', String(Date.now()));

    const { result } = renderHook(() => useInstallPrompt());

    expect(result.current.isIOS).toBe(true);
    expect(result.current.canInstall).toBe(true);
  });

  it('H5: dismissing it on iOS keeps it away for 30 days, under its own key', () => {
    const { result, unmount } = renderHook(() => useInstallPrompt());

    act(() => result.current.dismiss());

    expect(result.current.canInstall).toBe(false);
    expect(localStorage.getItem('app_store_notice_dismissed')).not.toBeNull();
    expect(localStorage.getItem('pwa_install_dismissed')).toBeNull();
    unmount();
    expect(renderHook(() => useInstallPrompt()).result.current.canInstall).toBe(
      false,
    );
  });

  it('H5: if saving the dismissal fails, the notice still closes (CodeRabbit, #160)', () => {
    const { result } = renderHook(() => useInstallPrompt());
    const guardar = localStorage.setItem;
    localStorage.setItem = () => {
      throw new Error('QuotaExceededError');
    };

    try {
      act(() => result.current.dismiss());
    } finally {
      localStorage.setItem = guardar;
    }

    expect(result.current.canInstall).toBe(false);
  });

  it('H5: after 30 days the App Store notice comes back', () => {
    const hace31Dias = Date.now() - 31 * 24 * 60 * 60 * 1000;
    localStorage.setItem('app_store_notice_dismissed', String(hace31Dias));

    expect(renderHook(() => useInstallPrompt()).result.current.canInstall).toBe(
      true,
    );
  });

  it('H6: off iOS, the old dismissal still counts', () => {
    setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
    );
    window.matchMedia = () => ({ matches: false });
    localStorage.setItem('pwa_install_dismissed', String(Date.now()));
    localStorage.setItem('app_store_notice_dismissed', String(Date.now()));

    const { result } = renderHook(() => useInstallPrompt());

    expect(result.current.isIOS).toBe(false);
    expect(result.current.canInstall).toBe(false);
  });

  it('detects iOS platform and allows install prompt when not dismissed', () => {
    const { result } = renderHook(() => useInstallPrompt());

    expect(result.current.isIOS).toBe(true);
    expect(result.current.canInstall).toBe(true);
  });

  it('H2: the web installed on the iPhone home screen still gets the App Store notice', () => {
    // La app de la tienda trae avisos y número en el icono, que la web
    // instalada no tiene (Agustín, 9 dic 2026)
    setStandalone(true);

    const { result } = renderHook(() => useInstallPrompt());

    expect(result.current.isInstalled).toBe(true);
    expect(result.current.isIOS).toBe(true);
    expect(result.current.canInstall).toBe(true);
  });

  it('caso 15: inside the iOS store app it offers no «Add to Home Screen» steps', () => {
    // A WKWebView has no home screen mode: navigator.standalone stays false, and
    // only the app's own marker says the user is already in the app
    setUserAgent(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ComebackGolfApp',
    );
    setStandalone(false);

    const { result } = renderHook(() => useInstallPrompt());

    expect(result.current.isIOS).toBe(false);
    expect(result.current.canInstall).toBe(false);
    expect(result.current.isInstalled).toBe(true);
  });

  it('reports isInstalled via display-mode media query on non-iOS browsers', () => {
    setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
    );
    window.matchMedia = (query) => ({
      matches: query === '(display-mode: standalone)',
    });

    const { result } = renderHook(() => useInstallPrompt());

    expect(result.current.isInstalled).toBe(true);
  });

  it('sets isInstalled when the appinstalled event fires in the current tab', () => {
    setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
    );
    window.matchMedia = () => ({ matches: false });

    const { result } = renderHook(() => useInstallPrompt());

    expect(result.current.isInstalled).toBe(false);

    act(() => {
      window.dispatchEvent(new window.Event('appinstalled'));
    });

    expect(result.current.isInstalled).toBe(true);
    expect(result.current.canInstall).toBe(false);
  });
});

/**
 * En iOS el aviso lleva a la App Store (9 dic 2026): vale para cualquier
 * navegador, así que todos cuentan como iOS y el aviso sale en todos.
 */
describe('useInstallPrompt en iOS', () => {
  const SAFARI_IPHONE =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
  const SAFARI_IPAD =
    'Mozilla/5.0 (iPad; CPU OS 26_5_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
  const CHROME_IOS =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/150.0.7871.51 Mobile/15E148 Safari/604.1';
  const UNKNOWN_IOS_BROWSER =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) SomeNewBrowser/3.2 Mobile/15E148 Safari/605.1.15';

  beforeEach(() => {
    localStorage.clear();
    setStandalone(undefined);
  });

  it.each([
    ['Safari en iPhone', SAFARI_IPHONE],
    ['Safari en iPad', SAFARI_IPAD],
    ['Chrome', CHROME_IOS],
    ['un navegador desconocido', UNKNOWN_IOS_BROWSER],
  ])('%s cuenta como iOS y el aviso sale', (_nombre, ua) => {
    setUserAgent(ua);

    const { result } = renderHook(() => useInstallPrompt());
    expect(result.current.isIOS).toBe(true);
    expect(result.current.canInstall).toBe(true);
  });

  it.each(['dismissed', 'accepted'])(
    'H7: once used (%s), the captured prompt is forgotten: a banner mounted later does not offer it again',
    async (outcome) => {
      setUserAgent(CHROME_ORDENADOR);
      window.matchMedia = () => ({ matches: false });
      resetInstallPromptCapture();
      startCapturingInstallPrompt();
      const event = new window.Event('beforeinstallprompt');
      event.prompt = () => {};
      event.userChoice = Promise.resolve({ outcome });
      window.dispatchEvent(event);
      const { result, unmount } = renderHook(() => useInstallPrompt());
      expect(result.current.canInstall).toBe(true);

      await act(async () => {
        await result.current.install();
      });
      unmount();

      expect(getCapturedInstallPrompt()).toBeNull();
      localStorage.clear();
      const { result: otra } = renderHook(() => useInstallPrompt());
      expect(otra.current.canInstall).toBe(false);
      resetInstallPromptCapture();
    },
  );
});

/**
 * En Android el aviso lleva a Google Play (Agustín, 25 dic 2026), como en iOS a
 * la App Store.
 *
 *   #    qué pasa                                  | qué se espera
 *   -----|-----------------------------------------|------------------------------
 *   GP1  Android en el navegador                   | es Android y el aviso sale,
 *                                                  | sin esperar al de Chrome
 *   GP2  cerró el «Instalar» de antes              | sale igual: es otro aviso
 *   GP3  cerrarlo                                  | 30 días fuera, con su clave;
 *                                                  | ni la de «Instalar» ni la de
 *                                                  | la App Store
 *   GP4  a los 30 días                             | vuelve
 *   GP5  la web instalada desde Chrome             | sale: no trae avisos
 *   GP6  dentro de la app de la tienda             | ni Android ni aviso
 *   GP7  llega el aviso de Chrome                  | no cambia nada: no se usa
 *   GP8  «versión de escritorio» (sin «Android»    | sigue siendo Android, por
 *        en el agente)                             | `userAgentData`
 *   GP9  el ordenador y el iPhone                  | no son Android
 */
describe('useInstallPrompt en Android', () => {
  const APP_DE_ANDROID = `${ANDROID_UA} ComebackGolfApp`;

  const setPlataforma = (plataforma) => {
    Object.defineProperty(navigator, 'userAgentData', {
      value: plataforma ? { platform: plataforma } : undefined,
      configurable: true,
    });
  };

  beforeEach(() => {
    localStorage.clear();
    setUserAgent(ANDROID_UA);
    setStandalone(undefined);
    setPlataforma(undefined);
    window.matchMedia = () => ({ matches: false });
    resetInstallPromptCapture();
  });

  it('GP1: en Android el aviso sale sin esperar al de Chrome', () => {
    const { result } = renderHook(() => useInstallPrompt());

    expect(result.current.isAndroid).toBe(true);
    expect(result.current.isIOS).toBe(false);
    expect(result.current.isDesktopSafari).toBe(false);
    expect(result.current.canInstall).toBe(true);
  });

  it('GP2: haber cerrado el «Instalar» de antes no lo esconde', () => {
    localStorage.setItem('pwa_install_dismissed', String(Date.now()));

    expect(renderHook(() => useInstallPrompt()).result.current.canInstall).toBe(
      true,
    );
  });

  it('GP3: cerrarlo lo quita 30 días, con su propia clave', () => {
    const { result, unmount } = renderHook(() => useInstallPrompt());

    act(() => result.current.dismiss());

    expect(result.current.canInstall).toBe(false);
    expect(localStorage.getItem('google_play_notice_dismissed')).not.toBeNull();
    expect(localStorage.getItem('pwa_install_dismissed')).toBeNull();
    expect(localStorage.getItem('app_store_notice_dismissed')).toBeNull();
    unmount();
    expect(renderHook(() => useInstallPrompt()).result.current.canInstall).toBe(
      false,
    );
  });

  it('GP3: el cierre del aviso de la App Store no cuenta en Android', () => {
    localStorage.setItem('app_store_notice_dismissed', String(Date.now()));

    expect(renderHook(() => useInstallPrompt()).result.current.canInstall).toBe(
      true,
    );
  });

  it('GP4: a los 30 días vuelve', () => {
    const hace31Dias = Date.now() - 31 * 24 * 60 * 60 * 1000;
    localStorage.setItem('google_play_notice_dismissed', String(hace31Dias));

    expect(renderHook(() => useInstallPrompt()).result.current.canInstall).toBe(
      true,
    );
  });

  it('GP5: en la web instalada desde Chrome, el aviso sale', () => {
    window.matchMedia = (query) => ({
      matches: query === '(display-mode: standalone)',
    });

    const { result } = renderHook(() => useInstallPrompt());

    expect(result.current.isInstalled).toBe(true);
    expect(result.current.isAndroid).toBe(true);
    expect(result.current.canInstall).toBe(true);
  });

  it('GP6: dentro de la app de la tienda, ni Android ni aviso', () => {
    setUserAgent(APP_DE_ANDROID);

    const { result } = renderHook(() => useInstallPrompt());

    expect(result.current.isAndroid).toBe(false);
    expect(result.current.canInstall).toBe(false);
  });

  it('GP7: el aviso de Chrome no cambia nada: ni lo esconde al instalarse', () => {
    startCapturingInstallPrompt();
    const { result } = renderHook(() => useInstallPrompt());

    act(() => {
      window.dispatchEvent(new window.Event('appinstalled'));
    });

    expect(result.current.canInstall).toBe(true);
    expect(result.current.isInstalled).toBe(false);
  });

  it('GP8: con la «versión de escritorio» sigue siendo Android', () => {
    setUserAgent(
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36',
    );
    setPlataforma('Android');

    const { result } = renderHook(() => useInstallPrompt());

    expect(result.current.isAndroid).toBe(true);
    expect(result.current.canInstall).toBe(true);
  });

  it.each([
    ['el ordenador', CHROME_ORDENADOR],
    ['el iPhone', IOS_UA],
  ])('GP9: %s no es Android', (_nombre, ua) => {
    setUserAgent(ua);

    expect(renderHook(() => useInstallPrompt()).result.current.isAndroid).toBe(
      false,
    );
  });
});
