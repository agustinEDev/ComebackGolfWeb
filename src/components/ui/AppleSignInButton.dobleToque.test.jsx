import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

/**
 * Doble toque en «Iniciar sesión con Apple» (producción 2.100.0, móvil): dos
 * idas a la vez guardaban dos state/nonce, asignaban `location.href` dos veces,
 * Safari cancelaba las dos navegaciones y el botón se quedaba desactivado para
 * siempre (la página no se iba: ni `pageshow` ni la vuelta lo liberaban).
 *
 *   #   caso                                          | se espera
 *   ----|---------------------------------------------|----------------------------------------
 *   D1  web: dos toques antes de repintar             | una sola ida: construye y location.href,
 *                                                     | una vez cada uno
 *   D2  web: la página no se va (sigue visible)       | a los MARGEN ms el botón vuelve a servir,
 *                                                     | y un toque nuevo sale otra vez
 *   D3  web: la página se va (pagehide)               | no se libera: ni a los MARGEN ms
 *   D4  web: beforeunload y la navegación se cancela  | no se libera al plazo de siempre; sí al
 *                                                     | plazo alargado desde el beforeunload
 *   D5  web: la página está oculta al cumplirse       | no se libera (la vuelta la trata
 *                                                     | useVueltaSinEntrar)
 *   D6  web: desmontado antes del plazo               | el plazo se cancela, sin tocar nada
 *   D7  iOS: dos toques antes de repintar             | una sola hoja nativa
 *   D8  web: preparar la ida falla                    | el botón (y la guarda) vuelven a servir
 *   D9  web: la red lo libera                         | onEnCurso(false): el formulario de correo
 *                                                     | vuelve a servir
 *   D10 web: desmontado mientras se preparaba la ida  | ni se navega (ya está en otra pantalla) ni
 *                                                     | se arma ningún plazo
 *   D11 iOS: otro botón empezó después (este, viejo)  | este vuelve a servir igual
 *   D12 web: foco mientras se prepara la ida (lenta)  | la guarda sigue: un segundo toque no hace
 *                                                     | nada y la ida se construye una sola vez
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave }),
}));
vi.mock('framer-motion', () => ({
  motion: {
    button: ({ children, ...props }) => (
      <button
        {...Object.fromEntries(
          Object.entries(props).filter(([k]) => !k.startsWith('while')),
        )}
      >
        {children}
      </button>
    ),
  },
}));
vi.mock('../../utils/toast', () => ({
  default: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));
vi.mock('../../hooks/useAuthContext', () => ({
  useAuthContext: () => ({ setUser: vi.fn(), updateCsrfToken: vi.fn() }),
}));
vi.mock('../../composition', () => ({
  appleLoginUseCase: { execute: vi.fn(() => new Promise(() => {})) },
}));
vi.mock('../../composition/http', () => ({
  getApiBaseUrl: () => 'https://api.comebackgolf.com',
}));
const ida = vi.hoisted(() => ({ construye: vi.fn() }));
vi.mock('../../utils/appleSignIn', async (importOriginal) => ({
  ...(await importOriginal()),
  construyeLaIdaAApple: ida.construye,
}));
vi.mock('../../utils/googleOAuth', () => ({
  guardaLaVueltaDeGoogle: vi.fn(),
  miraLaVueltaDeGoogleConSuCuenta: vi.fn(() => null),
  recogeLaVueltaDeGoogleConSuCuenta: vi.fn(() => null),
}));

const { default: AppleSignInButton } = await import('./AppleSignInButton');
const { MARGEN_SIN_SALIR_MS } = await import('../../hooks/useIdaAlProveedor');

const IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ComebackGolfApp';

/** `location` de prueba: cuenta las veces que se asigna `href`. */
const asignaciones = [];
const locationDePrueba = () => ({
  origin: 'http://localhost:3000',
  pathname: '/login',
  search: '',
  hash: '',
  get href() {
    return asignaciones.at(-1) ?? 'http://localhost:3000/login';
  },
  set href(valor) {
    asignaciones.push(valor);
  },
});

