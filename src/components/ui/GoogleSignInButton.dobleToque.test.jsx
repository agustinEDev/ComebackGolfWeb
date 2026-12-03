import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

/**
 * El mismo doble toque que en Apple (2.100.0), en el botón de Google: dos idas
 * pisaban el verifier de PKCE y asignaban `location.href` dos veces.
 *
 *   #   caso                                      | se espera
 *   ----|-----------------------------------------|---------------------------------------
 *   G1  dos toques antes de repintar              | una sola ida a Google
 *   G2  preparar la ida falla                     | el botón (y la guarda) vuelven a servir
 *   G3  la página no se va y sigue a la vista     | a los MARGEN_SIN_SALIR_MS vuelve a servir
 *   G4  volver atrás con la página guardada       | vuelve a servir (bfcache)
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
const ida = vi.hoisted(() => ({ construye: vi.fn() }));
vi.mock('../../utils/googleOAuth', () => ({
  guardaLaVueltaDeGoogle: vi.fn(),
  buildGoogleOAuthUrl: (...a) => ida.construye(...a),
}));

const { default: GoogleSignInButton } = await import('./GoogleSignInButton');
const { MARGEN_SIN_SALIR_MS } = await import('../../hooks/useIdaAlProveedor');

const boton = () =>
  screen.getByRole('button', { name: 'google.continueWithGoogle' });
const pintar = () =>
  render(
    <MemoryRouter>
      <GoogleSignInButton />
    </MemoryRouter>,
  );

describe('GoogleSignInButton · doble toque', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    globalThis.location.hash = '';
  });

  it('G1 dos toques seguidos: una sola ida', async () => {
    ida.construye.mockResolvedValue('#google');
    pintar();
    await act(async () => {
      boton().click();
      boton().click();
    });
    await waitFor(() => expect(globalThis.location.hash).toBe('#google'));
    expect(ida.construye).toHaveBeenCalledTimes(1);
  });

  it('G2 si preparar la ida falla, vuelve a servir', async () => {
    ida.construye
      .mockRejectedValueOnce(new Error('sin config'))
      .mockResolvedValueOnce('#google');
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    pintar();
    await act(async () => boton().click());
    await waitFor(() => expect(boton()).toBeEnabled());
    await act(async () => boton().click());
    await waitFor(() => expect(globalThis.location.hash).toBe('#google'));
    expect(ida.construye).toHaveBeenCalledTimes(2);
    error.mockRestore();
  });

  it('G3 si la página no se va, vuelve a servir al cabo del margen', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    ida.construye.mockResolvedValue('#google');
    pintar();
    await act(async () => boton().click());
    await waitFor(() => expect(globalThis.location.hash).toBe('#google'));
    expect(boton()).toBeDisabled();
    act(() => vi.advanceTimersByTime(MARGEN_SIN_SALIR_MS + 10));
    expect(boton()).toBeEnabled();
  });

  it('G4 al volver atrás con la página guardada, vuelve a servir', async () => {
    ida.construye.mockResolvedValue('#google');
    pintar();
    await act(async () => boton().click());
    await waitFor(() => expect(globalThis.location.hash).toBe('#google'));
    act(() => {
      globalThis.dispatchEvent(
        Object.assign(new window.Event('pageshow'), { persisted: true }),
      );
    });
    expect(boton()).toBeEnabled();
  });
});
