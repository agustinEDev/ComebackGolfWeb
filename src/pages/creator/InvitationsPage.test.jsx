import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  within,
  waitFor,
  fireEvent,
  act,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router';

// Envuelve el `navigate` de verdad para poder afirmar que NO se llama en pleno
// render, que es justo el defecto de FE #656. El aviso de React («Cannot update
// a component while rendering a different component») no llega a jsdom, así que
// espiar la consola no distinguiría nada
const navegacionesAMano = vi.hoisted(() => []);
vi.mock('react-router', async (importarElDeVerdad) => {
  const real = await importarElDeVerdad();
  const { useCallback } = await import('react');
  return {
    ...real,
    // Memorizado, como el de verdad: el router da siempre la misma función
    useNavigate: () => {
      const navegar = real.useNavigate();
      return useCallback(
        (...args) => {
          navegacionesAMano.push(args);
          return navegar(...args);
        },
        [navegar],
      );
    },
  };
});
import InvitationsPage from './InvitationsPage';
import customToast from '../../utils/toast';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, params) => {
      if (params?.count !== undefined) return `${key}_${params.count}`;
      return key;
    },
    i18n: { language: 'en' },
  }),
}));

// La sesión, SIEMPRE el mismo objeto: `user` es dependencia de la carga de la
// pantalla, y uno nuevo en cada render la volvería a pedir sin parar. En la app
// no pasa, porque `user` sale de un `useState`
const sesionDePrueba = {
  user: { id: 'user-1', first_name: 'Test', last_name: 'User' },
  loading: false,
};

vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => sesionDePrueba,
}));
// El aviso de verificar, sin su reenvío de verdad (B-17)
vi.mock('../../components/auth/AvisoVerificaParaLlegarAOtros', () => ({
  default: () => <div data-testid="aviso-verificar" />,
}));

const mockRefetchRoles = vi.hoisted(() => vi.fn());

const rolesActuales = vi.hoisted(() => ({
  valor: { isAdmin: false, isCreator: true, isLoading: false, error: null },
}));

vi.mock('../../hooks/useUserRoles', () => ({
  useUserRoles: () => ({ ...rolesActuales.valor, refetch: mockRefetchRoles }),
}));

vi.mock('../../components/layout/HeaderAuth', () => ({
  default: () => <div data-testid="header-auth">Header</div>,
}));

const mockGetCompetitionDetail = vi.fn().mockResolvedValue({
  id: 'comp-1',
  name: 'Summer Cup',
  status: 'ACTIVE',
});

const mockListCompetitionInvitations = vi.fn().mockResolvedValue({
  invitations: [],
  totalCount: 0,
});

const mockListFriends = vi
  .fn()
  .mockResolvedValue({ friendships: [], totalCount: 0 });
const mockListEnrollments = vi.fn().mockResolvedValue([]);
const mockSendInvitationByEmail = vi.fn();
const mockSendInvitation = vi.fn();
const mockSearchUsers = vi.fn().mockResolvedValue([]);

vi.mock('../../composition', () => ({
  getCompetitionDetailUseCase: {
    execute: (...args) => mockGetCompetitionDetail(...args),
  },
  listCompetitionInvitationsUseCase: {
    execute: (...args) => mockListCompetitionInvitations(...args),
  },
  sendInvitationByEmailUseCase: {
    execute: (...args) => mockSendInvitationByEmail(...args),
  },
  sendInvitationUseCase: { execute: (...args) => mockSendInvitation(...args) },
  searchUsersUseCase: { execute: (...args) => mockSearchUsers(...args) },
  listFriendsUseCase: { execute: (...args) => mockListFriends(...args) },
  listEnrollmentsUseCase: {
    execute: (...args) => mockListEnrollments(...args),
  },
}));

