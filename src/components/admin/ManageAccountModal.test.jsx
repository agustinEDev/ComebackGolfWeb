import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import ManageAccountModal from './ManageAccountModal';

/**
 * Gestionar la cuenta desde el panel. Lo de eliminar (2 dic 2026): eliminar
 * anonimiza («Jugador eliminado»).
 *
 *   #   | la API responde                          | qué se ve
 *   ----|------------------------------------------|----------------------------------------
 *   M1  | 409 ACCOUNT_IN_ACTIVE_COMPETITION, lista | «No se puede eliminar mientras…», cada
 *       |                                          | cosa con su nombre y su papel (sin
 *       |                                          | enlaces), la pista; vuelve a desactivar
 *   M1b | ACCOUNT_IN_ACTIVE_COMPETITION sin lista  | el aviso, sin lista
 *   M2  | otro 409 (sin ese código)                | el texto del error, en su caja; sin
 *       |                                          | aviso de bloqueo; eliminar sigue ahí
 *   M3  | 409 ACCOUNT_ANONYMIZED al reactivar      | «Esta cuenta ya está eliminada», sin el
 *       |                                          | aviso de bloqueo
 *   M4  | 404 al eliminar (ya eliminada; lo que    | igual
 *       | de verdad responde la API)               |
 *   M5  | 404 al reactivar                         | el texto del error, no «ya eliminada»
 *   M6  | 404 al eliminar que no es de la API      | el texto del error, no «ya eliminada»
 *       | (proxy, CDN, portal cautivo)             |
 *   X1  | las dos cajas                            | role="alert": se anuncian al salir
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, params) => {
      if (key === 'manageModal.confirmDeleteWord') return 'DELETE';
      return params?.name ? `${key}_${params.name}` : key;
    },
  }),
}));

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, initial, animate, transition, ...rest }) => {
      void initial;
      void animate;
      void transition;
      return <div {...rest}>{children}</div>;
    },
  },
}));

const activeUser = {
  id: 'u1',
  firstName: 'Friend',
  lastName: 'Testing',
  isActive: true,
};

const inactiveUser = { ...activeUser, isActive: false };

describe('ManageAccountModal', () => {
  it('defaults to the deactivate option for an active user', () => {
    render(
      <ManageAccountModal
        user={activeUser}
        onToggleActive={vi.fn()}
        onDelete={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('button', { name: 'manageModal.confirmDeactivate' }),
    ).toBeInTheDocument();
  });

  it('defaults to the reactivate option for an inactive user', () => {
    render(
      <ManageAccountModal
        user={inactiveUser}
        onToggleActive={vi.fn()}
        onDelete={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('button', { name: 'manageModal.confirmReactivate' }),
    ).toBeInTheDocument();
  });

  it('calls onToggleActive when confirming the default deactivate option', async () => {
    const onToggleActive = vi.fn().mockResolvedValue();
    render(
      <ManageAccountModal
        user={activeUser}
        onToggleActive={onToggleActive}
        onDelete={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'manageModal.confirmDeactivate' }),
    );

    await waitFor(() => expect(onToggleActive).toHaveBeenCalled());
  });

  it('disables the confirm button for delete until DELETE is typed', () => {
    render(
      <ManageAccountModal
        user={activeUser}
        onToggleActive={vi.fn()}
        onDelete={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole('radio', { name: /manageModal.deleteOption/ }),
    );
    const confirmButton = screen.getByRole('button', {
      name: 'manageModal.confirmDelete',
    });
    expect(confirmButton).toBeDisabled();

    const confirmInput = screen.getByPlaceholderText(
      'manageModal.confirmDeletePlaceholder',
    );
    fireEvent.change(confirmInput, { target: { value: 'ELIMINAR' } });
    expect(confirmButton).toBeDisabled();

    fireEvent.change(confirmInput, { target: { value: 'DELETE' } });
    expect(confirmButton).not.toBeDisabled();
  });

  it('calls onDelete once the confirmation word is typed and confirm is clicked', async () => {
    const onDelete = vi.fn().mockResolvedValue();
    render(
      <ManageAccountModal
        user={activeUser}
        onToggleActive={vi.fn()}
        onDelete={onDelete}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole('radio', { name: /manageModal.deleteOption/ }),
    );
    fireEvent.change(
      screen.getByPlaceholderText('manageModal.confirmDeletePlaceholder'),
      {
        target: { value: 'DELETE' },
      },
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'manageModal.confirmDelete' }),
    );

    await waitFor(() => expect(onDelete).toHaveBeenCalled());
  });

  it('M1b: shows the blocked message when onDelete rejects with a 409 ACCOUNT_IN_ACTIVE_COMPETITION', async () => {
    const error = new Error('has created one or more quick matches');
    error.status = 409;
    error.errorCode = 'ACCOUNT_IN_ACTIVE_COMPETITION';
    const onDelete = vi.fn().mockRejectedValue(error);
    render(
      <ManageAccountModal
        user={activeUser}
        onToggleActive={vi.fn()}
        onDelete={onDelete}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole('radio', { name: /manageModal.deleteOption/ }),
    );
    fireEvent.change(
      screen.getByPlaceholderText('manageModal.confirmDeletePlaceholder'),
      {
        target: { value: 'DELETE' },
      },
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'manageModal.confirmDelete' }),
    );

    const titulo = await screen.findByText('manageModal.deleteBlockedTitle');
    expect(titulo.closest('[role="alert"]')).not.toBeNull();
    expect(
      screen.getByText('manageModal.deleteBlockedHint'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('shows a generic error for non-409 failures', async () => {
    const onToggleActive = vi
      .fn()
      .mockRejectedValue(new Error('Network error'));
    render(
      <ManageAccountModal
        user={activeUser}
        onToggleActive={onToggleActive}
        onDelete={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'manageModal.confirmDeactivate' }),
    );

    // Un fallo sin estado HTTP no se enseña tal cual: el aviso traducido
    expect(
      await screen.findByText('manageModal.genericError'),
    ).toBeInTheDocument();
  });

  it('calls onCancel when the cancel button is clicked', () => {
    const onCancel = vi.fn();
    render(
      <ManageAccountModal
        user={activeUser}
        onToggleActive={vi.fn()}
        onDelete={vi.fn()}
        onCancel={onCancel}
      />,
    );

    const cancelButtons = screen.getAllByRole('button', {
      name: 'manageModal.cancel',
    });
    fireEvent.click(cancelButtons[cancelButtons.length - 1]);

    expect(onCancel).toHaveBeenCalled();
  });

  const eliminaConfirmando = () => {
    fireEvent.click(
      screen.getByRole('radio', { name: /manageModal.deleteOption/ }),
    );
    fireEvent.change(
      screen.getByPlaceholderText('manageModal.confirmDeletePlaceholder'),
      { target: { value: 'DELETE' } },
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'manageModal.confirmDelete' }),
    );
  };
  const conflicto = (errorCode, data) =>
    Object.assign(new Error('x'), { status: 409, errorCode, data });

  it('M1: en algo en juego, dice qué y con qué papel, y vuelve a desactivar', async () => {
    const onDelete = vi.fn().mockRejectedValue(
      conflicto('ACCOUNT_IN_ACTIVE_COMPETITION', {
        blocking: [
          {
            type: 'competition',
            id: 'c1',
            name: 'Copa de Otoño',
            role: 'vice_captain',
          },
          {
            type: 'quick_match',
            id: 'q1',
            name: '2026-12-01',
            role: 'creator',
          },
        ],
      }),
    );
    render(
      <ManageAccountModal
        user={activeUser}
        onToggleActive={vi.fn()}
        onDelete={onDelete}
        onCancel={vi.fn()}
      />,
    );

    eliminaConfirmando();

    expect(
      await screen.findByText('manageModal.deleteBlockedTitle'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('manageModal.deleteBlockedHint'),
    ).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent(
      'common:accountBlocking.item.competition_Copa de Otoño',
    );
    expect(items[0]).toHaveTextContent(
      'common:accountBlocking.role.vice_captain',
    );
    expect(items[1]).toHaveTextContent(
      'common:accountBlocking.item.quickMatch',
    );
    expect(items[1]).toHaveTextContent('common:accountBlocking.role.creator');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    // Ya no se ofrece eliminar: desactivar
    expect(
      screen.queryByRole('radio', { name: /manageModal.deleteOption/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'manageModal.confirmDeactivate' }),
    ).toBeInTheDocument();
  });

  it('M2: otro 409 dice su texto, sin el aviso de bloqueo', async () => {
    const error = new Error('The account changed meanwhile');
    error.status = 409;
    render(
      <ManageAccountModal
        user={activeUser}
        onToggleActive={vi.fn()}
        onDelete={vi.fn().mockRejectedValue(error)}
        onCancel={vi.fn()}
      />,
    );

    eliminaConfirmando();

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('The account changed meanwhile');
    expect(
      screen.queryByText('manageModal.deleteBlockedTitle'),
    ).not.toBeInTheDocument();
    // Eliminar sigue ofrecido: no está bloqueada
    expect(
      screen.getByRole('radio', { name: /manageModal.deleteOption/ }),
    ).toBeInTheDocument();
  });

  it('M3: reactivar una cuenta ya eliminada lo dice', async () => {
    render(
      <ManageAccountModal
        user={inactiveUser}
        onToggleActive={vi
          .fn()
          .mockRejectedValue(conflicto('ACCOUNT_ANONYMIZED'))}
        onDelete={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'manageModal.confirmReactivate' }),
    );

    expect(await screen.findByText('users.alreadyDeleted')).toBeInTheDocument();
    expect(
      screen.queryByText('manageModal.deleteBlockedTitle'),
    ).not.toBeInTheDocument();
  });

  it('M4: eliminar una cuenta ya eliminada (404) lo dice, en una caja que se anuncia', async () => {
    const noEsta = Object.assign(new Error('User not found'), {
      status: 404,
      deLaApi: true,
    });
    render(
      <ManageAccountModal
        user={activeUser}
        onToggleActive={vi.fn()}
        onDelete={vi.fn().mockRejectedValue(noEsta)}
        onCancel={vi.fn()}
      />,
    );

    eliminaConfirmando();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'users.alreadyDeleted',
    );
    expect(
      screen.queryByText('manageModal.deleteBlockedTitle'),
    ).not.toBeInTheDocument();
  });

  it('M5: un 404 al reactivar no es «ya eliminada»', async () => {
    const noEsta = Object.assign(new Error('User not found'), {
      status: 404,
      deLaApi: true,
    });
    render(
      <ManageAccountModal
        user={inactiveUser}
        onToggleActive={vi.fn().mockRejectedValue(noEsta)}
        onDelete={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'manageModal.confirmReactivate' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'User not found',
    );
  });

  it('M6: un 404 al eliminar que no viene de la API no es «ya eliminada»', async () => {
    const noEsDeLaApi = Object.assign(new Error('Not Found'), { status: 404 });
    render(
      <ManageAccountModal
        user={activeUser}
        onToggleActive={vi.fn()}
        onDelete={vi.fn().mockRejectedValue(noEsDeLaApi)}
        onCancel={vi.fn()}
      />,
    );

    eliminaConfirmando();

    const aviso = await screen.findByRole('alert');
    expect(aviso).not.toHaveTextContent('users.alreadyDeleted');
  });
});
