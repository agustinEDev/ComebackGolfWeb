import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  act,
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react';
import { violacionesDeAccesibilidad } from '../../pruebas/violacionesDeAccesibilidad';

/**
 * Lo del enlace en la partida rápida, para su creador (W3-W5; ADR-066),
 * plegado bajo la cabecera.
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
 *   Q8  | liberar uno que ya no estaba ocupado          | se cierra, se relee, sin error ni
 *       |                                               | «liberado»
 *   Q9  | pendiente, alguien sin equipo                 | «Sin equipo» y A / B; poner B → team(B);
 *       |                                               | se relee
 *   Q10 | en juego, alguien sin equipo (no puede pasar) | sin la sección de equipos
 *   Q11 | poner equipo falla sin red                    | aviso flotante de sin conexión
 *   Q12 | partida sin campo                             | el mensaje sin campo
 *   P1  | al entrar                                     | plegado: una línea «Huecos libres: Juan
 *       |                                               | · Invitar», aria-expanded false; lo de
 *       |                                               | dentro, oculto pero ya pidiendo el enlace
 *   P2  | tocar la línea                                | se despliega (aria-expanded true) y se pliega
 *   Q13 | pendiente y llena, sin huecos libres          | no se ofrece invitar (nada)
 *   Q14 | pendiente y llena con un hueco libre          | sí, por el hueco
 *   Q15 | se ocupa el último hueco con «Sacar otro»     | el modal sigue hasta que se cierra
 *       | abierto                                       |
 *   Q16 | se libera en otro sitio con «Liberar» abierto | el modal sigue hasta que se cierra
 *   F1  | liberado y quitada su fila                    | el foco, a la línea de plegar
 *   F2  | el foco se había movido                       | se respeta
 *   F3  | cancelar                                      | el foco vuelve a su «Liberar»
 *   F4  | «Liberar» abierto / cerrado                   | avisa true / false a la página
 *   F5  | «Sacar otro» abierto                          | avisa true
 *   E1  | dos equipos en vuelo; acaba el segundo        | el primero sigue desactivado
 *   K1  | pendiente sin huecos libres                   | el enlace se pide al desplegar, no antes
 *   K2  | con huecos libres                             | se pide al entrar, una sola vez aunque
 *       |                                               | la relectura traiga otra partida igual
 *   K3  | se ocupa el hueco y luego se libera           | no se vuelve a pedir el enlace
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
  rotate: vi.fn(),
  release: vi.fn(),
  team: vi.fn(),
}));
vi.mock('../../composition/enlacesDeInvitacion', () => ({
  getMyInviteLinkUseCase: { execute: (...a) => casos.getMine(...a) },
  rotateInviteLinkUseCase: { execute: (...a) => casos.rotate(...a) },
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

const plegable = () => screen.getByTestId('huecos-de-la-partida-plegable');
const desplegar = () => fireEvent.click(plegable());
const compartirVisible = () =>
  screen.findByRole('button', { name: 'organiser.share' });
const liberarDe = () =>
  screen.getByRole('button', { name: /organiser\.slots\.releaseAria/ });
const confirmarLiberar = () =>
  fireEvent.click(
    within(confirmar()).getByRole('button', {
      name: 'organiser.slots.confirm',
    }),
  );

describe('HuecosDeLaPartida', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    casos.getMine.mockResolvedValue({
      id: 'l1',
      url: 'https://x/i/uno',
      requiresApproval: false,
    });
  });

  it('P1: plegado al entrar, con el enlace ya pedido', async () => {
    pinta(partida());
    expect(plegable()).toHaveAttribute('aria-expanded', 'false');
    expect(plegable()).toHaveTextContent(
      'organiser.slots.free|1|Juan · organiser.slots.inviteAction',
    );
    await waitFor(() =>
      expect(casos.getMine).toHaveBeenCalledWith('QUICK_MATCH', 'q1'),
    );
    expect(
      screen.queryByRole('button', { name: 'organiser.share' }),
    ).not.toBeInTheDocument();
  });

  it('P2: tocar la línea despliega y pliega', async () => {
    pinta(partida());
    desplegar();
    expect(plegable()).toHaveAttribute('aria-expanded', 'true');
    await compartirVisible();
    desplegar();
    expect(plegable()).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('button', { name: 'organiser.share' }),
    ).not.toBeInTheDocument();
  });

  it('Q1: con huecos libres, invitar a la partida', async () => {
    pinta(partida());
    desplegar();
    await compartirVisible();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('Q2: sin huecos, nada', () => {
    const { container } = pinta(partida({ participants: [yo] }));
    expect(container).toBeEmptyDOMElement();
  });

  it('Q3: terminada hace más de 48 h, nada, aunque aún se pueda reabrir', () => {
    const { container } = pinta(
      partida({
        status: 'COMPLETED',
        finishedAt: '2026-12-01T10:00:00Z',
        reopenUntil: '2026-12-31T10:00:00Z',
        slotsClaimableUntil: '2026-12-03T10:00:00Z',
        participants: [yo, libre, ocupado],
      }),
    );
    expect(container).toBeEmptyDOMElement();
    expect(casos.getMine).not.toHaveBeenCalled();
  });

  it('Q3b: terminada sin plazo de los huecos (null), nada', () => {
    const { container } = pinta(
      partida({
        status: 'COMPLETED',
        finishedAt: '2026-12-10T10:00:00Z',
        reopenUntil: '2026-12-31T10:00:00Z',
        slotsClaimableUntil: null,
        participants: [yo, libre, ocupado],
      }),
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('Q4: pendiente sin huecos y con sitio, invitar', async () => {
    pinta(partida({ status: 'PENDING', participants: [yo] }));
    expect(plegable()).toHaveTextContent('organiser.title');
    desplegar();
    await compartirVisible();
  });

  it('Q13: pendiente y llena, sin huecos libres, nada que invitar', () => {
    const { container } = pinta(
      partida({
        status: 'PENDING',
        matchFormat: 'SINGLES',
        participants: [yo, { participantId: 'u9', userId: 'u9', name: 'Eva' }],
      }),
    );
    expect(container).toBeEmptyDOMElement();
    expect(casos.getMine).not.toHaveBeenCalled();
  });

  it('Q14: pendiente y llena con un hueco libre, invitar por el hueco', async () => {
    pinta(
      partida({
        status: 'PENDING',
        matchFormat: 'SINGLES',
        participants: [yo, libre],
      }),
    );
    desplegar();
    await compartirVisible();
  });

  it('Q5: un hueco ocupado, con «Liberar»', () => {
    pinta(partida({ participants: [yo, ocupado] }));
    expect(plegable()).toHaveTextContent('organiser.slots.claimedSummary|1');
    desplegar();
    expect(
      screen.getByText('organiser.slots.claimedRow|Pedro Gil|Pedro G.'),
    ).toBeInTheDocument();
    expect(liberarDe()).toHaveAccessibleName(
      'organiser.slots.releaseAria|Pedro G.',
    );
    // Sin huecos libres no se invita
    expect(casos.getMine).not.toHaveBeenCalled();
  });

  it('Q6: liberar, confirmado', async () => {
    casos.release.mockResolvedValue(undefined);
    pinta(
      partida({
        status: 'COMPLETED',
        finishedAt: '2026-12-10T10:00:00Z',
        slotsClaimableUntil: '2026-12-12T10:00:00Z',
        participants: [yo, ocupado],
      }),
    );
    desplegar();
    fireEvent.click(liberarDe());
    expect(
      within(confirmar()).getByText('organiser.slots.confirmBody|Pedro Gil'),
    ).toBeInTheDocument();
    confirmarLiberar();
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('organiser.slots.released'),
    );
    expect(casos.release).toHaveBeenCalledWith('q1', 'u3');
    expect(refetch).toHaveBeenCalled();
    expect(
      screen.queryByTestId('liberar-hueco-confirmar'),
    ).not.toBeInTheDocument();
  });

  it('F1: liberado y quitada su fila, el foco va a la línea de plegar', async () => {
    casos.release.mockResolvedValue(undefined);
    const { rerender } = pinta(partida({ participants: [yo, libre, ocupado] }));
    desplegar();
    const suBoton = liberarDe();
    suBoton.focus();
    fireEvent.click(suBoton);
    confirmarLiberar();
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    await waitFor(() =>
      expect(
        screen.queryByTestId('liberar-hueco-confirmar'),
      ).not.toBeInTheDocument(),
    );
    rerender(
      <HuecosDeLaPartida
        quickMatch={partida({ participants: [yo, libre] })}
        courseName="El Saler"
        refetch={refetch}
        ahora={AHORA}
      />,
    );
    await waitFor(() => expect(plegable()).toHaveFocus());
  });

  it('F2: si el foco se movió a otro sitio, se respeta', async () => {
    casos.release.mockResolvedValue(undefined);
    const fuera = document.createElement('button');
    document.body.appendChild(fuera);
    try {
      const { rerender } = pinta(
        partida({ participants: [yo, libre, ocupado] }),
      );
      desplegar();
      fireEvent.click(liberarDe());
      confirmarLiberar();
      await waitFor(() => expect(refetch).toHaveBeenCalled());
      await waitFor(() =>
        expect(
          screen.queryByTestId('liberar-hueco-confirmar'),
        ).not.toBeInTheDocument(),
      );
      fuera.focus();
      rerender(
        <HuecosDeLaPartida
          quickMatch={partida({ participants: [yo, libre] })}
          courseName="El Saler"
          refetch={refetch}
          ahora={AHORA}
        />,
      );
      await act(async () => {});
      expect(fuera).toHaveFocus();
    } finally {
      fuera.remove();
    }
  });

  it('F3: al cancelar, el foco vuelve al botón que la abrió', async () => {
    pinta(partida({ participants: [yo, ocupado] }));
    desplegar();
    const suBoton = liberarDe();
    suBoton.focus();
    fireEvent.click(suBoton);
    fireEvent.click(
      within(confirmar()).getByRole('button', {
        name: 'organiser.confirm.cancel',
      }),
    );
    await waitFor(() => expect(suBoton).toHaveFocus());
  });

  it('F4: avisa de si hay una confirmación abierta (para las discrepancias)', async () => {
    const aviso = vi.fn();
    render(
      <HuecosDeLaPartida
        quickMatch={partida({ participants: [yo, ocupado] })}
        courseName="El Saler"
        refetch={refetch}
        ahora={AHORA}
        alCambiarLaConfirmacion={aviso}
      />,
    );
    desplegar();
    fireEvent.click(liberarDe());
    await waitFor(() => expect(aviso).toHaveBeenLastCalledWith(true));
    fireEvent.click(
      within(confirmar()).getByRole('button', {
        name: 'organiser.confirm.cancel',
      }),
    );
    await waitFor(() => expect(aviso).toHaveBeenLastCalledWith(false));
  });

  it('F5: también con «Sacar otro» abierto', async () => {
    const aviso = vi.fn();
    render(
      <HuecosDeLaPartida
        quickMatch={partida()}
        courseName="El Saler"
        refetch={refetch}
        ahora={AHORA}
        alCambiarLaConfirmacion={aviso}
      />,
    );
    desplegar();
    await compartirVisible();
    fireEvent.click(screen.getByRole('button', { name: 'organiser.rotate' }));
    await waitFor(() => expect(aviso).toHaveBeenLastCalledWith(true));
  });

  it('Q7: fuera de plazo, el aviso dentro y sin releer', async () => {
    casos.release.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 409,
        errorCode: 'SLOT_CLAIM_WINDOW_CLOSED',
      }),
    );
    pinta(partida({ participants: [yo, ocupado] }));
    desplegar();
    fireEvent.click(liberarDe());
    confirmarLiberar();
    expect(await within(confirmar()).findByRole('alert')).toHaveTextContent(
      'organiser.slots.errors.windowClosed',
    );
    expect(refetch).not.toHaveBeenCalled();
  });

  it('Q8: ya no estaba ocupado: se cierra y se relee, sin error', async () => {
    casos.release.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 409,
        errorCode: 'SLOT_NOT_CLAIMED',
      }),
    );
    pinta(partida({ participants: [yo, ocupado] }));
    desplegar();
    fireEvent.click(liberarDe());
    confirmarLiberar();
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(
      screen.queryByTestId('liberar-hueco-confirmar'),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('Q9: pendiente, poner equipo a quien entró sin él', async () => {
    casos.team.mockResolvedValue(undefined);
    pinta(partida({ status: 'PENDING', participants: [yo, sinEquipo] }));
    expect(plegable()).toHaveTextContent('organiser.slots.noTeamSummary|1');
    desplegar();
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
    desplegar();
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
    desplegar();
    fireEvent.click(await compartirVisible());
    expect(compartir.compartirEnlace).toHaveBeenCalledWith({
      texto: mensaje,
      url: 'https://x/i/uno',
    });
  });

  it('Q15: se ocupa el último hueco con «Sacar otro» abierto', async () => {
    const { rerender } = pinta(partida());
    desplegar();
    await compartirVisible();
    fireEvent.click(screen.getByRole('button', { name: 'organiser.rotate' }));
    const lleno = partida({ participants: [yo, ocupado] });
    rerender(
      <HuecosDeLaPartida
        quickMatch={{ ...lleno, participants: [yo] }}
        courseName="El Saler"
        refetch={refetch}
        ahora={AHORA}
      />,
    );
    const modal = screen.getByTestId('invitar-por-whatsapp-confirmar');
    fireEvent.click(
      within(modal).getByRole('button', { name: 'organiser.confirm.cancel' }),
    );
    await waitFor(() =>
      expect(screen.queryByTestId('huecos-de-la-partida')).toBeNull(),
    );
  });

  it('Q16: se libera en otro sitio con «Liberar» abierto', async () => {
    const { rerender } = pinta(partida({ participants: [yo, ocupado] }));
    desplegar();
    fireEvent.click(liberarDe());
    rerender(
      <HuecosDeLaPartida
        quickMatch={partida({ participants: [yo] })}
        courseName="El Saler"
        refetch={refetch}
        ahora={AHORA}
      />,
    );
    expect(confirmar()).toBeInTheDocument();
    fireEvent.click(
      within(confirmar()).getByRole('button', {
        name: 'organiser.confirm.cancel',
      }),
    );
    await waitFor(() =>
      expect(screen.queryByTestId('huecos-de-la-partida')).toBeNull(),
    );
  });

  it('E1: dos equipos en vuelo: acabar uno no reactiva el otro', async () => {
    const luis = {
      ...sinEquipo,
      participantId: 'u5',
      userId: 'u5',
      name: 'Luis',
    };
    const fin = {};
    casos.team.mockImplementation(
      (_q, pid) =>
        new Promise((r) => {
          fin[pid] = r;
        }),
    );
    pinta(partida({ status: 'PENDING', participants: [yo, sinEquipo, luis] }));
    desplegar();
    const de = (nombre, equipo) =>
      screen.getByRole('button', {
        name: `organiser.slots.teamAria|${nombre}|organiser.slots.team${equipo}`,
      });
    fireEvent.click(de('Eva', 'A'));
    fireEvent.click(de('Luis', 'B'));
    expect(de('Eva', 'B')).toBeDisabled();
    expect(de('Luis', 'A')).toBeDisabled();
    await act(async () => fin.u5());
    expect(de('Luis', 'A')).not.toBeDisabled();
    expect(de('Eva', 'B')).toBeDisabled();
  });

  it('K1: pendiente sin huecos, el enlace se pide al desplegar', async () => {
    pinta(partida({ status: 'PENDING', participants: [yo] }));
    await act(async () => {});
    expect(casos.getMine).not.toHaveBeenCalled();
    desplegar();
    await compartirVisible();
    expect(casos.getMine).toHaveBeenCalledTimes(1);
    desplegar();
    desplegar();
    expect(casos.getMine).toHaveBeenCalledTimes(1);
  });

  it('K2: con huecos libres se pide al entrar, una vez aunque se relea', async () => {
    const { rerender } = pinta(partida());
    await waitFor(() => expect(casos.getMine).toHaveBeenCalledTimes(1));
    for (let i = 0; i < 3; i += 1)
      rerender(
        <HuecosDeLaPartida
          quickMatch={partida({ participants: [{ ...yo }, { ...libre }] })}
          courseName="El Saler"
          refetch={refetch}
          ahora={new Date(AHORA)}
        />,
      );
    await act(async () => {});
    expect(casos.getMine).toHaveBeenCalledTimes(1);
  });

  it('K3: se ocupa el hueco y se libera: el enlace no se vuelve a pedir', async () => {
    const otra = (participants) => (
      <HuecosDeLaPartida
        quickMatch={partida({ participants })}
        courseName="El Saler"
        refetch={refetch}
        ahora={AHORA}
      />
    );
    const { rerender } = pinta(partida());
    await waitFor(() => expect(casos.getMine).toHaveBeenCalledTimes(1));
    rerender(otra([yo, ocupado]));
    rerender(otra([yo, libre]));
    await act(async () => {});
    expect(casos.getMine).toHaveBeenCalledTimes(1);
    desplegar();
    await compartirVisible();
  });

  it('X1: accesible', async () => {
    const { container } = pinta(
      partida({
        status: 'PENDING',
        participants: [yo, libre, ocupado, sinEquipo],
      }),
    );
    expect(await violacionesDeAccesibilidad(container)).toEqual([]);
    desplegar();
    await compartirVisible();
    expect(await violacionesDeAccesibilidad(container)).toEqual([]);
  });
});
