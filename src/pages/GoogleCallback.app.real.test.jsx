import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  render,
  screen,
  waitFor,
  fireEvent,
  cleanup,
} from '@testing-library/react';
import { BrowserRouter, Routes, Route } from 'react-router';

/**
 * La pagina de vuelta y el lector del state DE VERDAD, juntos (ADR-014): los
 * demas tests de esta pantalla los prueban por separado, con el otro simulado.
 * Una ida hecha en la app, cuya vuelta se abre en el navegador, acaba en el
 * boton de volver a la app con esa misma vuelta.
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave, i18n: { language: 'es' } }),
}));
vi.mock('../utils/toast', () => ({
  default: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));
vi.mock('../hooks/useAuthContext', () => ({
  useAuthContext: () => ({ setUser: vi.fn(), updateCsrfToken: vi.fn() }),
}));
vi.mock('../composition', () => ({
  googleLoginUseCase: { execute: vi.fn() },
  linkGoogleAccountUseCase: { execute: vi.fn() },
}));
vi.mock('../utils/saleA', () => ({ saleA: vi.fn() }));

const { saleA } = await import('../utils/saleA');
const { buildGoogleOAuthUrl } = await import('../utils/googleOAuth');
const { googleLoginUseCase, linkGoogleAccountUseCase } =
  await import('../composition');
const { default: GoogleCallback } = await import('./GoogleCallback');

const CHROME =
  'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36';
const APP = `${CHROME.replace('Pixel 9)', 'Pixel 9; wv)')} ComebackGolfApp`;
const uaOriginal = navigator.userAgent;
const conUserAgent = (valor) =>
  Object.defineProperty(navigator, 'userAgent', {
    value: valor,
    configurable: true,
  });

const abrir = (query) => {
  window.history.replaceState(null, '', `/auth/google/app-callback${query}`);
  render(
    <BrowserRouter>
      <Routes>
        <Route path="/auth/google/app-callback" element={<GoogleCallback />} />
      </Routes>
    </BrowserRouter>,
  );
};

describe('GoogleCallback con el state de verdad · ida en la app', () => {
  afterEach(() => {
    conUserAgent(uaOriginal);
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  const idaEnLaApp = async (flow = 'login') => {
    const datos = {};
    vi.stubGlobal('localStorage', {
      getItem: (k) => (k in datos ? datos[k] : null),
      setItem: (k, v) => {
        datos[k] = String(v);
      },
      removeItem: (k) => {
        delete datos[k];
      },
    });
    import.meta.env.VITE_GOOGLE_CLIENT_ID =
      'cliente.apps.googleusercontent.com';
    import.meta.env.VITE_GOOGLE_REDIRECT_URI =
      'https://www.comebackgolf.com/auth/google/callback';
    conUserAgent(APP);
    const url = new globalThis.URL(await buildGoogleOAuthUrl(flow));
    // La ida de la app pide el codigo con SU direccion de vuelta
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://www.comebackgolf.com/auth/google/app-callback',
    );
    return url.searchParams.get('state');
  };

  it('la vuelta abierta en Chrome ofrece volver a la app con esa misma vuelta', async () => {
    const state = await idaEnLaApp();
    conUserAgent(CHROME);

    abrir(`?code=abc&state=${encodeURIComponent(state)}`);

    const boton = await screen.findByRole('button', {
      name: 'google.backToApp',
    });
    fireEvent.click(boton);
    expect(saleA).toHaveBeenCalledWith(
      expect.stringContaining(`state=${encodeURIComponent(state)}#Intent;`),
    );
    // A la direccion que reclama la app, no a la de la web
    expect(saleA.mock.calls[0][0]).toMatch(
      /^intent:\/\/[^/]+\/auth\/google\/app-callback\?/,
    );
    expect(googleLoginUseCase.execute).not.toHaveBeenCalled();
  });

  it('la misma vuelta, dentro de la app, entra', async () => {
    const state = await idaEnLaApp();
    googleLoginUseCase.execute.mockResolvedValue({
      user: { id: 'u1', firstName: 'Ana' },
      csrfToken: 'c',
      isNewUser: false,
    });

    abrir(`?code=abc&state=${encodeURIComponent(state)}`);

    await waitFor(() =>
      expect(googleLoginUseCase.execute).toHaveBeenCalledWith(
        'abc',
        expect.stringMatching(/^[A-Za-z0-9\-._~]{43,128}$/),
        // Y le dice al backend que canjee con la direccion de la app
        { desdeLaApp: true },
      ),
    );
    expect(saleA).not.toHaveBeenCalled();
  });

  it('vincular desde la app tambien le dice al backend que viene de la app', async () => {
    // El mismo canje con la direccion de la app: sin esto Google lo rechaza
    const state = await idaEnLaApp('link');
    linkGoogleAccountUseCase.execute.mockReturnValue(new Promise(() => {}));

    abrir(`?code=abc&state=${encodeURIComponent(state)}`);

    await waitFor(() =>
      expect(linkGoogleAccountUseCase.execute).toHaveBeenCalledWith(
        'abc',
        expect.stringMatching(/^[A-Za-z0-9\-._~]{43,128}$/),
        { desdeLaApp: true },
      ),
    );
    expect(googleLoginUseCase.execute).not.toHaveBeenCalled();
  });

  it('decide la marca del state, no la ruta: una ida del navegador que vuelve por la ruta de la app no dice que viene de la app', async () => {
    // El canje tiene que ir con la direccion con la que se pidio el codigo, y esa
    // la fija la ida (su nonce guardado), no la pagina donde se aterriza
    import.meta.env.VITE_GOOGLE_CLIENT_ID =
      'cliente.apps.googleusercontent.com';
    import.meta.env.VITE_GOOGLE_REDIRECT_URI =
      'https://www.comebackgolf.com/auth/google/callback';
    conUserAgent(CHROME);
    const url = new globalThis.URL(await buildGoogleOAuthUrl('login'));
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://www.comebackgolf.com/auth/google/callback',
    );
    googleLoginUseCase.execute.mockReturnValue(new Promise(() => {}));

    abrir(
      `?code=abc&state=${encodeURIComponent(url.searchParams.get('state'))}`,
    );

    await waitFor(() =>
      expect(googleLoginUseCase.execute).toHaveBeenCalledWith(
        'abc',
        expect.any(String),
        { desdeLaApp: false },
      ),
    );
    expect(saleA).not.toHaveBeenCalled();
  });

  it('la vuelta de un intento viejo no rompe el que esta en marcha (CodeRabbit)', async () => {
    // En la app el boton vuelve a servir tras cancelar: llega la vuelta del
    // primer intento con el segundo ya guardado
    const viejo = await idaEnLaApp();
    const nuevo = new globalThis.URL(
      await buildGoogleOAuthUrl('login'),
    ).searchParams.get('state');
    googleLoginUseCase.execute.mockReturnValue(new Promise(() => {}));

    abrir(`?code=viejo&state=${encodeURIComponent(viejo)}`);
    await screen.findByText('google.callbackError');
    expect(googleLoginUseCase.execute).not.toHaveBeenCalled();
    cleanup();

    abrir(`?code=nuevo&state=${encodeURIComponent(nuevo)}`);
    await waitFor(() =>
      expect(googleLoginUseCase.execute).toHaveBeenCalledWith(
        'nuevo',
        expect.stringMatching(/^[A-Za-z0-9\-._~]{43,128}$/),
        { desdeLaApp: true },
      ),
    );
  });

  it('en el navegador, una vuelta que no cuadra sigue gastando el verifier', async () => {
    import.meta.env.VITE_GOOGLE_CLIENT_ID =
      'cliente.apps.googleusercontent.com';
    import.meta.env.VITE_GOOGLE_REDIRECT_URI =
      'https://www.comebackgolf.com/auth/google/callback';
    conUserAgent(CHROME);
    await buildGoogleOAuthUrl('login');
    expect(sessionStorage.getItem('google_oauth_code_verifier')).toBeTruthy();

    abrir(`?code=x&state=${encodeURIComponent(`login:${'b'.repeat(32)}`)}`);

    await screen.findByText('google.callbackError');
    expect(sessionStorage.getItem('google_oauth_code_verifier')).toBeNull();
    expect(sessionStorage.getItem('google_oauth_state_token')).toBeNull();
  });
});
