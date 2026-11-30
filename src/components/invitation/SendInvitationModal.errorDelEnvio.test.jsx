import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SendInvitationModal from './SendInvitationModal';

/**
 * El error del envío, dentro de la ventana (batería del Kind antes de la v2.97.0):
 * el aviso de abajo tapaba el botón de enviar a 360 px.
 *
 *   caso | situación                                   | qué pasa
 *   -----|---------------------------------------------|-----------------------------------
 *   E1   | la pantalla pasa un error                   | se ve bajo las pestañas, como alerta
 *   E2   | en cualquiera de las tres pestañas          | se sigue viendo
 *   E3   | se corrige el correo                        | avisa a la pantalla para borrarlo
 *   E4   | se cambia de pestaña                        | avisa a la pantalla para borrarlo
 *   E5   | sin error                                   | ninguna alerta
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

describe('SendInvitationModal · el error del envío, dentro', () => {
  it('E1: el error de la pantalla se ve como alerta bajo las pestañas', () => {
    pinta({ errorDelEnvio: 'Ya has enviado 50 invitaciones por correo' });

    const alerta = screen.getByTestId('error-del-envio');
    expect(alerta).toHaveAttribute('role', 'alert');
    expect(alerta).toHaveTextContent(
      'Ya has enviado 50 invitaciones por correo',
    );
    // Bajo la barra de pestañas, no al pie
    expect(
      screen.getByTestId('invitation-tabs').compareDocumentPosition(alerta) &
        globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('E2: se ve en las tres pestañas', () => {
    pinta({ errorDelEnvio: 'Sin cupo' });

    for (const pestana of ['tab-friends', 'tab-search-user', 'tab-by-email']) {
      fireEvent.click(screen.getByTestId(pestana));
      expect(screen.getByTestId('error-del-envio')).toHaveTextContent(
        'Sin cupo',
      );
    }
  });

  it('E3: al corregir el correo avisa para borrarlo', () => {
    const onCorrige = vi.fn();
    pinta({ errorDelEnvio: 'Sin cupo', onCorrige });
    fireEvent.click(screen.getByTestId('tab-by-email'));
    onCorrige.mockClear();

    fireEvent.change(screen.getByTestId('invitation-email-input'), {
      target: { value: 'otra@example.com' },
    });

    expect(onCorrige).toHaveBeenCalledTimes(1);
  });

  it('E4: al cambiar de pestaña avisa para borrarlo', () => {
    const onCorrige = vi.fn();
    pinta({ errorDelEnvio: 'Sin cupo', onCorrige });

    fireEvent.click(screen.getByTestId('tab-search-user'));

    expect(onCorrige).toHaveBeenCalled();
  });

  it('E5: sin error no hay alerta', () => {
    pinta();

    expect(screen.queryByTestId('error-del-envio')).toBeNull();
  });
});
