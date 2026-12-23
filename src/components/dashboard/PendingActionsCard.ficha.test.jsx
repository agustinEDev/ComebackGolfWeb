import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import PendingActionsCard from './PendingActionsCard';
import { olvidaTodo } from '../../services/loUltimoConocido';

/**
 * «Confirma tu ficha federativa» en «Requiere tu Atención» (23 dic 2026).
 *
 *   caso                                              | qué pasa
 *   --------------------------------------------------|-------------------------------------------
 *   C1 la ficha está pendiente                        | sale la fila, con «No estoy federado» debajo
 *   C1b pulsar la fila / el botón                     | cada uno llama a lo suyo, no al otro
 *   C2 no está pendiente                              | no sale; sin nada más, la tarjeta tampoco
 *   C3 pendiente y además sin hándicap                | las dos filas: la del hándicap es el camino para ponerlo a mano
 *   C4 deja de estar pendiente                        | la fila se va y la del hándicap sigue
 *   C5 sin red (null) tras haberla visto              | se enseña lo recordado
 *   C5b sin red (null) sin haberla visto nunca        | no sale
 *   C5c sin red tras apagarse el aviso                | no sale: lo recordado es lo último
 *   C5d se pierde la red con la tarjeta ya montada    | la fila sigue; y sigue sin salir si no estaba
 *   C6 mientras se manda «No estoy federado»          | el botón no se puede pulsar
 *   C7 sin a quién avisar                             | la fila sale sin el botón
 *   C8 otra cuenta en la misma tarjeta                | no hereda la fila de la anterior
 */

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, params) => {
      if (params?.competition !== undefined && params?.count !== undefined)
        return `${key}_${params.count}_${params.competition}`;
      if (params?.competition !== undefined)
        return `${key}_${params.competition}`;
      if (params?.count !== undefined && params?.name)
        return `${key}_${params.count}_${params.name}`;
      if (params?.count !== undefined) return `${key}_${params.count}`;
      return key;
    },
    i18n: { language: 'en' },
  }),
}));

vi.mock('framer-motion', () => ({
  motion: {
    div: ({
      children,
      initial,
      animate,
      transition,
      whileHover,
      whileTap,
      ...rest
    }) => {
      void initial;
      void animate;
      void transition;
      void whileHover;
      void whileTap;
      return <div {...rest}>{children}</div>;
    },
  },
}));

const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const mockListMyInvitations = vi.fn();
const mockListEnrollments = vi.fn();
const mockGetSchedule = vi.fn();
const mockListPendingFriendRequests = vi.fn();
const mockListMyQuickMatches = vi.fn();
const mockListMyPendingEnvelopes = vi.fn();
const mockListMySessionsWithoutMatches = vi.fn();
const mockListMyAssignedPlaces = vi.fn();
const mockAcknowledge = vi.fn();
const mockListMyHandicapsNotUpdated = vi.fn();
vi.mock('../../utils/toast', () => ({
  default: { error: vi.fn(), success: vi.fn() },
}));

vi.mock('../../composition', () => ({
  listMyInvitationsUseCase: {
    execute: (...args) => mockListMyInvitations(...args),
  },
  listEnrollmentsUseCase: {
    execute: (...args) => mockListEnrollments(...args),
  },
  getScheduleUseCase: { execute: (...args) => mockGetSchedule(...args) },
  listPendingFriendRequestsUseCase: {
    execute: (...args) => mockListPendingFriendRequests(...args),
  },
  listMyQuickMatchesUseCase: {
    execute: (...args) => mockListMyQuickMatches(...args),
  },
  listMyPendingEnvelopesUseCase: {
    execute: (...args) => mockListMyPendingEnvelopes(...args),
  },
  listMySessionsWithoutMatchesUseCase: {
    execute: (...args) => mockListMySessionsWithoutMatches(...args),
  },
  listMyAssignedPlacesUseCase: {
    execute: (...args) => mockListMyAssignedPlaces(...args),
  },
  acknowledgeAssignedPlaceUseCase: {
    execute: (...args) => mockAcknowledge(...args),
  },
  listMyHandicapsNotUpdatedUseCase: {
    execute: (...args) => mockListMyHandicapsNotUpdated(...args),
  },
}));

