import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  act,
  cleanup,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';

// Revisión del 8 dic 2026: la app abierta directamente en Actividad. «Ahora
// no» en la tarjeta durante la espera de la pantalla al abrir tiene que
// aplazar también la pantalla (un solo aplazamiento). Con el hook de verdad
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k, ready: true }),
}));
vi.mock('../../utils/toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));
vi.mock('../../composition', () => ({
  registerPushTokenUseCase: { execute: vi.fn() },
  deletePushTokenUseCase: { execute: vi.fn() },
}));
const sesion = { user: { id: 'u-1' }, sinConfirmar: false };
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => sesion }));
vi.mock('../../services/sesionCompartida', () => ({
  loQueHaySobreLaSesion: () => sesion,
  cuentaDeLaSesion: () => 'u-1',
}));
vi.mock('../../hooks/useNumeroDelIcono', () => ({
  refrescaElNumeroDelIcono: vi.fn(),
}));

await import('./DialogoDeAvisos');
const {
  default: PreguntaDeAvisosAlAbrir,
  ESPERA_ANTES_DE_PREGUNTAR_MS,
  olvidaLasPreguntasDeEstaCarga,
} = await import('./PreguntaDeAvisosAlAbrir');
const { default: TarjetaDeAvisos } = await import('../feed/TarjetaDeAvisos');

const almacen = () => {
  const datos = new Map();
  return {
    getItem: (k) => (datos.has(k) ? datos.get(k) : null),
    setItem: (k, v) => datos.set(k, String(v)),
    removeItem: (k) => datos.delete(k),
  };
};

describe('la pantalla al abrir y la tarjeta de Actividad, a la vez', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['Date', 'setTimeout', 'clearTimeout'],
      shouldAdvanceTime: true,
    });
    olvidaLasPreguntasDeEstaCarga();
    vi.stubGlobal('localStorage', almacen());
    vi.stubGlobal('navigator', {
      ...globalThis.navigator,
      userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit ComebackGolfApp/1.1',
    });
    vi.stubGlobal('Capacitor', {
      Plugins: {
        AvisosDelMovil: {
          estado: vi.fn().mockResolvedValue({ permiso: 'sin_preguntar' }),
          pide: vi.fn(),
        },
      },
    });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('«Ahora no» en la tarjeta durante la espera: la pantalla ya no sale', async () => {
    render(
      <MemoryRouter initialEntries={['/feed']}>
        <TarjetaDeAvisos />
        <PreguntaDeAvisosAlAbrir />
      </MemoryRouter>,
    );
    await act(() => vi.advanceTimersByTimeAsync(10));
    expect(screen.getByTestId('tarjeta-de-avisos')).toBeInTheDocument();
    await act(() =>
      vi.advanceTimersByTimeAsync(ESPERA_ANTES_DE_PREGUNTAR_MS / 2),
    );
    fireEvent.click(screen.getByText('avisos.ahoraNo'));
    await act(() =>
      vi.advanceTimersByTimeAsync(ESPERA_ANTES_DE_PREGUNTAR_MS * 2),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByTestId('tarjeta-de-avisos')).toBeNull();
  });
});
