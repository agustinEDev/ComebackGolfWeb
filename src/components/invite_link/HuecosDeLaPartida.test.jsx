import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react';
import { violacionesDeAccesibilidad } from '../../pruebas/violacionesDeAccesibilidad';

/**
 * Lo del enlace en la partida rápida, para su creador (W3-W5; ADR-066).
 *
 *   #   | situación                                     | qué se ve / qué pasa
 *   ----|-----------------------------------------------|-----------------------------------
 *   Q1  | en juego con huecos libres                    | «Invitar por WhatsApp» de la partida,
 *       |                                               | con los huecos libres y el campo
 *   Q2  | en juego, sin huecos libres ni ocupados       | nada
 *   Q3  | terminada hace más de 7 días, con todo        | nada
 *   Q4  | pendiente sin huecos                          | invitar (entra en las plazas libres)
 *   Q5  | un hueco ocupado                              | «X ocupó el hueco de Y» y «Liberar»
 *   Q6  | liberar, confirmado                           | release(partida, jugador); «liberado»;
 *       |                                               | se relee
 *   Q7  | liberar fuera de plazo (409)                  | su aviso en el modal; no se relee
 *   Q8  | liberar uno que ya no estaba ocupado          | se relee
 *   Q9  | pendiente, alguien sin equipo                 | «Sin equipo» y A / B; poner B → team(B);
 *       |                                               | se relee
 *   Q10 | en juego, alguien sin equipo (no puede pasar) | sin la sección de equipos
 *   Q11 | poner equipo falla sin red                    | aviso flotante de sin conexión
 *   Q12 | partida sin campo                             | el mensaje sin campo
 *   X1  | accesibilidad                                 | axe, sin nada
 */

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, o) =>
      o
        ? `${clave}|${Object.values(o)
            .filter((v) => v != null)
            .join('|')}`
        : clave,
    i18n: { language: 'es' },
  }),
}));

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));
vi.mock('../../utils/toast', () => ({ default: toast }));

const compartir = vi.hoisted(() => ({
  compartirEnlace: vi.fn().mockResolvedValue('compartido'),
  copiarEnlace: vi.fn(),
}));
vi.mock('../../utils/compartirEnlace', () => compartir);

const casos = vi.hoisted(() => ({
  getMine: vi.fn(),
  release: vi.fn(),
  team: vi.fn(),
}));
vi.mock('../../composition/enlacesDeInvitacion', () => ({
  getMyInviteLinkUseCase: { execute: (...a) => casos.getMine(...a) },
  rotateInviteLinkUseCase: { execute: vi.fn() },
  revokeInviteLinkUseCase: { execute: vi.fn() },
  setInviteLinkApprovalUseCase: { execute: vi.fn() },
  releaseReservedSlotUseCase: { execute: (...a) => casos.release(...a) },
  setQuickMatchParticipantTeamUseCase: {
    execute: (...a) => casos.team(...a),
  },
}));

const { default: HuecosDeLaPartida } = await import('./HuecosDeLaPartida');

const AHORA = new Date('2026-12-11T12:00:00Z');
const yo = { participantId: 'u1', userId: 'u1', name: 'Yo' };
const libre = {
  participantId: 'g1',
  name: 'Juan',
  isGuest: true,
  reservedForLink: true,
};
const ocupado = {
  participantId: 'u3',
  userId: 'u3',
  name: 'Pedro Gil',
  claimed: true,
  slotName: 'Pedro G.',
};
const sinEquipo = {
  participantId: 'u4',
  userId: 'u4',
  name: 'Eva',
  teamPending: true,
};

const partida = (extra = {}) => ({
  id: 'q1',
  status: 'IN_PROGRESS',
  participants: [yo, libre],
  ...extra,
});

const refetch = vi.fn();
const pinta = (qm, courseName = 'El Saler') =>
  render(
    <HuecosDeLaPartida
      quickMatch={qm}
      courseName={courseName}
      refetch={refetch}
      ahora={AHORA}
    />,
  );

const confirmar = () => screen.getByTestId('liberar-hueco-confirmar');