const usuario = {
  id: 'user-1',
  first_name: 'Lucas',
  last_name: 'Prado-Torres Calvo',
  roles: [{ name: 'PLAYER' }],
};

const tarjeta = (props) => (
  <MemoryRouter>
    <PendingActionsCard user={usuario} competitions={[]} {...props} />
  </MemoryRouter>
);
// La tarjeta ha terminado de leer: lo aplicado ya está en su memoria
const leida = () =>
  waitFor(() => expect(mockListMyHandicapsNotUpdated).toHaveBeenCalled());

describe('PendingActionsCard · confirma tu ficha federativa', () => {
  beforeEach(async () => {
    const { olvidaLasAccionesPendientes } =
      await import('../../services/accionesPendientes');
    olvidaLasAccionesPendientes();
    olvidaTodo();
    vi.clearAllMocks();
    mockListMyInvitations.mockResolvedValue({ invitations: [] });
    mockListEnrollments.mockResolvedValue([]);
    mockListPendingFriendRequests.mockResolvedValue({ totalCount: 0 });
    mockListMyQuickMatches.mockResolvedValue({ quickMatches: [] });
    mockListMyPendingEnvelopes.mockResolvedValue([]);
    mockListMySessionsWithoutMatches.mockResolvedValue([]);
    mockListMyAssignedPlaces.mockResolvedValue([]);
    mockListMyHandicapsNotUpdated.mockResolvedValue({
      asOrganizer: [],
      asPlayer: [],
    });
  });

  it('C1: con la ficha pendiente sale la fila y «No estoy federado»; cada uno llama a lo suyo', async () => {
    const onFichaAction = vi.fn();
    const onNotFederated = vi.fn();
    render(tarjeta({ fichaPendiente: true, onFichaAction, onNotFederated }));

    const fila = await screen.findByTestId('rfeg-record-pending-action');
    expect(fila).toHaveTextContent('pendingActions.rfegRecord');
    expect(fila).toHaveTextContent('pendingActions.rfegRecordDesc');
    const boton = screen.getByTestId('rfeg-not-federated-action');
    expect(boton).toHaveTextContent('pendingActions.notFederated');
    // Hermanos: un botón dentro de otro no vale
    expect(fila.contains(boton)).toBe(false);
    // Y debajo, no al lado: a 360 px aplastaba el título de la fila
    expect(fila.parentElement).toBe(boton.parentElement);
    expect(fila.parentElement.className).toContain('flex-col');
    expect(fila.className).not.toContain('flex-1');
    // Con alto para el dedo (44 px): escribe en la cuenta
    expect(boton.className).toContain('min-h-11');

    fireEvent.click(fila);
    expect(onFichaAction).toHaveBeenCalledTimes(1);
    expect(onNotFederated).not.toHaveBeenCalled();
    fireEvent.click(boton);
    expect(onNotFederated).toHaveBeenCalledTimes(1);
    expect(onFichaAction).toHaveBeenCalledTimes(1);
  });

  it('C2: sin ficha pendiente ni nada más, la tarjeta no sale', async () => {
    render(tarjeta({ fichaPendiente: false }));
    await leida();

    await waitFor(() =>
      expect(
        screen.queryByTestId('pending-actions-card'),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.queryByTestId('rfeg-record-pending-action'),
    ).not.toBeInTheDocument();
  });

  it('C3: pendiente y sin hándicap, las dos filas: sin fichas, la del hándicap es el camino para ponerlo a mano', async () => {
    render(tarjeta({ fichaPendiente: true, handicapPending: true }));

    expect(
      await screen.findByTestId('rfeg-record-pending-action'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('handicap-pending-action')).toBeInTheDocument();
  });

  it('C4: al apagarse el aviso se va su fila y la del hándicap sigue', async () => {
    const { rerender } = render(
      tarjeta({ fichaPendiente: true, handicapPending: true }),
    );
    await screen.findByTestId('rfeg-record-pending-action');

    rerender(tarjeta({ fichaPendiente: false, handicapPending: true }));

    expect(
      screen.queryByTestId('rfeg-record-pending-action'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('handicap-pending-action')).toBeInTheDocument();
  });

  it('C5: sin red (null) se enseña lo último recordado', async () => {
    const primera = render(tarjeta({ fichaPendiente: true }));
    await screen.findByTestId('rfeg-record-pending-action');
    await leida();
    primera.unmount();
    mockListMyHandicapsNotUpdated.mockReturnValue(new Promise(() => {}));

    render(tarjeta({ fichaPendiente: null }));

    expect(
      screen.getByTestId('rfeg-record-pending-action'),
    ).toBeInTheDocument();
  });

  it('C5b: sin red (null) y sin haberla visto nunca, no sale', async () => {
    render(tarjeta({ fichaPendiente: null, handicapPending: true }));

    expect(
      await screen.findByTestId('handicap-pending-action'),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('rfeg-record-pending-action'),
    ).not.toBeInTheDocument();
  });

  it('C5c: lo recordado es lo último: apagado el aviso, sin red ya no sale', async () => {
    const primera = render(tarjeta({ fichaPendiente: true }));
    await screen.findByTestId('rfeg-record-pending-action');
    await leida();
    primera.rerender(tarjeta({ fichaPendiente: false, handicapPending: true }));
    await screen.findByTestId('handicap-pending-action');
    primera.unmount();
    mockListMyHandicapsNotUpdated.mockReturnValue(new Promise(() => {}));

    render(tarjeta({ fichaPendiente: null, handicapPending: true }));

    expect(
      screen.queryByTestId('rfeg-record-pending-action'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('handicap-pending-action')).toBeInTheDocument();
  });

  it('C5d: si se pierde la red con la tarjeta montada, se queda como estaba', async () => {
    const conFicha = render(tarjeta({ fichaPendiente: true }));
    await screen.findByTestId('rfeg-record-pending-action');
    conFicha.rerender(tarjeta({ fichaPendiente: null }));
    expect(
      screen.getByTestId('rfeg-record-pending-action'),
    ).toBeInTheDocument();
    conFicha.unmount();

    const sinFicha = render(
      tarjeta({ fichaPendiente: false, handicapPending: true }),
    );
    await screen.findByTestId('handicap-pending-action');
    sinFicha.rerender(tarjeta({ fichaPendiente: null, handicapPending: true }));
    expect(
      screen.queryByTestId('rfeg-record-pending-action'),
    ).not.toBeInTheDocument();
  });

  it('C6: mientras se manda, «No estoy federado» no se puede pulsar', async () => {
    render(
      tarjeta({
        fichaPendiente: true,
        onNotFederated: vi.fn(),
        notFederatedSending: true,
      }),
    );

    expect(
      await screen.findByTestId('rfeg-not-federated-action'),
    ).toBeDisabled();
  });

  it('C7: sin a quién avisar, la fila sale sin el botón', async () => {
    render(tarjeta({ fichaPendiente: true }));

    await screen.findByTestId('rfeg-record-pending-action');
    expect(
      screen.queryByTestId('rfeg-not-federated-action'),
    ).not.toBeInTheDocument();
  });

  it('C8: otra cuenta en la misma tarjeta no hereda la fila de la anterior', async () => {
    const { rerender } = render(tarjeta({ fichaPendiente: true }));
    await screen.findByTestId('rfeg-record-pending-action');
    await leida();

    rerender(
      tarjeta({
        user: { ...usuario, id: 'user-2' },
        fichaPendiente: null,
        handicapPending: true,
      }),
    );

    // Cargada la de la nueva cuenta (mientras carga no se pinta ninguna fila)
    expect(
      await screen.findByTestId('handicap-pending-action'),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('rfeg-record-pending-action'),
    ).not.toBeInTheDocument();
  });
});
