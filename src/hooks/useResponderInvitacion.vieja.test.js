import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useResponderInvitacion } from './useResponderInvitacion';

/**
 * Aceptar una invitación de antes de que el organizador te quitara (API, 12
 * dic 2026): 409 INVITATION_SUPERSEDED. Ya no vale: se dice, y sale de la
 * lista (el servidor la retira al intentarlo).
 *
 *   caso                                   | qué pasa
 *   ---------------------------------------|-------------------------------------
 *   V1 en «Mis invitaciones»               | su aviso y se relee la lista
 *   V2 en la ficha (con `alRechazar`)      | su aviso y se sale como al rechazar
 *                                          | (la ficha de un privado ya no se ve)
 *   V3 rechazarla con `alRechazar`         | se sale con él, no se relee
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../utils/toast', () => ({ default: toast }));
vi.mock('./useGeneroParaApuntarse', () => ({
  useGeneroParaApuntarse: () => ({
    falta: false,
    guardar: vi.fn(),
    refrescar: vi.fn(),
  }),
}));
const responder = vi.hoisted(() => vi.fn());
vi.mock('../composition', () => ({
  respondToInvitationUseCase: { execute: (...a) => responder(...a) },
}));

const vieja = () =>
  Object.assign(new Error('superseded'), {
    status: 409,
    errorCode: 'INVITATION_SUPERSEDED',
  });

const acepta = async (opciones) => {
  const { result } = renderHook(() =>
    useResponderInvitacion({ alAceptar: vi.fn(), ...opciones }),
  );
  act(() => {
    result.current.aceptar('inv-1');
  });
  await act(async () => {
    result.current.preguntaDeLaBarra.onConfirm('YELLOW', null);
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  responder.mockRejectedValue(vieja());
});

describe('useResponderInvitacion · invitación de antes de quitarte', () => {
  it('V1: en la lista, su aviso y se relee', async () => {
    const alCambiar = vi.fn();
    await acepta({ alCambiar });
    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('errors.invitationSuperseded'),
    );
    expect(alCambiar).toHaveBeenCalled();
  });

  it('V2: en la ficha, su aviso y se sale como al rechazar', async () => {
    const alCambiar = vi.fn();
    const alRechazar = vi.fn();
    await acepta({ alCambiar, alRechazar });
    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('errors.invitationSuperseded'),
    );
    expect(alRechazar).toHaveBeenCalled();
    expect(alCambiar).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  // Rechazarla en la ficha de un privado: se sale con `alRechazar` (la ficha ya
  // no se ve); también cuando ya no estaba pendiente (sin aviso)
  it.each([
    ['bien', () => responder.mockResolvedValue({})],
    [
      'ya no pendiente',
      () =>
        responder.mockRejectedValue(
          Object.assign(new Error('x'), { status: 409 }),
        ),
    ],
  ])('V3: rechazar (%s) usa alRechazar', async (_, prepara) => {
    prepara();
    const alCambiar = vi.fn();
    const alRechazar = vi.fn();
    const { result } = renderHook(() =>
      useResponderInvitacion({ alAceptar: vi.fn(), alCambiar, alRechazar }),
    );
    await act(async () => {
      await result.current.rechazar('inv-1');
    });
    expect(alRechazar).toHaveBeenCalled();
    expect(alCambiar).not.toHaveBeenCalled();
  });
});
