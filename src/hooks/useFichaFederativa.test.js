import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import customToast from '../utils/toast';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave }),
}));
vi.mock('../utils/toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));
const mockRegistra = vi.fn();
vi.mock('../utils/registraElFallo', () => ({
  registraElFallo: (...a) => mockRegistra(...a),
}));
const mockQuita = vi.fn();
const mockCorrige = vi.fn();
vi.mock('../services/sesionCompartida', () => ({
  corrigeLaFichaEnLaSesion: (...a) => mockCorrige(...a),
}));
vi.mock('../composition', () => ({
  unlinkRfegRecordUseCase: { execute: (...a) => mockQuita(...a) },
}));

const mockQuitaRecordatorio = vi.fn();
vi.mock('../services/refrescoDeHandicapApuntes', () => ({
  quitaRecordatorioDeHandicap: () => mockQuitaRecordatorio(),
}));

const { useFichaFederativa } = await import('./useFichaFederativa');

describe('useFichaFederativa (23 dic 2026)', () => {
  let refetchUser;
  beforeEach(() => {
    vi.clearAllMocks();
    refetchUser = vi.fn().mockResolvedValue(undefined);
    mockQuita.mockResolvedValue({});
  });

  it('F1: «¿Eres tú?» se abre y se cierra', () => {
    const { result } = renderHook(() => useFichaFederativa({ refetchUser }));
    expect(result.current.abierta).toBe(false);

    act(() => result.current.abre());
    expect(result.current.abierta).toBe(true);

    act(() => result.current.cierra());
    expect(result.current.abierta).toBe(false);
    expect(refetchUser).not.toHaveBeenCalled();
    expect(mockQuitaRecordatorio).not.toHaveBeenCalled();
  });

  it('F2: al confirmar se cierra y se relee el usuario', async () => {
    const { result } = renderHook(() => useFichaFederativa({ refetchUser }));
    act(() => result.current.abre());

    await act(() => result.current.alConfirmar());

    expect(result.current.abierta).toBe(false);
    expect(refetchUser).toHaveBeenCalledTimes(1);
    // Con la ficha llega su hándicap: el «Ahora no» de Inicio sobra
    expect(mockQuitaRecordatorio).toHaveBeenCalledTimes(1);
  });

  it('F3: «No soy yo» quita la ficha, relee el usuario y lo dice', async () => {
    const { result } = renderHook(() => useFichaFederativa({ refetchUser }));

    const respuesta = { id: 'u-1', rfegLicence: null };
    mockQuita.mockResolvedValue(respuesta);
    // Antes de releer: si la relectura falla, la licencia no sigue a la vista
    refetchUser.mockImplementation(async () => {
      expect(mockCorrige).toHaveBeenCalledWith(respuesta);
    });

    await act(() => result.current.noSoyYo());

    expect(mockQuita).toHaveBeenCalledTimes(1);
    expect(mockCorrige).toHaveBeenCalledTimes(1);
    expect(refetchUser).toHaveBeenCalledTimes(1);
    expect(customToast.success).toHaveBeenCalledWith('rfegRecord.removed');
    expect(customToast.error).not.toHaveBeenCalled();
    expect(result.current.quitando).toBe(false);
  });

  it('F4: mientras se quita, lo dice', async () => {
    let suelta;
    mockQuita.mockReturnValue(
      new Promise((resolve) => {
        suelta = resolve;
      }),
    );
    const { result } = renderHook(() => useFichaFederativa({ refetchUser }));

    let enVuelo;
    act(() => {
      enVuelo = result.current.noSoyYo();
    });
    expect(result.current.quitando).toBe(true);

    await act(async () => {
      suelta({});
      await enVuelo;
    });
    expect(result.current.quitando).toBe(false);
  });

  it('F5: si falla, lo dice, queda registrado y no se relee', async () => {
    const fallo = Object.assign(new Error('x'), { status: 500 });
    mockQuita.mockRejectedValue(fallo);
    const { result } = renderHook(() => useFichaFederativa({ refetchUser }));

    await act(() => result.current.noSoyYo());

    expect(customToast.error).toHaveBeenCalledWith('rfegRecord.removeFailed');
    expect(customToast.success).not.toHaveBeenCalled();
    expect(refetchUser).not.toHaveBeenCalled();
    expect(mockRegistra).toHaveBeenCalledWith(
      'useFichaFederativa.unlinking-the-rfeg-record',
      expect.any(String),
      fallo,
    );
    expect(result.current.quitando).toBe(false);
  });
});