let visibilidad = 'visible';

const pintar = () =>
  render(
    <MemoryRouter>
      <AppleSignInButton />
    </MemoryRouter>,
  );
const boton = () => screen.getByRole('button', { name: 'apple.signIn' });

/** Dos toques en el mismo turno: el segundo antes de que React repinte. */
const dobleToque = async () => {
  await act(async () => {
    boton().click();
    boton().click();
  });
};

describe('AppleSignInButton · doble toque (2.100.0)', () => {
  const uaOriginal = navigator.userAgent;

  beforeEach(() => {
    vi.stubEnv('VITE_APPLE_SERVICES_ID', 'com.comebackgolf.signin');
    asignaciones.length = 0;
    vi.stubGlobal('location', locationDePrueba());
    visibilidad = 'visible';
    Object.defineProperty(document, 'visibilityState', {
      get: () => visibilidad,
      configurable: true,
    });
    ida.construye.mockResolvedValue('https://appleid.apple.com/auth/x');
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'userAgent', {
      value: uaOriginal,
      configurable: true,
    });
    delete document.visibilityState;
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('D1 dos toques seguidos: una sola ida', async () => {
    pintar();
    await dobleToque();
    await waitFor(() => expect(asignaciones).toHaveLength(1));
    expect(ida.construye).toHaveBeenCalledTimes(1);
    expect(boton()).toBeDisabled();
  });

  it('D2 si la página no se va, el botón vuelve a servir al cabo del margen', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    pintar();
    await dobleToque();
    await waitFor(() => expect(asignaciones).toHaveLength(1));

    act(() => vi.advanceTimersByTime(MARGEN_SIN_SALIR_MS - 100));
    expect(boton()).toBeDisabled();
    act(() => vi.advanceTimersByTime(200));
    expect(boton()).toBeEnabled();

    // Y otro toque sale otra vez a Apple
    await act(async () => boton().click());
    await waitFor(() => expect(asignaciones).toHaveLength(2));
    expect(ida.construye).toHaveBeenCalledTimes(2);
  });

  it('D3 si la página se va (pagehide), no se libera', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    pintar();
    await act(async () => boton().click());
    await waitFor(() => expect(asignaciones).toHaveLength(1));

    act(() => {
      globalThis.dispatchEvent(new window.Event('pagehide'));
    });
    act(() => vi.advanceTimersByTime(MARGEN_SIN_SALIR_MS * 2));
    expect(boton()).toBeDisabled();
  });

  it('D4 beforeunload y luego se cancela la navegación: se libera tras el plazo alargado', async () => {
    vi.useFakeTimers();
    pintar();
    await act(async () => {
      boton().click();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(asignaciones).toHaveLength(1);

    act(() => vi.advanceTimersByTime(MARGEN_SIN_SALIR_MS - 1000));
    act(() => {
      globalThis.dispatchEvent(new window.Event('beforeunload'));
    });
    // El plazo de siempre ya no basta
    act(() => vi.advanceTimersByTime(1000));
    expect(boton()).toBeDisabled();
    // El alargado, sí: la página sigue aquí y a la vista
    act(() => vi.advanceTimersByTime(MARGEN_SIN_SALIR_MS - 1000));
    expect(boton()).toBeEnabled();
  });

  it('D5 si al cumplirse el margen la página está oculta, no se libera', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    pintar();
    await act(async () => boton().click());
    await waitFor(() => expect(asignaciones).toHaveLength(1));
    visibilidad = 'hidden';
    act(() => vi.advanceTimersByTime(MARGEN_SIN_SALIR_MS + 100));
    expect(boton()).toBeDisabled();
  });

  it('D6 desmontado antes del margen: el plazo se cancela', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { unmount } = pintar();
    await act(async () => boton().click());
    await waitFor(() => expect(asignaciones).toHaveLength(1));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('D7 en iOS, dos toques: una sola hoja nativa', async () => {
    Object.defineProperty(navigator, 'userAgent', {
      value: IOS,
      configurable: true,
    });
    const entra = vi.fn(() => new Promise(() => {}));
    vi.stubGlobal('Capacitor', { Plugins: { EntrarConApple: { entra } } });
    pintar();
    await dobleToque();
    await waitFor(() => expect(entra).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(entra).toHaveBeenCalledTimes(1);
  });

  it('D8 si preparar la ida falla, el botón vuelve a servir', async () => {
    ida.construye.mockRejectedValueOnce(new Error('sin config'));
    pintar();
    await act(async () => boton().click());
    await waitFor(() => expect(boton()).toBeEnabled());
    await act(async () => boton().click());
    await waitFor(() => expect(asignaciones).toHaveLength(1));
  });

  it('D9 cuando la red lo libera, avisa de que el intento acabó', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onEnCurso = vi.fn();
    render(
      <MemoryRouter>
        <AppleSignInButton onEnCurso={onEnCurso} />
      </MemoryRouter>,
    );
    await act(async () => boton().click());
    await waitFor(() => expect(asignaciones).toHaveLength(1));
    expect(onEnCurso).toHaveBeenLastCalledWith(true);
    act(() => vi.advanceTimersByTime(MARGEN_SIN_SALIR_MS + 10));
    expect(onEnCurso).toHaveBeenLastCalledWith(false);
  });

  it('D10 desmontado mientras se preparaba la ida: ni navega ni arma nada', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let lista;
    ida.construye.mockReturnValue(
      new Promise((r) => {
        lista = r;
      }),
    );
    const { unmount } = pintar();
    await act(async () => boton().click());
    unmount();
    await act(async () => {
      lista('https://appleid.apple.com/auth/x');
    });
    // Ya estaba en otra pantalla: no se la lleva a Apple
    expect(asignaciones).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('D11 en iOS, si otro botón empezó después, este vuelve a servir', async () => {
    Object.defineProperty(navigator, 'userAgent', {
      value: IOS,
      configurable: true,
    });
    const hojas = [];
    const entra = vi.fn(
      () =>
        new Promise((r) => {
          hojas.push(r);
        }),
    );
    vi.stubGlobal('Capacitor', { Plugins: { EntrarConApple: { entra } } });
    render(
      <MemoryRouter>
        <AppleSignInButton />
        <AppleSignInButton />
      </MemoryRouter>,
    );
    const [primero, segundo] = screen.getAllByRole('button', {
      name: 'apple.signIn',
    });
    await act(async () => primero.click());
    await waitFor(() => expect(entra).toHaveBeenCalledTimes(1));
    await act(async () => segundo.click());
    await waitFor(() => expect(entra).toHaveBeenCalledTimes(2));
    expect(primero).toBeDisabled();

    // La hoja del primero contesta: ya no es el intento vigente
    await act(async () => {
      hojas[0]({ authorizationCode: 'c' });
    });
    await waitFor(() => expect(primero).toBeEnabled());
    expect(segundo).toBeDisabled();
  });

  it('D12 el foco mientras se prepara una ida lenta no libera la guarda', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let lista;
    ida.construye.mockReturnValue(
      new Promise((r) => {
        lista = r;
      }),
    );
    pintar();
    await act(async () => boton().click());
    act(() => {
      globalThis.dispatchEvent(new window.Event('focus'));
    });
    act(() => vi.advanceTimersByTime(5_000));
    expect(boton()).toBeDisabled();
    await act(async () => boton().click());
    expect(ida.construye).toHaveBeenCalledTimes(1);
    await act(async () => {
      lista('https://appleid.apple.com/auth/x');
    });
    expect(asignaciones).toHaveLength(1);
  });
});
