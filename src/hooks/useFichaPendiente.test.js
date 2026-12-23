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
const mockDeclara = vi.fn();
const mockCorrige = vi.fn();
vi.mock('../services/sesionCompartida', () => ({
  corrigeLaFichaEnLaSesion: (...a) => mockCorrige(...a),
}));
vi.mock('../composition', () => ({
  declareNotFederatedUseCase: { execute: (...a) => mockDeclara(...a) },
}));

const { useFichaPendiente } = await import('./useFichaPendiente');

describe('useFichaPendiente (23 dic 2026)', () => {
  let refetchUser;
  const monta = (user, sinConfirmar = false) =>
    renderHook(() => useFichaPendiente({ user, sinConfirmar, refetchUser }));

  beforeEach(() => {
    vi.clearAllMocks();
    refetchUser = vi.fn().mockResolvedValue(undefined);
    mockDeclara.mockResolvedValue({});
  });

  it.each([
    ['sin usuario', null, false, null],
    ['sin confirmar (sin red)', { rfeg_record_pending: true }, true, null],
    ['pendiente', { rfeg_record_pending: true }, false, true],
    ['no pendiente', { rfeg_record_pending: false }, false, false],
    // La copia del dispositivo, sin red: no trae el campo y no se sabe
    ['sin el campo (la copia del dispositivo)', { id: 'u-1' }, false, null],
    [
      'un valor que no es booleano',
      { rfeg_record_pending: 'true' },
      false,
      null,
    ],
    ['un null', { rfeg_record_pending: null }, false, null],
  ])('A1 (%s): lo pendiente', (_caso, user, sinConfirmar, esperado) => {
    expect(monta(user, sinConfirmar).result.current.pendiente).toBe(esperado);
  });

  it('A2: el diálogo se abre y se cierra; al confirmar se relee el usuario', async () => {
    const { result } = monta({ rfeg_record_pending: true });

    act(() => result.current.abre());
    expect(result.current.abierta).toBe(true);
    act(() => result.current.cierra());
    expect(result.current.abierta).toBe(false);
    expect(refetchUser).not.toHaveBeenCalled();

    act(() => result.current.abre());
    await act(() => result.current.alConfirmar());
    expect(result.current.abierta).toBe(false);
    expect(refetchUser).toHaveBeenCalledTimes(1);
  });

  it('A3: «No estoy federado» lo guarda, cierra el diálogo y relee el usuario, sin mensajes', async () => {
    const { result } = monta({ rfeg_record_pending: true });
    act(() => result.current.abre());
    expect(result.current.abierta).toBe(true);

    const respuesta = { id: 'u-1', rfegRecordPending: false };
    mockDeclara.mockResolvedValue(respuesta);
    // Antes de releer: si la relectura falla, la fila no se queda en Inicio
    refetchUser.mockImplementation(async () => {
      expect(mockCorrige).toHaveBeenCalledWith(respuesta);
    });

    await act(() => result.current.noEstoyFederado());

    expect(mockDeclara).toHaveBeenCalledTimes(1);
    expect(mockCorrige).toHaveBeenCalledTimes(1);
    expect(refetchUser).toHaveBeenCalledTimes(1);
    expect(customToast.error).not.toHaveBeenCalled();
    expect(result.current.enviando).toBe(false);
    expect(result.current.abierta).toBe(false);
  });

  it('A4: un doble toque no lo manda dos veces', async () => {
    let suelta;
    mockDeclara.mockReturnValue(
      new Promise((resolve) => {
        suelta = resolve;
      }),
    );
    const { result } = monta({ rfeg_record_pending: true });

    let primera;
    act(() => {
      primera = result.current.noEstoyFederado();
    });
    expect(result.current.enviando).toBe(true);
    await act(() => result.current.noEstoyFederado());
    expect(mockDeclara).toHaveBeenCalledTimes(1);

    await act(async () => {
      suelta({});
      await primera;
    });
    expect(result.current.enviando).toBe(false);
  });

  it('A5: si falla, lo dice, queda registrado y no se relee', async () => {
    const fallo = Object.assign(new Error('x'), { status: 500 });
    mockDeclara.mockRejectedValue(fallo);
    const { result } = monta({ rfeg_record_pending: true });

    act(() => result.current.abre());
    await act(() => result.current.noEstoyFederado());

    expect(customToast.error).toHaveBeenCalledWith(
      'pendingActions.notFederatedFailed',
    );
    // Y el diálogo sigue abierto, para reintentarlo
    expect(result.current.abierta).toBe(true);
    expect(refetchUser).not.toHaveBeenCalled();
    expect(mockRegistra).toHaveBeenCalledWith(
      'useFichaPendiente.declaring-not-federated',
      expect.any(String),
      fallo,
    );
    expect(result.current.enviando).toBe(false);
  });
});
