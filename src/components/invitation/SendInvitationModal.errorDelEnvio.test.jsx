import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from '@testing-library/react';

vi.mock('../../utils/toast', () => ({
  default: { error: vi.fn(), success: vi.fn() },
}));

const { default: SendInvitationModal } = await import('./SendInvitationModal');
const customToast = (await import('../../utils/toast')).default;

/**
 * Por qué no se pudo enviar, dentro de la ventana y junto al botón (batería del
 * Kind antes de la v2.97.0: el aviso de abajo tapaba el botón de enviar a 360 px).
 * La pantalla devuelve qué decir ({texto, campo}); la ventana lo guarda y lo pinta.
 *
 *   caso | situación                                         | qué pasa
 *   -----|---------------------------------------------------|-------------------------------------------
 *   E1   | por correo, la pantalla devuelve un texto         | alerta justo encima del botón de enviar
 *   E2   | desde amigos (sin botón de enviar)                | alerta arriba de la lista
 *   E3   | el texto es del mensaje (lleva un enlace)          | bajo el mensaje, no junto al botón
 *   E4   | se corrige el correo o se vuelve a enviar          | se borra
 *   E4b  | desde amigos (sin formulario), otro envío          | se borra mientras va
 *   E5   | en búsqueda se quita al elegido                    | se borra (era de esa persona)
 *   E6   | la ventana se cierra antes de la respuesta         | lo dice un aviso
 *   E6b  | se cambia de pestaña antes de la respuesta        | lo dice un aviso, no la otra pestaña
 *   E7   | sale bien                                         | ninguna alerta y el formulario, vacío
 */

const pinta = (props = {}) =>
  render(
    <SendInvitationModal
      isOpen
      onClose={vi.fn()}
      onSend={vi.fn()}
      onSendByUserId={vi.fn()}
      onSearchUsers={vi.fn().mockResolvedValue([])}
      isProcessing={false}
      t={(clave) => clave}
      {...props}
    />,
  );

const porCorreo = async (correo = 'nadie@example.com') => {
  fireEvent.click(screen.getByTestId('tab-by-email'));
  fireEvent.change(screen.getByTestId('invitation-email-input'), {
    target: { value: correo },
  });
  fireEvent.click(screen.getByTestId('send-invitation-button'));
};

