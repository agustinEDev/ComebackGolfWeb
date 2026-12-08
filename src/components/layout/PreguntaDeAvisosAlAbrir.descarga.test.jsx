import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router';

// Revisión del 8 dic 2026 (6): mientras se descarga el diálogo no hay nada en
// la pantalla, así que lo que se abra entretanto no puede quedar debajo; y si
// la ruta deja de permitirlo con la pantalla abierta, se quita (sin aplazar)
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k, ready: true }),
}));
vi.mock('../../utils/toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));
const sesion = { user: { id: 'u-1' }, sinConfirmar: false };
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => sesion }));
let avisos;
vi.mock('../../hooks/useAvisosDelMovil', () => ({
  useAvisosDelMovil: () => avisos,
}));
// La descarga del diálogo, retenida hasta que la prueba la suelta
const descarga = vi.hoisted(() => {
  let suelta;
  const puerta = new Promise((r) => {
    suelta = r;
  });
  return { puerta, suelta: () => suelta() };
});
vi.mock('./DialogoDeAvisos', async (original) => {
  await descarga.puerta;
  return original();
});

const {
  default: PreguntaDeAvisosAlAbrir,
  ESPERA_ANTES_DE_PREGUNTAR_MS,
  olvidaLasPreguntasDeEstaCarga,
} = await import('./PreguntaDeAvisosAlAbrir');

let navega;
const Navegador = () => {
  navega = useNavigate();
  return null;
};
const pasa = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));
const esperaASalir = async () => {
  // La descarga del diálogo va antes de la espera
  await pasa(50);
  await pasa(ESPERA_ANTES_DE_PREGUNTAR_MS + 10);
  await pasa(50);
};
const nuestro = () => screen.queryByTestId('dialogo-de-avisos');

describe('PreguntaDeAvisosAlAbrir: la descarga y la ruta', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['Date', 'setTimeout', 'clearTimeout'],
      shouldAdvanceTime: true,
    });
    olvidaLasPreguntasDeEstaCarga();
    avisos = {
      disponible: true,
      cuenta: 'u-1',
      permiso: 'sin_preguntar',
      eleccion: null,
      aplazada: false,
      activa: vi.fn().mockResolvedValue('activados'),
      aplaza: vi.fn(),
    };
  });
  afterEach(() => {
    cleanup();
    document.getElementById('otro-dialogo')?.remove();
    vi.useRealTimers();
  });

  it('C22: con la descarga lenta, un diálogo que se abre entretanto no queda debajo; sale al cerrarse', async () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Navegador />
        <PreguntaDeAvisosAlAbrir />
      </MemoryRouter>,
    );
    await esperaASalir();
    // Se abre otro diálogo mientras la descarga sigue
    const otro = document.createElement('div');
    otro.setAttribute('role', 'dialog');
    otro.setAttribute('aria-modal', 'true');
    otro.id = 'otro-dialogo';
    document.body.appendChild(otro);
    // Suelta la descarga y espera a que termine de verdad (con cobertura, el
    // módulo tarda más que el reloj simulado)
    await act(async () => {
      descarga.suelta();
      await import('./DialogoDeAvisos');
    });
    await esperaASalir();
    expect(nuestro()).toBeNull();
    await act(async () => otro.remove());
    await esperaASalir();
    expect(nuestro()).not.toBeNull();
  });

  it('C23: abierta, si la ruta pasa a la anotación se quita sin aplazar; vuelve al salir', async () => {
    // Suelta la descarga y espera a que termine de verdad (con cobertura, el
    // módulo tarda más que el reloj simulado)
    await act(async () => {
      descarga.suelta();
      await import('./DialogoDeAvisos');
    });
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Navegador />
        <PreguntaDeAvisosAlAbrir />
      </MemoryRouter>,
    );
    await esperaASalir();
    expect(nuestro()).not.toBeNull();
    await act(async () => navega('/player/matches/m1/scoring'));
    expect(nuestro()).toBeNull();
    expect(avisos.aplaza).not.toHaveBeenCalled();
    await act(async () => navega('/dashboard'));
    // Vuelve con su espera (y mirando otra vez lo que haya delante), no de golpe
    expect(nuestro()).toBeNull();
    await esperaASalir();
    expect(nuestro()).not.toBeNull();
  });
});
