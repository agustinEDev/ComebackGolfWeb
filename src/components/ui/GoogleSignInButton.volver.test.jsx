import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';

/**
 * Dentro de la app de las tiendas (ADR-014), salir a Google NO descarga la
 * pagina: Google se abre en una pestaña del navegador por encima y la app se
 * queda debajo. Si se cancela alli, al volver el boton tiene que servir otra vez.
 *
 *   B1  se pulsa                                   | desactivado mientras se sale
 *   B2  la pagina vuelve a verse                   | activo otra vez
 *   B3  la pagina se oculta (se abre la pestaña)   | sigue desactivado
 *   B4  vuelve a verse, antes del margen           | sigue desactivado
 *   B5  tras volver, otra pulsacion                | sale otra vez a Google
 *   B6  sin haber pulsado, volver a verse          | no cambia nada, ni escucha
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
vi.mock('../../utils/googleOAuth', () => ({
  guardaLaVueltaDeGoogle: vi.fn(),
  buildGoogleOAuthUrl: vi.fn(() => '#google'),
}));

const { default: GoogleSignInButton } = await import('./GoogleSignInButton');
const { buildGoogleOAuthUrl } = await import('../../utils/googleOAuth');
const { MARGEN_AL_VOLVER_MS } = await import('../../hooks/useVueltaSinEntrar');

// El margen es un temporizador de verdad: se acorta el reloj, no la espera
const pasaElMargen = (ms = MARGEN_AL_VOLVER_MS) =>
  act(() => vi.advanceTimersByTime(ms));

let visibilidad = 'visible';
const cambiaLaVisibilidad = (valor) => {
  visibilidad = valor;
  act(() => {
    document.dispatchEvent(new window.Event('visibilitychange'));
  });
};

const pintar = () =>
  render(
    <MemoryRouter>
      <GoogleSignInButton />
    </MemoryRouter>,
  );

describe('GoogleSignInButton · volver sin haber entrado', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    visibilidad = 'visible';
    Object.defineProperty(document, 'visibilityState', {
      get: () => visibilidad,
      configurable: true,
    });
  });
  afterEach(() => {
    delete document.visibilityState;
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  const pulsar = async () => {
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(buildGoogleOAuthUrl).toHaveBeenCalled());
    // Y la navegación ya empezada: la vuelta sin entrar solo cuenta desde ahí
    // (mientras se prepara la ida, la guarda no se suelta; ADR-017)
    await act(async () => {});
    expect(screen.getByRole('button')).toBeDisabled();
  };

  it('B1 y B2: desactivado al salir, y activo cuando la pagina vuelve a verse', async () => {
    pintar();
    await pulsar();

    cambiaLaVisibilidad('hidden');
    cambiaLaVisibilidad('visible');
    pasaElMargen();

    expect(screen.getByRole('button')).toBeEnabled();
  });

  it('B4: recien vuelta a verse sigue desactivado: puede estar llegando la vuelta', async () => {
    pintar();
    await pulsar();

    cambiaLaVisibilidad('hidden');
    cambiaLaVisibilidad('visible');
    pasaElMargen(MARGEN_AL_VOLVER_MS - 1);

    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('B3: al ocultarse sigue desactivado', async () => {
    pintar();
    await pulsar();

    cambiaLaVisibilidad('hidden');

    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('B5: tras volver, otra pulsacion sale otra vez a Google', async () => {
    pintar();
    await pulsar();
    cambiaLaVisibilidad('hidden');
    cambiaLaVisibilidad('visible');
    pasaElMargen();

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => expect(buildGoogleOAuthUrl).toHaveBeenCalledTimes(2));
  });

  it('B6: sin haber pulsado no escucha nada, y volver a verse no cambia nada', () => {
    const poner = vi.spyOn(document, 'addEventListener');
    pintar();

    cambiaLaVisibilidad('hidden');
    cambiaLaVisibilidad('visible');

    expect(screen.getByRole('button')).toBeEnabled();
    expect(buildGoogleOAuthUrl).not.toHaveBeenCalled();
    expect(poner).not.toHaveBeenCalledWith(
      'visibilitychange',
      expect.any(Function),
    );
    poner.mockRestore();
  });

  it('desmontado, no deja escuchas', async () => {
    const quitar = vi.spyOn(document, 'removeEventListener');
    const { unmount } = pintar();
    await pulsar();

    unmount();

    expect(quitar).toHaveBeenCalledWith(
      'visibilitychange',
      expect.any(Function),
    );
    quitar.mockRestore();
  });
});
