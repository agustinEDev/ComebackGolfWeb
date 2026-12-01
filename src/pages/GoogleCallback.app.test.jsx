import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter, Routes, Route } from 'react-router';

/**
 * La vuelta de Google de la app de las tiendas que acaba en el navegador
 * (ADR-014). Lo normal es que Android se la entregue a la app; si no lo hace
 * (el enlace aun sin verificar en ese telefono), aqui no hay ni nonce ni
 * verifier, y en vez de un error se ofrece volver a la app con la misma vuelta.
 *
 *   #   vuelve                                         | se espera
 *   ----|----------------------------------------------|------------------------------------
 *   V1  de la app, en Chrome de Android, con codigo    | «Volver a la app», con codigo y state
 *   V2  de la app, en Chrome, cancelada (error)        | «Volver a la app», con el error
 *   V3  de la app, DENTRO de la app, state no cuadra   | el error de siempre
 *   V4  de la app, en un navegador que no es Android   | el error de siempre
 *   V5  sin la marca de la app                         | el error de siempre
 *   V6  de la app, sin codigo ni error                 | el error de siempre
 *   V7  parametros de mas o raros                      | no pasan al enlace
 *   V8  en ningun caso se llama al backend             |
 *   V9  de la app, pero con un state que SI vale       | sigue su curso, sin enlace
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
const estado = vi.hoisted(() => ({
  valid: false,
  deLaApp: true,
  enLaApp: false,
}));
vi.mock('../utils/googleOAuth', () => ({
  verifyOAuthState: () => ({
    flow: 'login',
    valid: estado.valid,
    deLaApp: estado.deLaApp,
  }),
  recogeLaVueltaDeGoogleConSuCuenta: () => null,
  recogeElVerificadorDeGoogle: () => null,
}));
vi.mock('../utils/standalone', () => ({
  esLaAppDeLasTiendas: () => estado.enLaApp,
  detectStandalone: () => estado.enLaApp,
}));

const { googleLoginUseCase, linkGoogleAccountUseCase } =
  await import('../composition');
const { default: GoogleCallback } = await import('./GoogleCallback');

const CHROME_ANDROID =
  'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36';
const SAFARI_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1';
const uaOriginal = navigator.userAgent;
const conUserAgent = (valor) =>
  Object.defineProperty(navigator, 'userAgent', {
    value: valor,
    configurable: true,
  });

const STATE = `login:${'a'.repeat(32)}.app`;

const abrir = (query) => {
  window.history.replaceState(null, '', `/auth/google/callback${query}`);
  render(
    <BrowserRouter>
      <Routes>
        <Route path="/auth/google/callback" element={<GoogleCallback />} />
      </Routes>
    </BrowserRouter>,
  );
};

const enlaceALaApp = () =>
  screen.queryByRole('link', { name: 'google.backToApp' });

describe('GoogleCallback · la vuelta de la app que acaba en el navegador', () => {
  afterEach(() => {
    conUserAgent(uaOriginal);
    vi.clearAllMocks();
    Object.assign(estado, { valid: false, deLaApp: true, enLaApp: false });
  });

  it('V1: en Chrome de Android ofrece volver a la app, con la misma vuelta', async () => {
    conUserAgent(CHROME_ANDROID);

    abrir(`?code=4%2F0Abc-d_e&state=${encodeURIComponent(STATE)}`);

    await waitFor(() => expect(enlaceALaApp()).toBeInTheDocument());
    expect(enlaceALaApp()).toHaveAttribute(
      'href',
      `intent://${window.location.host}/auth/google/callback?code=4%2F0Abc-d_e&state=${encodeURIComponent(STATE)}#Intent;scheme=https;package=com.comebackgolf.app;end`,
    );
    expect(screen.getByText('google.backToAppTitle')).toBeInTheDocument();
    expect(screen.queryByText('google.callbackError')).not.toBeInTheDocument();
  });

  it('V2: cancelada en Google, tambien vuelve a la app, con su error', async () => {
    conUserAgent(CHROME_ANDROID);

    abrir(`?error=access_denied&state=${encodeURIComponent(STATE)}`);

    await waitFor(() => expect(enlaceALaApp()).toBeInTheDocument());
    expect(enlaceALaApp().getAttribute('href')).toContain(
      `?error=access_denied&state=${encodeURIComponent(STATE)}#Intent;`,
    );
  });

  it('V3: dentro de la app, un state que no cuadra es el error de siempre', async () => {
    conUserAgent(`${CHROME_ANDROID} ComebackGolfApp`);
    estado.enLaApp = true;

    abrir(`?code=abc&state=${encodeURIComponent(STATE)}`);

    await waitFor(() =>
      expect(screen.getByText('google.callbackError')).toBeInTheDocument(),
    );
    expect(enlaceALaApp()).not.toBeInTheDocument();
  });

  it('V4: fuera de Android no hay app a la que volver asi', async () => {
    conUserAgent(SAFARI_IPHONE);

    abrir(`?code=abc&state=${encodeURIComponent(STATE)}`);

    await waitFor(() =>
      expect(screen.getByText('google.callbackError')).toBeInTheDocument(),
    );
    expect(enlaceALaApp()).not.toBeInTheDocument();
  });

  it('V5: sin la marca de la app, el error de siempre', async () => {
    conUserAgent(CHROME_ANDROID);
    estado.deLaApp = false;

    abrir('?code=abc&state=login%3Aabc');

    await waitFor(() =>
      expect(screen.getByText('google.callbackError')).toBeInTheDocument(),
    );
    expect(enlaceALaApp()).not.toBeInTheDocument();
  });

  it('V6: sin codigo ni error no hay nada que devolver', async () => {
    conUserAgent(CHROME_ANDROID);

    abrir(`?state=${encodeURIComponent(STATE)}`);

    await waitFor(() =>
      expect(screen.getByText('google.callbackError')).toBeInTheDocument(),
    );
    expect(enlaceALaApp()).not.toBeInTheDocument();
  });

  it('V7: al enlace solo pasan el codigo, el error y el state, bien escapados', async () => {
    conUserAgent(CHROME_ANDROID);

    abrir(
      `?code=${encodeURIComponent('a#Intent;package=otra.app;end&x=1')}&state=${encodeURIComponent(STATE)}&scope=email&otro=${encodeURIComponent('#Intent;')}`,
    );

    await waitFor(() => expect(enlaceALaApp()).toBeInTheDocument());
    const href = enlaceALaApp().getAttribute('href');
    // Una sola almohadilla: la del final, la nuestra
    expect(href.split('#')).toHaveLength(2);
    expect(
      href.endsWith('#Intent;scheme=https;package=com.comebackgolf.app;end'),
    ).toBe(true);
    expect(href).not.toContain('scope=');
    expect(href).not.toContain('otro=');
    expect(href).not.toContain('otra.app;end&');
  });

  it('V9: con un state que SI vale no se manda a ningun sitio', async () => {
    // La marca sola no decide: si este navegador tiene el nonce, la vuelta es suya
    conUserAgent(CHROME_ANDROID);
    estado.valid = true;

    abrir(`?code=abc&state=${encodeURIComponent(STATE)}`);

    await waitFor(() =>
      expect(screen.getByText('google.missingVerifier')).toBeInTheDocument(),
    );
    expect(enlaceALaApp()).not.toBeInTheDocument();
  });

  it('V8: en ningun caso se canjea nada desde el navegador', async () => {
    conUserAgent(CHROME_ANDROID);

    abrir(`?code=abc&state=${encodeURIComponent(STATE)}`);

    await waitFor(() => expect(enlaceALaApp()).toBeInTheDocument());
    expect(googleLoginUseCase.execute).not.toHaveBeenCalled();
    expect(linkGoogleAccountUseCase.execute).not.toHaveBeenCalled();
  });
});

// El mock de i18n devuelve la clave: sin esto pasarian aunque el texto no existiera
describe('los textos de volver a la app existen en los dos idiomas', () => {
  it('backToAppTitle, backToAppText y backToApp', async () => {
    const es = (await import('../i18n/locales/es/auth.json')).default;
    const en = (await import('../i18n/locales/en/auth.json')).default;
    for (const clave of ['backToAppTitle', 'backToAppText', 'backToApp']) {
      expect(es.google?.[clave], `falta en es: ${clave}`).toBeTruthy();
      expect(en.google?.[clave], `falta en en: ${clave}`).toBeTruthy();
      expect(es.google[clave]).not.toBe(en.google[clave]);
    }
  });
});
