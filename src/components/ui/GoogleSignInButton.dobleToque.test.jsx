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
});
