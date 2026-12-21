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
      setUserAgent(ANDROID_UA);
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