vi.mock('../../utils/toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

/** La pantalla a la que se echa, con el «atrás» del navegador a mano. */
const Destino = () => {
  const navigate = useNavigate();
  return (
    <div>
      <p>LA COMPETICION</p>
      <button onClick={() => navigate(-1)}>ATRAS</button>
    </div>
  );
};

const renderPage = () => {
  return render(
    <MemoryRouter initialEntries={['/creator/competitions/comp-1/invitations']}>
      <Routes>
        <Route
          path="/creator/competitions/:id/invitations"
          element={<InvitationsPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
};

// Las vivas (pendientes y en lista de espera) salen de una lectura entera, por
// páginas y sin estado, aparte del listado de la pantalla (15 nov 2026)
const esDeLasVivas = (filtros) => filtros?.page !== undefined;

describe('InvitationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render header and page title', async () => {
    renderPage();

    expect(screen.getByTestId('header-auth')).toBeInTheDocument();
    // Wait for async load
    expect(await screen.findByText('creator.title')).toBeInTheDocument();
  });

  it('should show empty state when no invitations', async () => {
    renderPage();
    expect(await screen.findByText('noInvitations')).toBeInTheDocument();
  });

  it('should render invitations when present', async () => {
    mockListCompetitionInvitations.mockResolvedValue({
      invitations: [
        {
          id: 'inv-1',
          competitionName: 'Summer Cup',
          inviteeEmail: 'player@test.com',
          inviteeName: 'Player One',
          status: 'PENDING',
          isPending: true,
          isAccepted: false,
          isDeclined: false,
          isExpired: false,
          personalMessage: null,
          expiresAt: new Date(Date.now() + 86400000).toISOString(),
          respondedAt: null,
        },
      ],
      totalCount: 1,
    });

    renderPage();
    expect(await screen.findByTestId('invitation-card')).toBeInTheDocument();
  });

  it('should have status filter dropdown', async () => {
    renderPage();
    expect(await screen.findByTestId('status-filter')).toBeInTheDocument();
  });

  it('should have send invitation button', async () => {
    renderPage();
    expect(await screen.findByText('creator.sendNew')).toBeInTheDocument();
  });

  // A4 y A5 (#710): cerrada la inscripción, las pendientes se quedan sin plaza y
  // el servidor ya no deja invitar
  it('A4: se puede filtrar por las que se quedaron sin plaza', async () => {
    renderPage();
    const filtro = await screen.findByTestId('status-filter');
    expect(
      within(filtro).getByRole('option', { name: 'status.NO_ROOM' }),
    ).toBeInTheDocument();
  });

  // F2 (15 nov 2026): las que esperan a que se reabra, también
  it('A4b: se puede filtrar por las que están en lista de espera', async () => {
    renderPage();
    const filtro = await screen.findByTestId('status-filter');
    expect(
      within(filtro).getByRole('option', { name: 'status.ON_HOLD' }),
    ).toBeInTheDocument();
  });

  // El front sale antes que el back (15 nov 2026): el servidor de hoy contesta
  // 400 a `status=ON_HOLD`. El filtro lee sin estado y elige aquí; nunca echa
  it('A4c: con el servidor de antes, filtrar por «En lista de espera» enseña las suyas y no echa', async () => {
    const una = (id, status, nombre) => ({
      id,
      competitionName: 'Summer Cup',
      inviteeEmail: `${id}@test.com`,
      inviteeName: nombre,
      status,
      isPending: status === 'PENDING',
      isOnHold: status === 'ON_HOLD',
      isAccepted: false,
      isDeclined: false,
      isExpired: false,
      personalMessage: null,
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
      respondedAt: null,
    });
    mockListCompetitionInvitations.mockImplementation((_id, filtros = {}) =>
      filtros.status === 'ON_HOLD'
        ? Promise.reject(
            Object.assign(new Error('Bad Request'), { status: 400 }),
          )
        : Promise.resolve({
            invitations: [
              una('i-1', 'ON_HOLD', 'Espera Ana'),
              una('i-2', 'PENDING', 'Pendiente Luis'),
            ],
            totalCount: 2,
          }),
    );
    renderPage();
    const filtro = await screen.findByTestId('status-filter');

    fireEvent.change(filtro, { target: { value: 'ON_HOLD' } });

    expect(await screen.findByText(/Espera Ana/)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText(/Pendiente Luis/)).not.toBeInTheDocument(),
    );
    expect(customToast.error).not.toHaveBeenCalled();
    expect(screen.getByTestId('status-filter')).toBeInTheDocument();
  });

  it('A6: si se cierra con el modal abierto, el modal se cierra (CodeRabbit)', async () => {
    mockGetCompetitionDetail
      .mockResolvedValueOnce({
        id: 'comp-1',
        name: 'Summer Cup',
        status: 'ACTIVE',
      })
      .mockResolvedValueOnce({
        id: 'comp-1',
        name: 'Summer Cup',
        status: 'CLOSED',
      });
    renderPage();
    fireEvent.click(await screen.findByText('creator.sendNew'));
    expect(await screen.findByText('send.title')).toBeInTheDocument();

    // Cualquier recarga trae el estado nuevo: aquí, cambiar el filtro
    fireEvent.change(screen.getByTestId('status-filter'), {
      target: { value: 'PENDING' },
    });

    // Con la página de vuelta: durante la carga el modal también desaparece
    expect(await screen.findByTestId('invitar-cerrada')).toBeInTheDocument();
    expect(screen.queryByText('send.title')).not.toBeInTheDocument();
  });

  it.each(['CLOSED', 'IN_PROGRESS', 'COMPLETED'])(
    'A5: con la inscripción cerrada (%s) no se ofrece invitar y se dice por qué',
    async (estado) => {
      mockGetCompetitionDetail.mockResolvedValueOnce({
        id: 'comp-1',
        name: 'Summer Cup',
        status: estado,
      });
      renderPage();

      expect(await screen.findByTestId('invitar-cerrada')).toHaveTextContent(
        'creator.enrollmentClosed',
      );
      expect(screen.queryByText('creator.sendNew')).not.toBeInTheDocument();
      // La lista sigue: quién se quedó sin plaza es lo que el organizador quiere ver
      expect(screen.getByTestId('status-filter')).toBeInTheDocument();
    },
  );

  // B-17 de la auditoría de la fase 6: sin el correo verificado no se invita
  describe('sin el correo verificado (B-17)', () => {
    const usuarioDeSiempre = sesionDePrueba.user;
    beforeEach(() => {
      mockListFriends.mockReset().mockResolvedValue({
        friendships: [{ otherUserId: 'u-1', otherUserName: 'Luna Noche' }],
        totalCount: 1,
      });
      mockListEnrollments.mockReset().mockResolvedValue([]);
      mockListCompetitionInvitations
        .mockReset()
        .mockResolvedValue({ invitations: [], totalCount: 0 });
      mockSendInvitation.mockReset().mockResolvedValue({});
    });
    afterEach(() => {
      sesionDePrueba.user = usuarioDeSiempre;
    });

    it('V6: sin verificar, el aviso y la invitación no sale', async () => {
      sesionDePrueba.user = { ...usuarioDeSiempre, email_verified: false };
      renderPage();

      expect(await screen.findByTestId('aviso-verificar')).toBeInTheDocument();
      fireEvent.click(await screen.findByText('creator.sendNew'));
      fireEvent.click(await screen.findByTestId('invite-friend-u-1'));

      await waitFor(() =>
        expect(screen.getByTestId('aviso-verificar')).toBeInTheDocument(),
      );
      expect(mockSendInvitation).not.toHaveBeenCalled();
    });

    it('V7: si la API dice EMAIL_NOT_VERIFIED, el aviso y no un error', async () => {
      mockSendInvitation.mockRejectedValue(
        Object.assign(new Error('no'), {
          status: 403,
          errorCode: 'EMAIL_NOT_VERIFIED',
        }),
      );
      renderPage();
      expect(screen.queryByTestId('aviso-verificar')).not.toBeInTheDocument();
      fireEvent.click(await screen.findByText('creator.sendNew'));
      fireEvent.click(await screen.findByTestId('invite-friend-u-1'));

      expect(await screen.findByTestId('aviso-verificar')).toBeInTheDocument();
      expect(customToast.error).not.toHaveBeenCalled();
    });
  });

  // #710: invitar cerraba el modal tras cada invitación, e invitar a un grupo
  // era abrirlo una y otra vez
  describe('invitar a varios seguidos', () => {
    beforeEach(() => {
      mockListFriends.mockReset().mockResolvedValue({
        friendships: [
          { otherUserId: 'u-1', otherUserName: 'Luna Noche' },
          { otherUserId: 'u-2', otherUserName: 'Óscar Noche' },
        ],
        totalCount: 2,
      });
      mockListEnrollments.mockReset().mockResolvedValue([]);
      mockListCompetitionInvitations
        .mockReset()
        .mockResolvedValue({ invitations: [], totalCount: 0 });
      mockSendInvitation.mockReset().mockResolvedValue({});
    });

    it('V1: tras invitar a uno el modal sigue abierto, y ese sale como invitado', async () => {
      renderPage();
      fireEvent.click(await screen.findByText('creator.sendNew'));
      fireEvent.click(await screen.findByTestId('invite-friend-u-1'));

      await waitFor(() => expect(mockSendInvitation).toHaveBeenCalled());
      await waitFor(() =>
        expect(screen.getByTestId('invite-friend-u-1')).toBeDisabled(),
      );
      expect(screen.getByTestId('invite-friend-u-1')).toHaveTextContent(
        'send.alreadyInvited',
      );
      // Y el siguiente, sin volver a abrirlo
      expect(screen.getByTestId('invite-friend-u-2')).not.toBeDisabled();
      expect(screen.getByText('send.title')).toBeInTheDocument();
    });

    it('V2: si falla, el invitado no se marca como invitado', async () => {
      mockSendInvitation.mockRejectedValue(
        Object.assign(new Error('Boom'), { status: 400 }),
      );
      renderPage();
      fireEvent.click(await screen.findByText('creator.sendNew'));
      fireEvent.click(await screen.findByTestId('invite-friend-u-1'));

      await waitFor(() => expect(mockSendInvitation).toHaveBeenCalled());
      await waitFor(() =>
        expect(screen.getByTestId('invite-friend-u-1')).not.toBeDisabled(),
      );
      expect(screen.getByTestId('invite-friend-u-1')).not.toHaveTextContent(
        'send.alreadyInvited',
      );
    });

    it('V4: buscando a alguien, tras invitarle se puede buscar al siguiente', async () => {
      mockSearchUsers.mockResolvedValue([
        { id: 'u-9', firstName: 'Nacho', lastName: 'Noche' },
      ]);
      renderPage();
      fireEvent.click(await screen.findByText('creator.sendNew'));
      fireEvent.click(await screen.findByTestId('tab-search-user'));
      fireEvent.change(screen.getByTestId('user-search-input'), {
        target: { value: 'Nac' },
      });
      fireEvent.click(await screen.findByTestId('search-result-u-9'));
      expect(screen.getByTestId('selected-user-chip')).toBeInTheDocument();

      fireEvent.click(screen.getByTestId('send-invitation-button'));

      await waitFor(() =>
        expect(mockSendInvitation).toHaveBeenCalledWith('comp-1', 'u-9', null),
      );
      await waitFor(() =>
        expect(
          screen.queryByTestId('selected-user-chip'),
        ).not.toBeInTheDocument(),
      );
      expect(screen.getByTestId('user-search-input')).toBeInTheDocument();
    });

    it('V5: si el email falla, lo escrito se queda para corregirlo', async () => {
      mockSendInvitationByEmail
        .mockReset()
        .mockRejectedValue(Object.assign(new Error('Boom'), { status: 400 }));
      renderPage();
      fireEvent.click(await screen.findByText('creator.sendNew'));
      fireEvent.click(await screen.findByTestId('tab-by-email'));
      const campo = screen.getByTestId('invitation-email-input');
      fireEvent.change(campo, { target: { value: 'luna@test.com' } });
      fireEvent.submit(campo.closest('form'));

      await waitFor(() => expect(mockSendInvitationByEmail).toHaveBeenCalled());
      await new Promise((r) => setTimeout(r, 50));
      expect(screen.getByTestId('invitation-email-input')).toHaveValue(
        'luna@test.com',
      );
    });

    it('V6: una invitación repetida (409) lo dice con su texto (revisión local)', async () => {
      mockSendInvitation.mockRejectedValue(
        Object.assign(new Error('An invitation is already pending for x.'), {
          status: 409,
        }),
      );
      renderPage();
      fireEvent.click(await screen.findByText('creator.sendNew'));
      fireEvent.click(await screen.findByTestId('invite-friend-u-1'));

      // Dentro de la ventana, que sigue abierta: un aviso abajo tapaba el botón
      // de enviar a 360 px (batería del Kind antes de la v2.97.0)
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'errors.duplicateInvitation',
      );
      expect(customToast.error).not.toHaveBeenCalled();
    });

    it('V7: si falla el refresco silencioso, no se echa a nadie de la pantalla', async () => {
      // El listado de la pantalla: el primero bien, el refresco falla. Las
      // vivas (pendientes y en espera) se piden aparte y aquí no cuentan
      const listado = vi
        .fn()
        .mockResolvedValueOnce({ invitations: [], totalCount: 0 })
        .mockRejectedValue(new Error('Boom'));
      mockListCompetitionInvitations
        .mockReset()
        .mockImplementation((_id, filtros = {}) =>
          esDeLasVivas(filtros)
            ? Promise.resolve({ invitations: [], totalCount: 0 })
            : listado(),
        );
      renderPage();
      fireEvent.click(await screen.findByText('creator.sendNew'));
      fireEvent.click(await screen.findByTestId('invite-friend-u-1'));

      await waitFor(() => expect(mockSendInvitation).toHaveBeenCalled());
      // Que el refresco silencioso llegó a hacerse, y falló
      await waitFor(() => expect(listado).toHaveBeenCalledTimes(2));
      await act(async () => {});
      expect(screen.getByText('send.title')).toBeInTheDocument();
      expect(screen.queryByText('LA COMPETICION')).not.toBeInTheDocument();
    });

    it('V8: un refresco viejo que vuelve tarde no pisa el de después (CodeRabbit)', async () => {
      let devuelveElViejo;
      const INVITACION = {
        id: 'inv-9',
        competitionName: 'Summer Cup',
        inviteeEmail: 'oscar@test.com',
        inviteeName: 'Óscar Noche',
        status: 'PENDING',
        isPending: true,
        isAccepted: false,
        isDeclined: false,
        isExpired: false,
        personalMessage: null,
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
        respondedAt: null,
      };
      // El listado de la pantalla: el primero, el refresco viejo (que tarda) y
      // el de después. Las vivas se piden aparte y aquí no cuentan
      const listado = vi
        .fn()
        .mockResolvedValueOnce({ invitations: [], totalCount: 0 })
        .mockImplementationOnce(
          () =>
            new Promise((listo) => {
              devuelveElViejo = listo;
            }),
        )
        .mockResolvedValue({ invitations: [INVITACION], totalCount: 1 });
      mockListCompetitionInvitations
        .mockReset()
        .mockImplementation((_id, filtros = {}) =>
          esDeLasVivas(filtros)
            ? Promise.resolve({ invitations: [], totalCount: 0 })
            : listado(),
        );
      renderPage();
      fireEvent.click(await screen.findByText('creator.sendNew'));
      fireEvent.click(await screen.findByTestId('invite-friend-u-1'));
      await waitFor(() => expect(listado).toHaveBeenCalledTimes(2));
      fireEvent.click(screen.getByTestId('invite-friend-u-2'));
      await waitFor(() => expect(listado).toHaveBeenCalledTimes(3));
      await waitFor(() =>
        expect(screen.getAllByTestId('invitation-card')).toHaveLength(1),
      );

      await act(async () => {
        devuelveElViejo({ invitations: [], totalCount: 0 });
      });

      expect(screen.getAllByTestId('invitation-card')).toHaveLength(1);
    });

    it('V3: por email, tras enviar se vacía el campo para el siguiente', async () => {
      mockSendInvitationByEmail.mockReset().mockResolvedValue({});
      renderPage();
      fireEvent.click(await screen.findByText('creator.sendNew'));
      fireEvent.click(await screen.findByTestId('tab-by-email'));
      const campo = screen.getByTestId('invitation-email-input');
      fireEvent.change(campo, { target: { value: 'luna@test.com' } });
      fireEvent.submit(campo.closest('form'));

      await waitFor(() => expect(mockSendInvitationByEmail).toHaveBeenCalled());
      await waitFor(() =>
        expect(screen.getByTestId('invitation-email-input')).toHaveValue(''),
      );
      expect(screen.getByText('send.title')).toBeInTheDocument();
    });
  });

  describe('la pestaña de amigos se alimenta bien (FE #409)', () => {
    // `clearAllMocks` borra las llamadas, no las implementaciones: sin esto, el
    // `mockImplementation` de un test se cuela en el siguiente y lo hace fallar
    // por un motivo que no es el suyo
    beforeEach(() => {
      mockListFriends
        .mockReset()
        .mockResolvedValue({ friendships: [], totalCount: 0 });
      mockListEnrollments.mockReset().mockResolvedValue([]);
      mockListCompetitionInvitations
        .mockReset()
        .mockResolvedValue({ invitations: [], totalCount: 0 });
    });

    /** Abre el modal de invitar: es lo que dispara la carga de amigos. */
    const abreElModal = async () => {
      renderPage();
      fireEvent.click(await screen.findByText('creator.sendNew'));
    };

    it('1: al abrirlo se piden amigos, inscritos e invitados', async () => {
      await abreElModal();

      await waitFor(() => expect(mockListFriends).toHaveBeenCalled());
      expect(mockListEnrollments).toHaveBeenCalled();
    });

    it('2: de los inscritos solo interesan los APROBADOS', async () => {
      // Sin filtro vienen también REQUESTED, REJECTED, CANCELLED y WITHDRAWN, y
      // a quien se retiró o fue rechazado SÍ se le puede volver a invitar: el
      // backend solo bloquea por enrollment APPROVED
      await abreElModal();

      await waitFor(() => expect(mockListEnrollments).toHaveBeenCalled());

      expect(mockListEnrollments).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ status: 'APPROVED' }),
      );
    });

    it('3: las invitaciones pendientes se piden aparte del listado de pantalla', async () => {
      // El listado de arriba está filtrado por lo que elija el creador y
      // paginado de 20 en 20: con el desplegable en «Aceptadas» no habría
      // ninguna pendiente y se ofrecería invitar a quien ya está invitado
      await abreElModal();

      await waitFor(() =>
        expect(mockListCompetitionInvitations).toHaveBeenCalled(),
      );

      const llamadas = mockListCompetitionInvitations.mock.calls;
      const pidePendientes = llamadas.some(([, filtros]) =>
        esDeLasVivas(filtros),
      );
      expect(pidePendientes).toBe(true);
    });

    // En lista de espera también está invitado (15 nov 2026): no se le ofrece
    // otra, que el servidor contestaría INVITATION_ON_HOLD_EXISTS
    it('3b: un amigo con una invitación en lista de espera sale como ya invitado', async () => {
      mockListFriends.mockResolvedValue({
        friendships: [
          { otherUserId: 'u-1', otherUserName: 'Amigo' },
          { otherUserId: 'u-2', otherUserName: 'Otro' },
        ],
        totalCount: 2,
      });
      mockListCompetitionInvitations.mockImplementation((_id, filtros = {}) =>
        Promise.resolve(
          esDeLasVivas(filtros)
            ? {
                invitations: [
                  { id: 'i-1', inviteeUserId: 'u-1', status: 'ON_HOLD' },
                ],
                totalCount: 1,
              }
            : { invitations: [], totalCount: 0 },
        ),
      );

      await abreElModal();

      await waitFor(() =>
        expect(screen.getByTestId('invite-friend-u-1')).toBeDisabled(),
      );
      expect(screen.getByTestId('invite-friend-u-1')).toHaveTextContent(
        'send.alreadyInvited',
      );
      expect(screen.getByTestId('invite-friend-u-2')).not.toBeDisabled();
    });

    // El front sale antes que el back (15 nov 2026): el servidor de hoy no
    // conoce ON_HOLD y contesta 400 si se le pide. Una sola lectura, sin
    // filtro de estado, y las vivas se eligen aquí
    it('3c: con el servidor de antes (sin ON_HOLD), se sigue pudiendo invitar', async () => {
      mockListFriends.mockResolvedValue({
        friendships: [{ otherUserId: 'u-1', otherUserName: 'Amigo' }],
        totalCount: 1,
      });
      mockListCompetitionInvitations.mockImplementation((_id, filtros = {}) =>
        filtros.status === 'ON_HOLD'
          ? Promise.reject(Object.assign(new Error('x'), { status: 400 }))
          : Promise.resolve({ invitations: [], totalCount: 0 }),
      );

      await abreElModal();

      await waitFor(() =>
        expect(screen.getByTestId('invite-friend-u-1')).not.toBeDisabled(),
      );
      expect(
        screen.queryByTestId('friends-eligibility-error'),
      ).not.toBeInTheDocument();
      const conEstado = mockListCompetitionInvitations.mock.calls.filter(
        ([, filtros]) =>
          filtros?.status === 'PENDING' || filtros?.status === 'ON_HOLD',
      );
      expect(conEstado).toHaveLength(0);
    });

    it('4: los amigos se piden con límite propio, no con el de por defecto', async () => {
      // `/friends/me` pagina de 20 en 20 y la de amigos es ahora la pestaña de
      // entrada: con 25 amigos se veían 20 y los otros no existían
      await abreElModal();

      await waitFor(() => expect(mockListFriends).toHaveBeenCalled());

      expect(mockListFriends).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ limit: expect.any(Number) }),
      );
    });
    it('5: los amigos que no caben en una página también llegan', async () => {
      // `/friends/me` no da más de 100 por página: con 150 amigos, 50 no existían
      const pagina = (desde, cuantos) => ({
        friendships: Array.from({ length: cuantos }, (_, i) => ({
          otherUserId: `u-${desde + i}`,
          otherUserName: `Amigo ${desde + i}`,
        })),
        totalCount: 150,
      });
      mockListFriends
        .mockResolvedValueOnce(pagina(0, 100))
        .mockResolvedValueOnce(pagina(100, 50));

      await abreElModal();

      await waitFor(() => expect(mockListFriends).toHaveBeenCalledTimes(2));
      expect(mockListFriends).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ page: 2 }),
      );
      expect(
        await screen.findByTestId('invite-friend-u-149'),
      ).toBeInTheDocument();
    });

    it('6: las invitaciones pendientes que no caben en una página también cuentan', async () => {
      // Si la pendiente de un amigo se queda en la página 2, se le ofrece
      // invitar otra vez y el servidor contesta 409
      mockListFriends.mockResolvedValue({
        friendships: [{ otherUserId: 'u-120', otherUserName: 'Amigo tardío' }],
        totalCount: 1,
      });
      mockListCompetitionInvitations.mockImplementation((_id, filtros = {}) => {
        if (!esDeLasVivas(filtros))
          return Promise.resolve({ invitations: [], totalCount: 0 });
        const pagina = filtros.page ?? 1;
        const invitados =
          pagina === 1
            ? Array.from({ length: 100 }, (_, i) => ({
                inviteeUserId: `u-${i}`,
                status: 'PENDING',
              }))
            : [{ inviteeUserId: 'u-120', status: 'PENDING' }];
        return Promise.resolve({ invitations: invitados, totalCount: 101 });
      });

      await abreElModal();

      const fila = await screen.findByTestId('invite-friend-u-120');
      await waitFor(() => expect(fila).toBeDisabled());
    });

    it('7: si el total no cuadra con lo que llega, se para', async () => {
      // Un `totalCount` que promete más de lo que da colgaría el bucle
      mockListFriends.mockResolvedValue({ friendships: [], totalCount: 500 });

      await abreElModal();

      await waitFor(() => expect(mockListFriends).toHaveBeenCalled());
      await new Promise((r) => globalThis.setTimeout(r, 50));
      expect(mockListFriends.mock.calls.length).toBeLessThan(10);
    });

    it('8: mientras no se sepa quién está ya dentro, no se ofrece invitar a nadie', async () => {
      // Los amigos llegan antes que las inscripciones: entre medias las filas
      // salían pulsables y se podía invitar a quien ya estaba en el torneo
      mockListFriends.mockResolvedValue({
        friendships: [{ otherUserId: 'u-1', otherUserName: 'Amigo' }],
        totalCount: 1,
      });
      mockListEnrollments.mockReturnValue(new Promise(() => {}));

      await abreElModal();

      await waitFor(() => expect(mockListFriends).toHaveBeenCalled());
      expect(await screen.findByTestId('friends-loading')).toBeInTheDocument();
      expect(screen.queryByTestId('invite-friend-u-1')).not.toBeInTheDocument();
    });

    it('9: si no se puede comprobar quién está dentro, se dice, y no se ofrece', async () => {
      // Tratar el fallo como «no hay nadie inscrito» es afirmar lo que no se ha
      // podido preguntar: habilitaba a gente que el servidor rechaza
      mockListFriends.mockResolvedValue({
        friendships: [{ otherUserId: 'u-1', otherUserName: 'Amigo' }],
        totalCount: 1,
      });
      mockListEnrollments.mockRejectedValue(new Error('la red'));

      await abreElModal();

      expect(
        await screen.findByTestId('friends-eligibility-error'),
      ).toBeInTheDocument();
      expect(screen.queryByTestId('invite-friend-u-1')).not.toBeInTheDocument();
    });

    it('10: lo mismo si lo que falla es saber a quién ya se invitó', async () => {
      mockListFriends.mockResolvedValue({
        friendships: [{ otherUserId: 'u-1', otherUserName: 'Amigo' }],
        totalCount: 1,
      });
      mockListCompetitionInvitations.mockImplementation((_id, filtros = {}) =>
        esDeLasVivas(filtros)
          ? Promise.reject(new Error('la red'))
          : Promise.resolve({ invitations: [], totalCount: 0 }),
      );

      await abreElModal();

      expect(
        await screen.findByTestId('friends-eligibility-error'),
      ).toBeInTheDocument();
      expect(screen.queryByTestId('invite-friend-u-1')).not.toBeInTheDocument();
    });

    it('11: si lo que falla son los amigos, el aviso es el suyo', async () => {
      mockListFriends.mockRejectedValue(new Error('la red'));

      await abreElModal();

      expect(await screen.findByTestId('friends-error')).toBeInTheDocument();
      expect(
        screen.queryByTestId('friends-eligibility-error'),
      ).not.toBeInTheDocument();
    });
  });

  describe('a quien no puede gestionarla se la saca de la pantalla (FE #656)', () => {
    /** La pila de historial de verdad: se llega desde la lista de competiciones. */
    const renderConHistorial = () =>
      render(
        <MemoryRouter
          initialEntries={[
            '/competitions',
            '/creator/competitions/comp-1/invitations',
          ]}
          initialIndex={1}
        >
          <Routes>
            <Route path="/competitions" element={<div>DE DONDE VENGO</div>} />
            <Route
              path="/creator/competitions/:id/invitations"
              element={<InvitationsPage />}
            />
            <Route path="/competitions/:id" element={<Destino />} />
          </Routes>
        </MemoryRouter>,
      );

    beforeEach(() => {
      navegacionesAMano.length = 0;
      mockRefetchRoles.mockClear();
      // `clearAllMocks` borra las llamadas, no las implementaciones: sin esto,
      // la promesa que nunca resuelve de un test se cuela en el siguiente
      mockGetCompetitionDetail.mockReset().mockResolvedValue({
        id: 'comp-1',
        name: 'Summer Cup',
        status: 'ACTIVE',
      });
      rolesActuales.valor = {
        isAdmin: false,
        isCreator: false,
        isLoading: false,
        error: null,
      };
    });

    afterEach(() => {
      rolesActuales.valor = {
        isAdmin: false,
        isCreator: true,
        isLoading: false,
        error: null,
      };
    });

    it('acaba en la competición, no en la pantalla de invitaciones', async () => {
      renderConHistorial();

      expect(await screen.findByText('LA COMPETICION')).toBeInTheDocument();
    });

    // La regla común de quién gestiona (FE #87): también quien la creó
    it('quien creó esta competición se queda, aunque no traiga el rol', async () => {
      mockGetCompetitionDetail.mockReset().mockResolvedValue({
        id: 'comp-1',
        name: 'Summer Cup',
        status: 'ACTIVE',
        creatorId: 'user-1',
      });

      renderConHistorial();

      expect(await screen.findByText('creator.title')).toBeInTheDocument();
      expect(screen.queryByText('LA COMPETICION')).not.toBeInTheDocument();
    });

    it('ser el creador de OTRA competición no cuenta', async () => {
      // Lo cargado puede ser aún la competición anterior: su creador no vale aquí
      mockGetCompetitionDetail.mockReset().mockResolvedValue({
        id: 'comp-2',
        name: 'Otra',
        status: 'ACTIVE',
        creatorId: 'user-1',
      });

      renderConHistorial();

      expect(await screen.findByText('LA COMPETICION')).toBeInTheDocument();
    });

    it('y atrás lleva a donde se estaba, no otra vez a la puerta cerrada', async () => {
      // Sin `replace` la pantalla prohibida se queda en la pila: atrás vuelve a
      // ella, ella vuelve a echar, y de ahí no se sale
      renderConHistorial();
      fireEvent.click(await screen.findByText('ATRAS'));

      expect(await screen.findByText('DE DONDE VENGO')).toBeInTheDocument();
    });

    it('sin navegar a mano en pleno render', async () => {
      renderConHistorial();
      await screen.findByText('LA COMPETICION');

      // Echar a alguien es devolver un elemento, no llamar al router mientras se
      // está pintando: eso actualiza otro componente a media función
      expect(navegacionesAMano).toHaveLength(0);
    });

    it('si lo que falló fue preguntar los permisos, no se echa a nadie', async () => {
      // `useUserRoles` deja los tres roles a false ante CUALQUIER error, así que
      // un 500 se parece a «no tienes permiso». Echar por eso, y encima sin
      // dejar volver atrás, es afirmar lo que no se ha podido preguntar
      rolesActuales.valor = {
        isAdmin: false,
        isCreator: false,
        isLoading: false,
        error: new Error('500'),
      };

      renderConHistorial();

      expect(await screen.findByTestId('roles-error')).toBeInTheDocument();
      expect(screen.queryByText('LA COMPETICION')).not.toBeInTheDocument();
    });

    it('y se puede volver a preguntar', async () => {
      rolesActuales.valor = {
        isAdmin: false,
        isCreator: false,
        isLoading: false,
        error: new Error('500'),
      };

      renderConHistorial();
      fireEvent.click(await screen.findByTestId('roles-retry'));

      expect(mockRefetchRoles).toHaveBeenCalled();
    });

    it('cuando la pantalla no carga, se sale, y tampoco se apila', async () => {
      // El gemelo del mismo fichero: el `catch` de la carga empujaba al detalle
      // apilando, así que atrás volvía aquí, fallaba otra vez y vuelta a empezar
      rolesActuales.valor = {
        isAdmin: false,
        isCreator: true,
        isLoading: false,
        error: null,
      };
      mockGetCompetitionDetail.mockRejectedValueOnce(new Error('no se pudo'));

      renderConHistorial();

      expect(await screen.findByText('LA COMPETICION')).toBeInTheDocument();
      expect(navegacionesAMano).toHaveLength(0);

      fireEvent.click(screen.getByText('ATRAS'));
      expect(await screen.findByText('DE DONDE VENGO')).toBeInTheDocument();
    });

    it('si fallan las dos cosas a la vez, manda el fallo de permisos', async () => {
      // La carga y los permisos van por su cuenta: el `catch` de la carga echaba
      // sin esperar a los permisos, así que el aviso con su «Reintentar» no
      // llegaba a verse nunca. Con la API caída fallan las dos
      rolesActuales.valor = {
        isAdmin: false,
        isCreator: false,
        isLoading: false,
        error: new Error('500'),
      };
      mockGetCompetitionDetail.mockRejectedValueOnce(new Error('no se pudo'));

      renderConHistorial();

      expect(await screen.findByTestId('roles-error')).toBeInTheDocument();
      expect(screen.queryByText('LA COMPETICION')).not.toBeInTheDocument();
    });

    it('si los permisos ya fallaron, no se espera a una carga que no vuelve', async () => {
      // Con la API colgada, `isLoading` se queda en true para siempre. Enseñar
      // el cargador delante del aviso dejaba la pantalla girando sin salida,
      // cuando ya se sabía que no se iba a poder enseñar nada
      rolesActuales.valor = {
        isAdmin: false,
        isCreator: false,
        isLoading: false,
        error: new Error('500'),
      };
      mockGetCompetitionDetail.mockReturnValue(new Promise(() => {}));

      renderConHistorial();

      expect(await screen.findByTestId('roles-error')).toBeInTheDocument();
    });

    it('y mientras los permisos no contesten, no se echa a nadie', async () => {
      // Salir a mitad de la pregunta es decidir sin la respuesta
      rolesActuales.valor = {
        isAdmin: false,
        isCreator: false,
        isLoading: true,
        error: null,
      };
      mockGetCompetitionDetail.mockRejectedValueOnce(new Error('no se pudo'));

      renderConHistorial();

      await waitFor(() => expect(mockGetCompetitionDetail).toHaveBeenCalled());
      expect(screen.queryByText('LA COMPETICION')).not.toBeInTheDocument();
      expect(navegacionesAMano).toHaveLength(0);
    });

    it('a quien sí puede no se le mueve de sitio', async () => {
      rolesActuales.valor = {
        isAdmin: false,
        isCreator: true,
        isLoading: false,
      };

      renderConHistorial();

      expect(await screen.findByText('creator.title')).toBeInTheDocument();
    });
  });
});

