import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';

/**
 * El error del envío, dentro de la ventana, no se queda colgado (revisión local de
 * la PR que lo metió dentro):
 *
 *   caso | situación                                              | qué pasa
 *   -----|--------------------------------------------------------|----------------------------------------
 *   C1   | se cierra la ventana mientras se confirma la verificación | el error sale como aviso, no se guarda
 */

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, params) => (params ? `${key} ${JSON.stringify(params)}` : key),
    i18n: { language: 'es' },
  }),
}));

const sesion = {
  user: { id: 'user-1', first_name: 'Test', last_name: 'User' },
  loading: false,
};
vi.mock('../../hooks/useAuth', () => ({ useAuth: () => sesion }));
// La copia dice «sin verificar»: cada envío espera a `confirma`, que se controla aquí
const verificacion = { sinVerificar: true, confirma: vi.fn() };
vi.mock('../../hooks/useCorreoVerificado', () => ({
  useCorreoVerificado: () => verificacion,
}));
vi.mock('../../hooks/useUserRoles', () => ({
  useUserRoles: () => ({
    isAdmin: false,
    isCreator: true,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));
vi.mock('../../components/layout/HeaderAuth', () => ({ default: () => null }));
// El modal de enviar, reducido a lo que importa aquí: dispara el envío
vi.mock('../../components/invitation/SendInvitationModal', () => ({
  default: ({ isOpen, onSendByUserId, onSend, errorDelEnvio, onClose }) =>
    isOpen ? (
      <>
        {errorDelEnvio && <p role="alert">{errorDelEnvio}</p>}
        <button onClick={onClose}>cerrar la ventana</button>
        <button onClick={() => onSendByUserId('u-9', null)}>
          enviar a u-9
        </button>
        <button onClick={() => onSend('nuevo@test.com', null)}>
          enviar por correo
        </button>
      </>
    ) : null,
}));

const mockDetalle = vi.fn();
const mockLista = vi.fn();
const mockRetirar = vi.fn();
const mockEnviar = vi.fn();
const mockEnviarPorCorreo = vi.fn();
vi.mock('../../composition', () => ({
  getCompetitionDetailUseCase: { execute: (...a) => mockDetalle(...a) },
  listCompetitionInvitationsUseCase: { execute: (...a) => mockLista(...a) },
  cancelInvitationUseCase: { execute: (...a) => mockRetirar(...a) },
  sendInvitationByEmailUseCase: {
    execute: (...a) => mockEnviarPorCorreo(...a),
  },
  sendInvitationUseCase: { execute: (...a) => mockEnviar(...a) },
  searchUsersUseCase: { execute: vi.fn().mockResolvedValue([]) },
  listFriendsUseCase: {
    execute: vi.fn().mockResolvedValue({ friendships: [], totalCount: 0 }),
  },
  listEnrollmentsUseCase: { execute: vi.fn().mockResolvedValue([]) },
}));
vi.mock('../../utils/toast', () => ({
  default: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

const InvitationsPage = (await import('./InvitationsPage')).default;
const customToast = (await import('../../utils/toast')).default;

const competicion = (extra = {}) => ({
  id: 'comp-1',
  name: 'Summer Cup',
  status: 'ACTIVE',
  maxPlayers: 12,
  enrolledCount: 4,
  ...extra,
});

const pinta = () =>
  render(
    <MemoryRouter initialEntries={['/creator/competitions/comp-1/invitations']}>
      <Routes>
        <Route
          path="/creator/competitions/:id/invitations"
          element={<InvitationsPage />}
        />
      </Routes>
    </MemoryRouter>,
  );

const sinCupo = () =>
  Object.assign(new Error('Sin cupo'), {
    status: 429,
    errorCode: 'INVITATION_EMAIL_DAILY_LIMIT',
    data: { error_code: 'INVITATION_EMAIL_DAILY_LIMIT', limit: 50 },
  });

describe('InvitationsPage · el error del envío no se queda colgado (revisión local)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    verificacion.confirma.mockResolvedValue(true);
    mockDetalle.mockResolvedValue(competicion());
    mockLista.mockResolvedValue({ invitations: [], totalCount: 0 });
  });

  it('C1: cerrada la ventana mientras se confirma, el error sale como aviso y no se guarda', async () => {
    let confirmado;
    verificacion.confirma.mockImplementationOnce(
      () => new Promise((ok) => (confirmado = ok)),
    );
    mockEnviarPorCorreo.mockRejectedValueOnce(sinCupo());
    pinta();
    fireEvent.click(await screen.findByText('creator.sendNew'));
    fireEvent.click(await screen.findByText('enviar por correo'));
    fireEvent.click(screen.getByText('cerrar la ventana'));

    await act(async () => confirmado(true));

    await waitFor(() =>
      expect(customToast.error).toHaveBeenCalledWith(
        'errors.emailDailyLimited {"count":50}',
      ),
    );
    fireEvent.click(await screen.findByText('creator.sendNew'));
    expect(await screen.findByText('enviar por correo')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