describe('HuecosDeLaPartida', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    casos.getMine.mockResolvedValue({
      id: 'l1',
      url: 'https://x/i/uno',
      requiresApproval: false,
    });
  });

  it('Q1: con huecos libres, invitar a la partida', async () => {
    pinta(partida());
    await screen.findByRole('button', { name: 'organiser.share' });
    expect(casos.getMine).toHaveBeenCalledWith('QUICK_MATCH', 'q1');
    expect(
      screen.getByText(/organiser\.slots\.free\|1\|Juan/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('Q2: sin huecos, nada', () => {
    const { container } = pinta(partida({ participants: [yo] }));
    expect(container).toBeEmptyDOMElement();
  });

  it('Q3: terminada hace más de 7 días, nada', () => {
    const { container } = pinta(
      partida({
        status: 'COMPLETED',
        finishedAt: '2026-12-01T10:00:00Z',
        participants: [yo, libre, ocupado],
      }),
    );
    expect(container).toBeEmptyDOMElement();
    expect(casos.getMine).not.toHaveBeenCalled();
  });

  it('Q4: pendiente sin huecos, invitar', async () => {
    pinta(partida({ status: 'PENDING', participants: [yo] }));
    await screen.findByRole('button', { name: 'organiser.share' });
  });

  it('Q5: un hueco ocupado, con «Liberar»', () => {
    pinta(partida({ participants: [yo, ocupado] }));
    expect(
      screen.getByText('organiser.slots.claimedRow|Pedro Gil|Pedro G.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: 'organiser.slots.releaseAria|Pedro G.',
      }),
    ).toBeInTheDocument();
    // Sin huecos libres no se invita
    expect(casos.getMine).not.toHaveBeenCalled();
  });

  it('Q6: liberar, confirmado', async () => {
    casos.release.mockResolvedValue(undefined);
    pinta(
      partida({
        status: 'COMPLETED',
        finishedAt: '2026-12-10T10:00:00Z',
        participants: [yo, ocupado],
      }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /organiser\.slots\.releaseAria/ }),
    );
    expect(
      within(confirmar()).getByText('organiser.slots.confirmBody|Pedro Gil'),
    ).toBeInTheDocument();
    fireEvent.click(
      within(confirmar()).getByRole('button', {
        name: 'organiser.slots.confirm',
      }),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('organiser.slots.released'),
    );
    expect(casos.release).toHaveBeenCalledWith('q1', 'u3');
    expect(refetch).toHaveBeenCalled();
    expect(
      screen.queryByTestId('liberar-hueco-confirmar'),
    ).not.toBeInTheDocument();
  });

  it('Q7: fuera de plazo, el aviso dentro y sin releer', async () => {
    casos.release.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 409,
        errorCode: 'SLOT_CLAIM_WINDOW_CLOSED',
      }),
    );
    pinta(partida({ participants: [yo, ocupado] }));
    fireEvent.click(
      screen.getByRole('button', { name: /organiser\.slots\.releaseAria/ }),
    );
    fireEvent.click(
      within(confirmar()).getByRole('button', {
        name: 'organiser.slots.confirm',
      }),
    );
    expect(await within(confirmar()).findByRole('alert')).toHaveTextContent(
      'organiser.slots.errors.windowClosed',
    );
    expect(refetch).not.toHaveBeenCalled();
  });

  it('Q8: ya no estaba ocupado, se relee', async () => {
    casos.release.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 409,
        errorCode: 'SLOT_NOT_CLAIMED',
      }),
    );
    pinta(partida({ participants: [yo, ocupado] }));
    fireEvent.click(
      screen.getByRole('button', { name: /organiser\.slots\.releaseAria/ }),
    );
    fireEvent.click(
      within(confirmar()).getByRole('button', {
        name: 'organiser.slots.confirm',
      }),
    );
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it('Q9: pendiente, poner equipo a quien entró sin él', async () => {
    casos.team.mockResolvedValue(undefined);
    pinta(partida({ status: 'PENDING', participants: [yo, sinEquipo] }));
    expect(screen.getByText('organiser.slots.noTeamTitle')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'organiser.slots.teamAria|Eva|organiser.slots.teamB',
      }),
    );
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(casos.team).toHaveBeenCalledWith('q1', 'u4', 'B');
  });

  it('Q10: en juego no se ofrece poner equipo', () => {
    const { container } = pinta(partida({ participants: [yo, sinEquipo] }));
    expect(container).toBeEmptyDOMElement();
  });

  it('Q11: sin red al poner equipo, aviso flotante', async () => {
    casos.team.mockRejectedValue(new TypeError('Failed to fetch'));
    pinta(partida({ status: 'PENDING', participants: [yo, sinEquipo] }));
    fireEvent.click(
      screen.getByRole('button', {
        name: 'organiser.slots.teamAria|Eva|organiser.slots.teamA',
      }),
    );
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'organiser.slots.errors.offline',
      ),
    );
    expect(refetch).not.toHaveBeenCalled();
  });

  it.each([
    ['El Saler', 'organiser.message.QUICK_MATCH|El Saler'],
    [null, 'organiser.message.QUICK_MATCH_NoCourse'],
  ])('Q12: con campo %p, su mensaje', async (campo, mensaje) => {
    pinta(partida(), campo);
    fireEvent.click(
      await screen.findByRole('button', { name: 'organiser.share' }),
    );
    expect(compartir.compartirEnlace).toHaveBeenCalledWith({
      texto: mensaje,
      url: 'https://x/i/uno',
    });
  });

  it('X1: accesible', async () => {
    const { container } = pinta(
      partida({
        status: 'PENDING',
        participants: [yo, libre, ocupado, sinEquipo],
      }),
    );
    await screen.findByRole('button', { name: 'organiser.share' });
    expect(await violacionesDeAccesibilidad(container)).toEqual([]);
  });
});