describe('SendInvitationModal · por qué no se pudo enviar, dentro', () => {
  beforeEach(() => vi.clearAllMocks());

  it('E1: por correo, el texto sale como alerta justo encima del botón', async () => {
    pinta({ onSend: vi.fn().mockResolvedValue({ texto: 'Sin cupo hoy' }) });

    await porCorreo();

    const alerta = await screen.findByTestId('error-del-envio');
    expect(alerta).toHaveAttribute('role', 'alert');
    expect(alerta).toHaveTextContent('Sin cupo hoy');
    // Junto al botón: lo siguiente es la fila de botones con el de enviar
    expect(alerta.nextElementSibling).toContainElement(
      screen.getByTestId('send-invitation-button'),
    );
    expect(customToast.error).not.toHaveBeenCalled();
  });

  it('E2: desde amigos, arriba de la lista', async () => {
    pinta({
      friends: [{ otherUserId: 'u-1', otherUserName: 'Ana' }],
      onSendByUserId: vi.fn().mockResolvedValue({ texto: 'Ya invitada' }),
    });

    fireEvent.click(await screen.findByTestId('invite-friend-u-1'));

    expect(await screen.findByTestId('error-del-envio')).toHaveTextContent(
      'Ya invitada',
    );
  });

  it('E3: si el texto es del mensaje, va bajo el mensaje', async () => {
    pinta({
      onSend: vi
        .fn()
        .mockResolvedValue({ texto: 'Sin enlaces', campo: 'mensaje' }),
    });

    await porCorreo();

    expect(await screen.findByTestId('message-error')).toHaveTextContent(
      'Sin enlaces',
    );
    expect(screen.queryByTestId('error-del-envio')).toBeNull();
  });

  it('E4: se borra al corregir el correo y al volver a enviar', async () => {
    let termina;
    const onSend = vi
      .fn()
      .mockResolvedValueOnce({ texto: 'Sin cupo hoy' })
      .mockImplementationOnce(() => new Promise((ok) => (termina = ok)));
    pinta({ onSend });
    await porCorreo();
    await screen.findByTestId('error-del-envio');

    fireEvent.change(screen.getByTestId('invitation-email-input'), {
      target: { value: 'otra@example.com' },
    });
    expect(screen.queryByTestId('error-del-envio')).toBeNull();

    onSend.mockResolvedValueOnce({ texto: 'Sin cupo hoy' });
    fireEvent.click(screen.getByTestId('send-invitation-button'));
    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId('error-del-envio')).toBeNull();
    await act(async () => termina(true));
  });

  it('E4b: desde amigos, otro envío borra el error mientras va', async () => {
    let termina;
    const onSendByUserId = vi
      .fn()
      .mockResolvedValueOnce({ texto: 'Ya invitada' })
      .mockImplementationOnce(() => new Promise((ok) => (termina = ok)));
    pinta({
      friends: [
        { otherUserId: 'u-1', otherUserName: 'Ana' },
        { otherUserId: 'u-2', otherUserName: 'Bea' },
      ],
      onSendByUserId,
    });
    fireEvent.click(await screen.findByTestId('invite-friend-u-1'));
    await screen.findByTestId('error-del-envio');

    fireEvent.click(screen.getByTestId('invite-friend-u-2'));

    await waitFor(() =>
      expect(screen.queryByTestId('error-del-envio')).toBeNull(),
    );
    await act(async () => termina(true));
  });

  it('E5: en búsqueda, quitar al elegido borra el error de esa persona', async () => {
    pinta({
      onSearchUsers: vi
        .fn()
        .mockResolvedValue([
          { id: 'u-7', firstName: 'Carla', lastName: 'Ruiz' },
        ]),
      onSendByUserId: vi.fn().mockResolvedValue({ texto: 'Ya invitada' }),
    });
    fireEvent.click(screen.getByTestId('tab-search-user'));
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Carla' },
    });
    fireEvent.click(await screen.findByText(/Carla/));
    fireEvent.click(screen.getByTestId('send-invitation-button'));
    await screen.findByTestId('error-del-envio');

    fireEvent.click(screen.getByTestId('clear-selected-user'));

    // Era de la anterior: con otra persona por elegir no puede seguir ahí
    expect(screen.queryByTestId('error-del-envio')).toBeNull();
  });

  it('E6: cerrada antes de la respuesta, lo dice un aviso', async () => {
    let responde;
    const { unmount } = pinta({
      onSend: vi.fn(() => new Promise((ok) => (responde = ok))),
    });
    await porCorreo();
    unmount();

    await act(async () => responde({ texto: 'Sin cupo hoy' }));

    expect(customToast.error).toHaveBeenCalledWith('Sin cupo hoy');
  });

  it('E6b: cambiada la pestaña antes de la respuesta, lo dice un aviso', async () => {
    let responde;
    pinta({ onSend: vi.fn(() => new Promise((ok) => (responde = ok))) });
    await porCorreo();
    fireEvent.click(screen.getByTestId('tab-friends'));

    await act(async () => responde({ texto: 'Sin enlaces', campo: 'mensaje' }));

    expect(customToast.error).toHaveBeenCalledWith('Sin enlaces');
    expect(screen.queryByTestId('error-del-envio')).toBeNull();
  });

  it('E7: si sale bien, ni alerta ni correo escrito', async () => {
    pinta({ onSend: vi.fn().mockResolvedValue(true) });

    await porCorreo();

    await waitFor(() =>
      expect(screen.getByTestId('invitation-email-input')).toHaveValue(''),
    );
    expect(screen.queryByTestId('error-del-envio')).toBeNull();
  });
});
