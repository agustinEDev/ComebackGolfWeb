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
 *   V4 rechazarla: 409 sin código o sin    | se relee y no se sale (si la ficha ya
 *      plaza                               | no se ve, lo dice su 404)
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
  // no se ve)
  it('V3: rechazar usa alRechazar', async () => {
    responder.mockResolvedValue({});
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

  // Ya no estaba pendiente o sin plaza: no se sale; se relee (la ficha puede
  // seguir viéndose, y si no, su relectura da 404 y lo dice)
  it.each([
    [Object.assign(new Error('x'), { status: 409 })],
    [
      Object.assign(new Error('x'), {
        status: 409,
        errorCode: 'INVITATION_NO_ROOM',
      }),
    ],
  ])('V4: rechazar con %o relee, no sale', async (error) => {
    responder.mockRejectedValue(error);
    const alCambiar = vi.fn();
    const alRechazar = vi.fn();
    const { result } = renderHook(() =>
      useResponderInvitacion({ alAceptar: vi.fn(), alCambiar, alRechazar }),
    );
    await act(async () => {
      await result.current.rechazar('inv-1');
    });
    expect(alCambiar).toHaveBeenCalled();
    expect(alRechazar).not.toHaveBeenCalled();
  });
});
