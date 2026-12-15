import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  render,
  screen,
  waitFor,
  fireEvent,
  act,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router';

/**
 * Volver a invitar (release social 2, tabla aprobada el 27 oct 2026: R1-R3).
 *
 *   #   caso                                              | qué pasa
 *   ----|-------------------------------------------------|-----------------------------------
 *   R1  rechazada, caducada, retirada o sin plaza         | «Volver a invitar»: manda otra
 *   R1  a un usuario → por su id; solo correo → por correo |
 *   R2  ya inscrito, u otra pendiente a ese correo         | sin botón
 *   R2  sin saber quién está dentro (falló la consulta)    | sin botón
 *   R3  llena, o ya no admite invitaciones                 | sin botón
 *   -   pendiente o aceptada                               | sin botón
 *
 * (Lo de abajo es el montaje del test de retirar.)
 *
 *   #   caso                                          | qué pasa
 *   ----|---------------------------------------------|----------------------------------------
 *   R1  pendiente → «Retirar» → confirmar             | se retira, se dice, y la lista se recarga
 *   R2  «Mantener»                                     | no se retira
 *   R3  ya no estaba pendiente (409)                  | se dice, y se recarga
 *   R4  ya aceptada                                   | sin botón
 *   F1  lleno (inscritos ≥ cupo)                      | sin «Enviar invitación», con el motivo
 *   F2  con plazas                                    | el botón sigue
 *   F3  enviar y el servidor dice COMPETITION_FULL    | «completa», no «ya invitado»
 *   F4  el filtro                                     | incluye las retiradas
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
vi.mock('../../components/invitation/SendInvitationModal', async () => {
  const { useState } = await import('react');
  // Como la de verdad: dice dentro lo que la pantalla devuelve ({texto})
  const Ventana = ({ isOpen, onSendByUserId, onSend, onClose }) => {
    const [dicho, setDicho] = useState('');
    if (!isOpen) return null;
    const envia = async (envio) => {
      const resultado = await envio();
      setDicho(
        resultado && typeof resultado === 'object' ? resultado.texto : '',
      );
    };
    return (
      <>
        {dicho && <p role="alert">{dicho}</p>}
        <button onClick={onClose}>cerrar la ventana</button>
        <button onClick={() => envia(() => onSendByUserId('u-9', null))}>
          enviar a u-9
        </button>
        <button onClick={() => envia(() => onSend('nuevo@test.com', null))}>
          enviar por correo
        </button>
      </>
    );
  };
  return { default: Ventana };
});

const mockDetalle = vi.fn();
const mockLista = vi.fn();
const mockRetirar = vi.fn();
const mockEnviar = vi.fn();
const mockEnviarPorCorreo = vi.fn();
const mockInscritos = vi.fn();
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
  listEnrollmentsUseCase: { execute: (...a) => mockInscritos(...a) },
}));
vi.mock('../../utils/toast', () => ({
  default: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));
// El enlace personal de cada invitación personal (ADR-067; R11)
const mockEnlace = vi.fn();
vi.mock('../../composition/enlacesDeInvitacion', () => ({
  getMyInviteLinkUseCase: { execute: (...a) => mockEnlace(...a) },
  rotateInviteLinkUseCase: { execute: vi.fn() },
  setInviteLinkApprovalUseCase: { execute: vi.fn() },
}));

const InvitationsPage = (await import('./InvitationsPage')).default;
const customToast = (await import('../../utils/toast')).default;

const invitacion = (status, extra = {}) => ({
  id: 'inv-1',
  competitionName: 'Summer Cup',
  inviteeEmail: 'player@test.com',
  inviteeName: 'Player One',
  status,
  isPending: status === 'PENDING',
  isAccepted: status === 'ACCEPTED',
  isDeclined: false,
  isExpired: false,
  personalMessage: null,
  expiresAt: new Date(Date.now() + 86400000).toISOString(),
  respondedAt: null,
  ...extra,
});

const competicion = (extra = {}) => ({
  id: 'comp-1',
  creatorId: 'user-1',
  name: 'Summer Cup',
  status: 'ACTIVE',
  maxPlayers: 12,
  enrolledCount: 4,
  ...extra,
});

const AOtra = () => {
  const navegar = useNavigate();
  return (
    <button
      type="button"
      data-testid="a-la-otra"
      onClick={() => navegar('/creator/competitions/comp-2/invitations')}
    />
  );
};

const pinta = () =>
  render(
    <MemoryRouter initialEntries={['/creator/competitions/comp-1/invitations']}>
      <AOtra />
      <Routes>
        <Route
          path="/creator/competitions/:id/invitations"
          element={<InvitationsPage />}
        />
      </Routes>
    </MemoryRouter>,
  );

const volverAInvitar = () => screen.queryByTestId('reinvite-button');

// La lectura entera, por páginas, de la que salen las vivas (pendientes y en
// lista de espera): la que no es la de la pantalla (15 nov 2026)
const esLaDeLasVivas = (filtros) => filtros?.page !== undefined;

// La lista de la pantalla, y aparte las pendientes (para saber a quién no ofrecer)
const conLista = (lista, pendientes = []) =>
  mockLista.mockImplementation((_, filtros = {}) =>
    Promise.resolve(
      esLaDeLasVivas(filtros)
        ? { invitations: pendientes, totalCount: pendientes.length }
        : { invitations: lista, totalCount: lista.length },
    ),
  );

// El botón sale cuando se sabe quién está dentro: mirar antes no prueba nada
const trasSaberLaSituacion = async () => {
  await waitFor(() => expect(mockInscritos).toHaveBeenCalled());
  await act(async () => {});
};

describe('InvitationsPage · volver a invitar (release social 2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDetalle.mockResolvedValue(competicion());
    mockInscritos.mockResolvedValue([]);
    mockEnviar.mockResolvedValue({});
    mockEnviarPorCorreo.mockResolvedValue({});
  });

  it.each(['DECLINED', 'EXPIRED', 'CANCELLED', 'NO_ROOM'])(
    'R1: %s → a un usuario, se le vuelve a invitar por su id',
    async (status) => {
      conLista([invitacion(status, { inviteeUserId: 'u-2' })]);
      pinta();

      fireEvent.click(await screen.findByTestId('reinvite-button'));

      await waitFor(() =>
        expect(mockEnviar).toHaveBeenCalledWith('comp-1', 'u-2', null),
      );
      expect(mockEnviarPorCorreo).not.toHaveBeenCalled();
      await waitFor(() =>
        expect(customToast.success).toHaveBeenCalledWith('success.sent'),
      );
    },
  );

  // Una personal (ADR-067; R11) no tiene correo: sin «Volver a invitar» por
  // correo. Atada a quien entró, sí por su cuenta
  it('R11: personal sin cuenta: ni se ofrece volver a invitar', async () => {
    conLista([
      invitacion('CANCELLED', {
        inviteeEmail: null,
        inviteeUserId: null,
        inviteeName: 'Juan',
      }),
    ]);
    pinta();
    expect(await screen.findByText(/Juan/)).toBeInTheDocument();
    await trasSaberLaSituacion();
    expect(volverAInvitar()).toBeNull();
  });

  it('R11c: personal pendiente: «Enviar por WhatsApp» con su enlace, ya pedido', async () => {
    mockEnlace.mockResolvedValue({ id: 'l9', url: 'https://x/i/juan' });
    const abre = vi.spyOn(globalThis, 'open').mockReturnValue(null);
    try {
      conLista([
        invitacion('PENDING', {
          id: 'inv-9',
          inviteeEmail: null,
          inviteeUserId: null,
          inviteeName: 'Juan',
        }),
      ]);
      pinta();
      const enviar = await screen.findByRole('button', {
        name: /organiser\.slots\.sendAria/,
      });
      expect(mockEnlace).toHaveBeenCalledWith('COMPETITION', 'comp-1', 'inv-9');
      fireEvent.click(enviar);
      expect(abre).toHaveBeenCalledWith(
        expect.stringMatching(/^https:\/\/wa\.me\/\?text=.*juan/),
        '_blank',
        'noopener,noreferrer',
      );
    } finally {
      abre.mockRestore();
    }
  });

  it.each([
    ['por correo', { inviteeEmail: 'a@b.es', inviteeUserId: null }],
    ['por cuenta', { inviteeEmail: null, inviteeUserId: 'u-2' }],
  ])(
    'R11d: una invitación %s no tiene «Enviar por WhatsApp»',
    async (_c, extra) => {
      conLista([invitacion('PENDING', extra)]);
      pinta();
      expect(await screen.findByText(/Player One/)).toBeInTheDocument();
      await act(async () => {});
      expect(
        screen.queryByRole('button', { name: /organiser\.slots\.sendAria/ }),
      ).toBeNull();
      expect(mockEnlace).not.toHaveBeenCalled();
    },
  );

  it('R11g: quien gestiona sin haberlo creado no la manda por WhatsApp', async () => {
    mockEnlace.mockResolvedValue({ id: 'l9', url: 'https://x/i/juan' });
    mockDetalle.mockResolvedValue(competicion({ creatorId: 'otro' }));
    conLista([
      invitacion('PENDING', {
        id: 'inv-9',
        inviteeEmail: null,
        inviteeUserId: null,
        inviteeName: 'Juan',
      }),
    ]);
    pinta();
    expect(await screen.findByText(/Juan/)).toBeInTheDocument();
    await act(async () => {});
    expect(
      screen.queryByRole('button', { name: /organiser\.slots\.sendAria/ }),
    ).toBeNull();
    expect(mockEnlace).not.toHaveBeenCalled();
  });

  it('R11e: una personal ya aceptada (atada a su cuenta) tampoco', async () => {
    conLista([
      invitacion('ACCEPTED', {
        inviteeEmail: null,
        inviteeUserId: 'u-7',
        inviteeName: 'Juan',
      }),
    ]);
    pinta();
    expect(await screen.findByText(/Juan/)).toBeInTheDocument();
    await act(async () => {});
    expect(mockEnlace).not.toHaveBeenCalled();
  });

  it('R11f: personal pendiente cuyo enlace ya se usó: «Ya ha entrado», sin enviar', async () => {
    mockEnlace.mockResolvedValue({
      id: 'l9',
      url: 'https://x/i/juan',
      usedAt: '2026-12-15T10:00:00Z',
    });
    conLista([
      invitacion('PENDING', {
        id: 'inv-10',
        inviteeEmail: null,
        inviteeUserId: null,
        inviteeName: 'Juan',
      }),
    ]);
    pinta();
    expect(
      await screen.findByText(/organiser\.slots\.alreadyIn/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /organiser\.slots\.sendAria/ }),
    ).toBeNull();
  });

  it('R11b: personal ya atada a una cuenta: por su id, nunca por correo', async () => {
    conLista([
      invitacion('DECLINED', {
        inviteeEmail: null,
        inviteeUserId: 'u-7',
        inviteeName: 'Juan',
      }),
    ]);
    pinta();
    fireEvent.click(await screen.findByTestId('reinvite-button'));
    await waitFor(() =>
      expect(mockEnviar).toHaveBeenCalledWith('comp-1', 'u-7', null),
    );
    expect(mockEnviarPorCorreo).not.toHaveBeenCalled();
  });

  it('R1: invitada solo por correo, por correo', async () => {
    conLista([invitacion('DECLINED', { inviteeUserId: null })]);
    pinta();

    fireEvent.click(await screen.findByTestId('reinvite-button'));

    await waitFor(() =>
      expect(mockEnviarPorCorreo).toHaveBeenCalledWith(
        'comp-1',
        'player@test.com',
        null,
      ),
    );
  });

  it.each(['PENDING', 'ACCEPTED'])('%s: sin botón', async (status) => {
    conLista([invitacion(status, { inviteeUserId: 'u-2' })]);
    pinta();
    await screen.findByText('Player One');

    expect(volverAInvitar()).not.toBeInTheDocument();
  });

  it('en una lista con cerradas, a una aceptada o pendiente no se le ofrece', async () => {
    conLista([
      invitacion('DECLINED', { id: 'inv-1', inviteeUserId: 'u-2' }),
      invitacion('ACCEPTED', {
        id: 'inv-3',
        inviteeUserId: 'u-3',
        inviteeEmail: 'tres@test.com',
        inviteeName: 'Tres',
      }),
    ]);
    pinta();
    await screen.findByText('Tres');
    await trasSaberLaSituacion();

    expect(screen.getAllByTestId('reinvite-button')).toHaveLength(1);
  });

  it('mandada, el botón se va al momento: un segundo toque no manda otra (revisor)', async () => {
    conLista([invitacion('DECLINED', { inviteeUserId: 'u-2' })]);
    let soltar;
    mockEnviar.mockReturnValue(
      new Promise((r) => {
        soltar = r;
      }),
    );
    pinta();
    fireEvent.click(await screen.findByTestId('reinvite-button'));
    // La lista releída aún no trae la nueva pendiente
    mockLista.mockImplementation((_, filtros = {}) =>
      esLaDeLasVivas(filtros)
        ? new Promise(() => {})
        : Promise.resolve({
            invitations: [invitacion('DECLINED', { inviteeUserId: 'u-2' })],
            totalCount: 1,
          }),
    );

    await act(async () => soltar({}));

    expect(volverAInvitar()).not.toBeInTheDocument();
    expect(mockEnviar).toHaveBeenCalledTimes(1);
  });

  it('dice a quién en su etiqueta', async () => {
    conLista([invitacion('DECLINED', { inviteeUserId: 'u-2' })]);
    pinta();

    expect(await screen.findByTestId('reinvite-button')).toHaveAttribute(
      'aria-label',
      'actions.reinviteAria {"name":"Player One"}',
    );
  });

  it('R2: ya inscrito, sin botón', async () => {
    conLista([invitacion('DECLINED', { inviteeUserId: 'u-2' })]);
    mockInscritos.mockResolvedValue([{ userId: 'u-2' }]);
    pinta();
    await screen.findByText('Player One');
    await trasSaberLaSituacion();

    expect(volverAInvitar()).not.toBeInTheDocument();
  });

  it('R2: con otra pendiente a ese correo, sin botón', async () => {
    const pendiente = invitacion('PENDING', {
      id: 'inv-2',
      inviteeUserId: 'u-2',
    });
    conLista([invitacion('DECLINED', { inviteeUserId: 'u-2' })], [pendiente]);
    pinta();
    await screen.findByText('Player One');
    await trasSaberLaSituacion();

    expect(volverAInvitar()).not.toBeInTheDocument();
  });

  it('R2: con otra pendiente a ese usuario (sin correo), sin botón (/code-review)', async () => {
    const pendiente = invitacion('PENDING', {
      id: 'inv-2',
      inviteeUserId: 'u-2',
      inviteeEmail: null,
    });
    conLista(
      [invitacion('DECLINED', { inviteeUserId: 'u-2', inviteeEmail: null })],
      [pendiente],
    );
    pinta();
    await screen.findByText('Player One');
    await trasSaberLaSituacion();

    expect(volverAInvitar()).not.toBeInTheDocument();
  });

  it('mandada a un usuario sin correo a la vista, el botón también se va (/code-review)', async () => {
    conLista([
      invitacion('DECLINED', { inviteeUserId: 'u-2', inviteeEmail: null }),
    ]);
    pinta();
    fireEvent.click(await screen.findByTestId('reinvite-button'));
    mockLista.mockImplementation((_, filtros = {}) =>
      esLaDeLasVivas(filtros)
        ? new Promise(() => {})
        : Promise.resolve({
            invitations: [
              invitacion('DECLINED', {
                inviteeUserId: 'u-2',
                inviteeEmail: null,
              }),
            ],
            totalCount: 1,
          }),
    );

    await waitFor(() => expect(mockEnviar).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(volverAInvitar()).not.toBeInTheDocument());
  });

  it('una lectura de las pendientes de antes del envío no lo vuelve a ofrecer (/code-review)', async () => {
    let soltarLasViejas;
    mockLista.mockImplementation((_, filtros = {}) =>
      esLaDeLasVivas(filtros)
        ? new Promise((r) => {
            soltarLasViejas = r;
          })
        : Promise.resolve({
            invitations: [invitacion('DECLINED', { inviteeUserId: 'u-2' })],
            totalCount: 1,
          }),
    );
    mockInscritos.mockResolvedValue([]);
    pinta();
    await screen.findByText('Player One');
    await waitFor(() => expect(soltarLasViejas).toBeDefined());
    const primera = soltarLasViejas;
    // Se sabe la situación con una primera lectura, y sale el botón
    await act(async () => primera({ invitations: [], totalCount: 0 }));
    fireEvent.click(await screen.findByTestId('reinvite-button'));
    await waitFor(() => expect(mockEnviar).toHaveBeenCalled());
    // La recarga de la lista falla: la lectura de las pendientes que estaba en
    // marcha, de antes del envío, llega después
    mockLista.mockImplementation((_, filtros = {}) =>
      esLaDeLasVivas(filtros)
        ? Promise.resolve({ invitations: [], totalCount: 0 })
        : Promise.reject(new Error('sin red')),
    );
    await act(async () => {});

    expect(volverAInvitar()).not.toBeInTheDocument();
  });

  it('al pasar a otra competición, no se usa lo que se sabía de la anterior (/code-review)', async () => {
    conLista([invitacion('DECLINED', { inviteeUserId: 'u-2' })]);
    pinta();
    await trasSaberLaSituacion();
    expect(await screen.findByTestId('reinvite-button')).toBeInTheDocument();
    mockInscritos.mockReturnValue(new Promise(() => {}));
    mockDetalle.mockResolvedValue(competicion({ id: 'comp-2' }));

    fireEvent.click(screen.getByTestId('a-la-otra'));

    await waitFor(() =>
      expect(mockInscritos).toHaveBeenCalledWith('comp-2', {
        status: 'APPROVED',
      }),
    );
    await screen.findByText('Player One');
    expect(volverAInvitar()).not.toBeInTheDocument();
  });

  it('reinvitada y retirada la nueva, la vieja vuelve a ofrecerlo (CodeRabbit)', async () => {
    const vieja = invitacion('DECLINED', { inviteeUserId: 'u-2' });
    const nueva = invitacion('PENDING', { id: 'inv-2', inviteeUserId: 'u-2' });
    conLista([vieja]);
    mockRetirar.mockResolvedValue(undefined);
    pinta();
    const boton = await screen.findByTestId('reinvite-button');
    // Lo que contestará el servidor tras mandarla: la nueva, pendiente
    conLista([nueva, vieja], [nueva]);
    fireEvent.click(boton);
    await waitFor(() => expect(mockEnviar).toHaveBeenCalled());
    fireEvent.click(
      await screen.findByRole('button', { name: 'actions.withdraw' }),
    );
    conLista([
      invitacion('CANCELLED', { id: 'inv-2', inviteeUserId: 'u-2' }),
      vieja,
    ]);
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'creator.withdrawDialog.confirm',
      }),
    );

    await waitFor(() => expect(mockRetirar).toHaveBeenCalledWith('inv-2'));
    await waitFor(() =>
      expect(screen.getAllByTestId('reinvite-button')).toHaveLength(2),
    );
  });

  it('R2: sin saber quién está dentro, no se ofrece', async () => {
    conLista([invitacion('DECLINED', { inviteeUserId: 'u-2' })]);
    mockInscritos.mockRejectedValue(new Error('sin red'));
    pinta();
    await screen.findByText('Player One');
    await trasSaberLaSituacion();

    expect(volverAInvitar()).not.toBeInTheDocument();
  });

  it('R3: llena, sin botón', async () => {
    mockDetalle.mockResolvedValue(competicion({ enrolledCount: 12 }));
    conLista([invitacion('DECLINED', { inviteeUserId: 'u-2' })]);
    pinta();
    await screen.findByText('Player One');
    await trasSaberLaSituacion();

    expect(volverAInvitar()).not.toBeInTheDocument();
  });

  it('R3: ya no admite invitaciones (en juego), sin botón', async () => {
    mockDetalle.mockResolvedValue(competicion({ status: 'IN_PROGRESS' }));
    conLista([invitacion('DECLINED', { inviteeUserId: 'u-2' })]);
    pinta();
    await screen.findByText('Player One');
    await trasSaberLaSituacion();

    expect(volverAInvitar()).not.toBeInTheDocument();
  });

  it('R5: con los equipos formados no se ofrece (29-30 oct 2026)', async () => {
    mockDetalle.mockResolvedValue(competicion({ teamsAssigned: true }));
    conLista([invitacion('DECLINED', { inviteeUserId: 'u-2' })]);
    pinta();

    await screen.findByTestId('invitar-equipos-formados');
    // Tras saber quién está dentro: antes, el botón no saldría de todos modos
    await screen.findByText('Player One');
    await trasSaberLaSituacion();
    expect(screen.queryByTestId('reinvite-button')).not.toBeInTheDocument();
  });

  it('R6: si el servidor dice que ya están formados, lo dice y se relee', async () => {
    conLista([invitacion('DECLINED', { inviteeUserId: 'u-2' })]);
    mockEnviar.mockRejectedValue(
      Object.assign(new Error('x'), { status: 409, errorCode: 'TEAMS_FORMED' }),
    );
    pinta();
    fireEvent.click(await screen.findByTestId('reinvite-button'));

    await waitFor(() =>
      expect(customToast.error).toHaveBeenCalledWith(
        'errors.teamsFormedOrganizer',
      ),
    );
    await waitFor(() =>
      expect(mockDetalle.mock.calls.length).toBeGreaterThan(1),
    );
  });

  // Pasado el plazo de inscripción (15 nov 2026): su texto, no «ya estaba invitado»
  it('R9: si el plazo de inscripción ya pasó, lo dice', async () => {
    conLista([invitacion('DECLINED', { inviteeUserId: 'u-2' })]);
    mockEnviar.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 400,
        errorCode: 'ENROLLMENT_DEADLINE_PASSED',
      }),
    );
    pinta();
    await screen.findByText('Player One');
    const lecturas = mockDetalle.mock.calls.length;

    fireEvent.click(await screen.findByTestId('reinvite-button'));

    await waitFor(() =>
      expect(customToast.error).toHaveBeenCalledWith(
        'errors.enrollmentDeadlinePassed',
      ),
    );
    // Y se relee, que la pantalla deje de ofrecer invitar
    await waitFor(() =>
      expect(mockDetalle.mock.calls.length).toBeGreaterThan(lecturas),
    );
  });

  it('R9b: por correo, pasado el plazo, lo mismo', async () => {
    conLista([invitacion('DECLINED', { inviteeUserId: null })]);
    mockEnviarPorCorreo.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 400,
        errorCode: 'ENROLLMENT_DEADLINE_PASSED',
      }),
    );
    pinta();

    fireEvent.click(await screen.findByTestId('reinvite-button'));

    await waitFor(() =>
      expect(customToast.error).toHaveBeenCalledWith(
        'errors.enrollmentDeadlinePassed',
      ),
    );
  });

  // Con la sala de draft abierta no se invita (15 nov 2026, BE, B-02):
  // su texto, no «ya estaba invitado»
  it('R7: si el servidor dice que se está haciendo el draft, lo dice', async () => {
    conLista([invitacion('DECLINED', { inviteeUserId: 'u-2' })]);
    mockEnviar.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 409,
        errorCode: 'DRAFT_IN_PROGRESS',
      }),
    );
    pinta();

    fireEvent.click(await screen.findByTestId('reinvite-button'));

    await waitFor(() =>
      expect(customToast.error).toHaveBeenCalledWith('errors.draftInProgress'),
    );
    expect(customToast.error).not.toHaveBeenCalledWith(
      'errors.duplicateInvitation',
    );
  });

  // Ya tiene una en lista de espera (15 nov 2026, BE, B-02): su texto
  it('R8: si ya tiene una en lista de espera, lo dice', async () => {
    conLista([invitacion('DECLINED', { inviteeUserId: 'u-2' })]);
    mockEnviar.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 409,
        errorCode: 'INVITATION_ON_HOLD_EXISTS',
      }),
    );
    pinta();

    fireEvent.click(await screen.findByTestId('reinvite-button'));

    await waitFor(() =>
      expect(customToast.error).toHaveBeenCalledWith('errors.onHoldExists'),
    );
    expect(customToast.error).not.toHaveBeenCalledWith(
      'errors.duplicateInvitation',
    );
  });

  // En lista de espera también está invitado (15 nov 2026): no se le reinvita
  it('R10: con una invitación en lista de espera, no se ofrece volver a invitar', async () => {
    const enEspera = invitacion('ON_HOLD', { inviteeUserId: 'u-2' });
    mockLista.mockImplementation((_, filtros = {}) =>
      Promise.resolve(
        esLaDeLasVivas(filtros)
          ? { invitations: [enEspera], totalCount: 1 }
          : {
              invitations: [invitacion('DECLINED', { inviteeUserId: 'u-2' })],
              totalCount: 1,
            },
      ),
    );
    pinta();
    await screen.findByText('Player One');
    await trasSaberLaSituacion();

    expect(volverAInvitar()).not.toBeInTheDocument();
  });

  // La lectura entera trae también las cerradas: solo cuentan las vivas
  it('R11: una rechazada en la lectura entera no impide volver a invitar', async () => {
    const rechazada = invitacion('DECLINED', { inviteeUserId: 'u-2' });
    conLista([rechazada], [rechazada]);
    pinta();
    await screen.findByText('Player One');
    await trasSaberLaSituacion();

    expect(await screen.findByTestId('reinvite-button')).toBeInTheDocument();
  });

  it('R3: si el servidor dice que está llena, lo dice (el aviso de siempre)', async () => {
    conLista([invitacion('DECLINED', { inviteeUserId: 'u-2' })]);
    mockEnviar.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 409,
        errorCode: 'COMPETITION_FULL',
      }),
    );
    pinta();

    fireEvent.click(await screen.findByTestId('reinvite-button'));

    await waitFor(() =>
      expect(customToast.error).toHaveBeenCalledWith('errors.competitionFull'),
    );
  });
});