/**
 * La carga de la pantalla vive en su efecto: lo de siempre, y lo que llega
 * tarde ya no toca nada.
 *
 *   #      caso                                           | qué pasa
 *   -------|----------------------------------------------|------------------------------
 *   T1-9   cambiar de idioma con la pantalla cargada     | ni la competición ni la lista se piden otra vez
 *   T1-10  cambiar el filtro de estado                   | se piden con él, con la espera de pantalla
 *   T1-13  se vuelve a pedir antes de que llegue la vieja | la vieja no pisa ni quita la espera
 *   T1-14  se sale con la carga pidiéndose               | su fallo no avisa de nada
 */
describe('InvitationsPage · la carga de la pantalla', () => {
  const USUARIO_DE_SIEMPRE = sesionDePrueba.user;
  const invitacion = (id, nombre) => ({
    id,
    competitionName: 'Summer Cup',
    inviteeEmail: `${id}@test.com`,
    inviteeName: nombre,
    status: 'PENDING',
    isPending: true,
    isAccepted: false,
    isDeclined: false,
    isExpired: false,
    personalMessage: null,
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
    respondedAt: null,
  });
  // Una respuesta que llega cuando la prueba quiere
  const aMano = () => {
    let resolver;
    let rechazar;
    const promesa = new Promise((res, rej) => {
      resolver = res;
      rechazar = rej;
    });
    return { promesa, resolver, rechazar };
  };
  const arbol = () => (
    <MemoryRouter initialEntries={['/creator/competitions/comp-1/invitations']}>
      <Routes>
        <Route
          path="/creator/competitions/:id/invitations"
          element={<InvitationsPage />}
        />
      </Routes>
    </MemoryRouter>
  );
  const cargada = async () => {
    const vista = render(arbol());
    await screen.findByTestId('status-filter');
    return vista;
  };
  const filtrarPor = (estado) =>
    fireEvent.change(screen.getByTestId('status-filter'), {
      target: { value: estado },
    });

  beforeEach(() => {
    vi.clearAllMocks();
    rolesActuales.valor = {
      isAdmin: false,
      isCreator: true,
      isLoading: false,
      error: null,
    };
    mockGetCompetitionDetail.mockReset().mockResolvedValue({
      id: 'comp-1',
      name: 'Summer Cup',
      status: 'ACTIVE',
    });
    mockListCompetitionInvitations
      .mockReset()
      .mockResolvedValue({ invitations: [], totalCount: 0 });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    sesionDePrueba.user = USUARIO_DE_SIEMPRE;
  });

  it('T1-9: cambiar de idioma no vuelve a pedir ni la competición ni la lista', async () => {
    // Given la pantalla cargada
    const { rerender } = await cargada();
    expect(mockGetCompetitionDetail).toHaveBeenCalledTimes(1);
    expect(mockListCompetitionInvitations).toHaveBeenCalledTimes(1);

    // When cambia el idioma (i18next da un `t` nuevo, como este mock en cada pintado)
    rerender(arbol());
    await act(async () => {});

    // Then nada se pide otra vez
    expect(mockGetCompetitionDetail).toHaveBeenCalledTimes(1);
    expect(mockListCompetitionInvitations).toHaveBeenCalledTimes(1);
  });

  it('T1-10: cambiar el filtro pide con ese estado, con la espera de pantalla', async () => {
    // Given la pantalla cargada
    await cargada();
    const llega = aMano();
    mockListCompetitionInvitations.mockReturnValueOnce(llega.promesa);

    // When se filtra
    filtrarPor('DECLINED');

    // Then se pide con él y se espera
    await waitFor(() =>
      expect(mockListCompetitionInvitations).toHaveBeenLastCalledWith(
        'comp-1',
        { status: 'DECLINED' },
      ),
    );
    expect(screen.getByText('loading')).toBeInTheDocument();
    expect(screen.queryByTestId('status-filter')).toBeNull();
    await act(async () =>
      llega.resolver({
        invitations: [invitacion('inv-d', 'Diego Declina')],
        totalCount: 1,
      }),
    );
    expect(await screen.findByText('Diego Declina')).toBeInTheDocument();
    expect(screen.queryByText('loading')).toBeNull();
  });

  // Con la espera de pantalla el filtro no se ve: lo que vuelve a pedir es otro
  // objeto de usuario de la sesión, que es dependencia de la carga
  const filtrarYPedirOtraVez = async (rerender, vieja, nueva) => {
    mockListCompetitionInvitations
      .mockReturnValueOnce(vieja.promesa)
      .mockReturnValueOnce(nueva.promesa);
    filtrarPor('PENDING');
    await waitFor(() =>
      expect(mockListCompetitionInvitations).toHaveBeenCalledTimes(2),
    );
    sesionDePrueba.user = { ...USUARIO_DE_SIEMPRE };
    rerender(arbol());
    await waitFor(() =>
      expect(mockListCompetitionInvitations).toHaveBeenCalledTimes(3),
    );
  };

  it('T1-13: si la vieja llega antes, la espera sigue hasta la nueva', async () => {
    // Given una carga con filtro en vuelo
    const { rerender } = await cargada();
    const vieja = aMano();
    const nueva = aMano();
    // When se vuelve a pedir antes de que llegue, y llega la vieja
    await filtrarYPedirOtraVez(rerender, vieja, nueva);
    await act(async () =>
      vieja.resolver({
        invitations: [invitacion('inv-v', 'Vieja Lista')],
        totalCount: 1,
      }),
    );

    // Then la espera sigue, y lo que se pinta es la nueva
    expect(screen.getByText('loading')).toBeInTheDocument();
    await act(async () =>
      nueva.resolver({
        invitations: [invitacion('inv-n', 'Nueva Lista')],
        totalCount: 1,
      }),
    );
    expect(await screen.findByText('Nueva Lista')).toBeInTheDocument();
    expect(screen.queryByText('Vieja Lista')).toBeNull();
  });

  it('T1-13: si la vieja llega después, no pisa la nueva', async () => {
    const { rerender } = await cargada();
    const vieja = aMano();
    const nueva = aMano();
    await filtrarYPedirOtraVez(rerender, vieja, nueva);

    await act(async () =>
      nueva.resolver({
        invitations: [invitacion('inv-n', 'Nueva Lista')],
        totalCount: 1,
      }),
    );
    await screen.findByText('Nueva Lista');
    await act(async () =>
      vieja.resolver({
        invitations: [invitacion('inv-v', 'Vieja Lista')],
        totalCount: 1,
      }),
    );

    expect(screen.getByText('Nueva Lista')).toBeInTheDocument();
    expect(screen.queryByText('Vieja Lista')).toBeNull();
  });

  it('T1-13: un fallo de la vieja no avisa ni echa de la pantalla', async () => {
    const { rerender } = await cargada();
    const vieja = aMano();
    const nueva = aMano();
    await filtrarYPedirOtraVez(rerender, vieja, nueva);

    await act(async () => vieja.rechazar(new Error('vieja')));
    await act(async () =>
      nueva.resolver({
        invitations: [invitacion('inv-n', 'Nueva Lista')],
        totalCount: 1,
      }),
    );

    expect(await screen.findByText('Nueva Lista')).toBeInTheDocument();
    expect(customToast.error).not.toHaveBeenCalled();
  });

  it('T1-14: si se sale con la carga pidiéndose, su fallo no avisa de nada', async () => {
    // Given la carga en vuelo
    const tarde = aMano();
    mockListCompetitionInvitations.mockReturnValueOnce(tarde.promesa);
    const { unmount } = render(arbol());
    await waitFor(() =>
      expect(mockListCompetitionInvitations).toHaveBeenCalledTimes(1),
    );

    // When se sale y luego falla
    unmount();
    await act(async () => tarde.rechazar(new Error('tarde')));

    // Then no toca nada
    expect(customToast.error).not.toHaveBeenCalled();
  });
});
