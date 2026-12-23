import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

/**
 * Quien lanza el refresco del hándicap fuera del panel (21 dic 2026): al entrar
 * por cualquier camino, al abrir la app con la sesión ya abierta y al volver a
 * ella. Solo con la sesión confirmada por el servidor: sin ella, el hándicap de
 * «antes» no se sabe. El de entrar sale enseguida; el del día, tras un retardo
 * al azar. Casos: refresco-hcp/CASOS.md (H1–H10).
 */

const lanza = vi.fn();
const toca = vi.fn();
vi.mock('../services/refrescoDeHandicap', () => ({
  lanzaElRefrescoAlAbrir: (...args) => lanza(...args),
  queRefrescoToca: () => toca(),
}));

let sesion;
vi.mock('./useAuth', () => ({ useAuth: () => sesion }));

const { useRefrescoDelHandicapAlAbrir, RETARDO_MAXIMO_MS } =
  await import('./useRefrescoDelHandicapAlAbrir');

let visible = 'visible';
const vuelve = (estado = 'visible') => {
  visible = estado;
  act(() => {
    globalThis.document.dispatchEvent(new globalThis.Event('visibilitychange'));
  });
};
const pasa = (ms) => act(() => vi.advanceTimersByTime(ms));

describe('useRefrescoDelHandicapAlAbrir', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    vi.spyOn(globalThis.document, 'visibilityState', 'get').mockImplementation(
      () => visible,
    );
    visible = 'visible';
    sesion = { user: { id: 'u-1', handicap: 18 }, sinConfirmar: false };
    toca.mockReturnValue('entrar');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('H1: recién entrado, lo lanza enseguida y una vez, con el hándicap de antes', () => {
    renderHook(() => useRefrescoDelHandicapAlAbrir());

    expect(lanza).toHaveBeenCalledTimes(1);
    expect(lanza).toHaveBeenCalledWith({
      handicapDeAntes: 18,
      avisoDeAntes: false,
    });
  });

  it('H1c: con la ficha pendiente de confirmar, lo dice al lanzarlo (23 dic 2026)', () => {
    sesion = {
      user: { id: 'u-1', handicap: 18, rfeg_record_pending: true },
      sinConfirmar: false,
    };
    renderHook(() => useRefrescoDelHandicapAlAbrir());

    expect(lanza).toHaveBeenCalledWith({
      handicapDeAntes: 18,
      avisoDeAntes: true,
    });
  });

  it('H1b: sin hándicap, «antes» es null', () => {
    sesion = { user: { id: 'u-1' }, sinConfirmar: false };

    renderHook(() => useRefrescoDelHandicapAlAbrir());

    expect(lanza).toHaveBeenCalledWith({
      handicapDeAntes: null,
      avisoDeAntes: false,
    });
  });

  it('H1c: el del día espera un retardo al azar (hasta 20 s)', () => {
    toca.mockReturnValue('dia');

    renderHook(() => useRefrescoDelHandicapAlAbrir());

    expect(RETARDO_MAXIMO_MS).toBe(20_000);
    pasa(RETARDO_MAXIMO_MS * 0.5 - 1);
    expect(lanza).not.toHaveBeenCalled();
    pasa(1);
    expect(lanza).toHaveBeenCalledTimes(1);
  });

  it('H1d: si no toca ninguno (ya hoy, sin conexión), nada', () => {
    toca.mockReturnValue(null);

    renderHook(() => useRefrescoDelHandicapAlAbrir());
    pasa(RETARDO_MAXIMO_MS);

    expect(lanza).not.toHaveBeenCalled();
  });

  it('H2: sin confirmar no lo lanza; al confirmarse, sí', () => {
    sesion = { user: { id: 'u-1' }, sinConfirmar: true };
    const { rerender } = renderHook(() => useRefrescoDelHandicapAlAbrir());
    expect(lanza).not.toHaveBeenCalled();

    sesion = { user: { id: 'u-1', handicap: 18 }, sinConfirmar: false };
    rerender();

    expect(lanza).toHaveBeenCalledTimes(1);
    expect(lanza).toHaveBeenCalledWith({
      handicapDeAntes: 18,
      avisoDeAntes: false,
    });
  });

  it('H3: sin cuenta no lo lanza', () => {
    sesion = { user: null, sinConfirmar: false };

    renderHook(() => useRefrescoDelHandicapAlAbrir());

    expect(lanza).not.toHaveBeenCalled();
  });

  it('H4: si cambia el usuario de la misma cuenta (otro hándicap), no lo relanza', () => {
    const { rerender } = renderHook(() => useRefrescoDelHandicapAlAbrir());
    sesion = { user: { id: 'u-1', handicap: 11.8 }, sinConfirmar: false };
    rerender();

    expect(lanza).toHaveBeenCalledTimes(1);
  });

  it('H6: si cambia de cuenta (A → B), lo relanza con el hándicap de B', () => {
    const { rerender } = renderHook(() => useRefrescoDelHandicapAlAbrir());
    sesion = { user: { id: 'u-2', handicap: 30 }, sinConfirmar: false };
    rerender();

    expect(lanza).toHaveBeenCalledTimes(2);
    expect(lanza).toHaveBeenLastCalledWith({
      handicapDeAntes: 30,
      avisoDeAntes: false,
    });
  });

  it('H7: al volver a la app sin remontar, lo intenta otra vez', () => {
    toca.mockReturnValue(null);
    renderHook(() => useRefrescoDelHandicapAlAbrir());

    toca.mockReturnValue('dia');
    vuelve();
    pasa(RETARDO_MAXIMO_MS);

    expect(lanza).toHaveBeenCalledTimes(1);
  });

  it('H7b: al irse (oculta) no lo intenta', () => {
    toca.mockReturnValue(null);
    renderHook(() => useRefrescoDelHandicapAlAbrir());

    toca.mockReturnValue('dia');
    vuelve('hidden');
    pasa(RETARDO_MAXIMO_MS);

    expect(lanza).not.toHaveBeenCalled();
  });

  it('H8: si se desmonta (cerrar sesión) durante el retardo, no lo lanza ni escucha', () => {
    toca.mockReturnValue('dia');
    const { unmount } = renderHook(() => useRefrescoDelHandicapAlAbrir());

    unmount();
    pasa(RETARDO_MAXIMO_MS);
    vuelve();
    pasa(RETARDO_MAXIMO_MS);

    expect(lanza).not.toHaveBeenCalled();
  });

  it('H9: volver con el retardo en marcha no programa otro', () => {
    toca.mockReturnValue('dia');
    renderHook(() => useRefrescoDelHandicapAlAbrir());

    vuelve();
    vuelve();
    pasa(RETARDO_MAXIMO_MS);

    expect(lanza).toHaveBeenCalledTimes(1);
  });

  it('H10: un inicio de sesión con el del día esperando sale enseguida, y solo él', () => {
    toca.mockReturnValue('dia');
    renderHook(() => useRefrescoDelHandicapAlAbrir());

    toca.mockReturnValue('entrar');
    vuelve();
    expect(lanza).toHaveBeenCalledTimes(1);
    pasa(RETARDO_MAXIMO_MS);

    expect(lanza).toHaveBeenCalledTimes(1);
  });

  it('H11: al volver la cobertura (online) lo intenta otra vez', () => {
    toca.mockReturnValue(null);
    renderHook(() => useRefrescoDelHandicapAlAbrir());

    toca.mockReturnValue('dia');
    act(() => {
      globalThis.dispatchEvent(new globalThis.Event('online'));
    });
    pasa(RETARDO_MAXIMO_MS);

    expect(lanza).toHaveBeenCalledTimes(1);
  });

  it('H12: desmontado, volver la cobertura no hace nada', () => {
    toca.mockReturnValue(null);
    const { unmount } = renderHook(() => useRefrescoDelHandicapAlAbrir());
    unmount();

    toca.mockReturnValue('entrar');
    act(() => {
      globalThis.dispatchEvent(new globalThis.Event('online'));
    });

    expect(lanza).not.toHaveBeenCalled();
  });
});
