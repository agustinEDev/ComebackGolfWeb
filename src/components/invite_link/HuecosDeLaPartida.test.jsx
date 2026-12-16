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
 * Quien entró por WhatsApp en la partida rápida, para su creador (ADR-067),
 * plegado bajo la cabecera. Invitar y enviar los enlaces es del asistente.
 *
 *   #   | situación                                     | qué se ve / qué pasa
 *   ----|-----------------------------------------------|-----------------------------------
 *   P1  | invitados por WhatsApp aún sin entrar         | nada
 *   P2  | uno ya entró                                  | plegado «1 ya ha entrado»; despliega
 *   Q2  | sin nadie                                     | nada
 *   Q3  | terminada hace más de 48 h                    | nada
 *   Q5  | uno ya entró                                  | «X entró como Y» y «Liberar»
 *   Q6  | liberar, confirmado                           | release; «liberado»; se relee
 *   Q7  | liberar fuera de plazo (409)                  | su aviso en el modal; no se relee
 *   Q8  | liberar uno que ya no estaba ocupado          | se cierra, se relee, sin error
 *   Q9  | pendiente, alguien sin equipo                 | «Sin equipo» y A / B
 *   Q10 | en juego, alguien sin equipo                  | sin la sección de equipos
 *   Q11 | poner equipo falla sin red                    | aviso flotante de sin conexión
 *   Q16 | se libera en otro sitio con «Liberar» abierto | el modal sigue hasta que se cierra
 *   N1  | liberado: su enlace estaba usado              | se saca otro ANTES del toque; «Enviar
 *       |                                               | otro enlace» abre la hoja sin teléfono
 *   N2  | el vivo no estaba usado                       | ese mismo, sin sacar otro
 *   N3  | no se puede preparar                          | su aviso y «Reintentar»
 *   N4  | la hoja falla                                 | «Abrir WhatsApp» con el enlace nuevo
 *   N5  | alguien vuelve a ocupar el sitio              | su fila de enlace nuevo se va
 *   F1-F4 | el foco y el aviso de confirmación abierta  |
 *   E1  | dos equipos en vuelo; acaba el segundo        | el primero sigue desactivado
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
vi.mock('../../utils/compartirEnlace', async () => ({
  ...(await vi.importActual('../../utils/compartirEnlace')),
  ...compartir,
}));

const casos = vi.hoisted(() => ({
  getMine: vi.fn(),
  fresco: vi.fn(),
  rotate: vi.fn(),
  release: vi.fn(),
  team: vi.fn(),
}));
vi.mock('../../composition/enlacesDeInvitacion', () => ({
  getMyInviteLinkUseCase: { execute: (...a) => casos.getMine(...a) },
  // Sin lo guardado: aquí, el mismo `getMine`, y se apunta que fue fresco
  getFreshMyInviteLinkUseCase: {
    execute: (...a) => {
      casos.fresco(...a);
      return casos.getMine(...a);
    },
  },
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
  // El id de su sitio: el que vuelve a quedar libre
  slotId: 'g-pedro',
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
const pinta = (qm) =>
  render(<HuecosDeLaPartida quickMatch={qm} refetch={refetch} ahora={AHORA} />);

const confirmar = () => screen.getByTestId('liberar-hueco-confirmar');

const plegable = () => screen.getByTestId('huecos-de-la-partida-plegable');
const desplegar = () => fireEvent.click(plegable());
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

  it('P1: invitados por WhatsApp que aún no han entrado: nada (se invita en el asistente)', () => {
    const { container } = pinta(partida());
    expect(container).toBeEmptyDOMElement();
  });

  it('P2: uno ya entró: plegado «1 ya ha entrado»; tocar despliega y pliega', () => {
    pinta(partida({ participants: [yo, libre, ocupado] }));
    expect(plegable()).toHaveAttribute('aria-expanded', 'false');
    expect(plegable()).toHaveTextContent('organiser.slots.claimedSummary|1');
    desplegar();
    expect(plegable()).toHaveAttribute('aria-expanded', 'true');
    expect(liberarDe()).toBeVisible();
    desplegar();
    expect(plegable()).toHaveAttribute('aria-expanded', 'false');
    expect(casos.getMine).not.toHaveBeenCalled();
    expect(screen.queryByText(/organiser\.slots\.send/)).toBeNull();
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
      // Lo anotado se queda en SU sitio (Pedro G.), no se lo lleva Pedro Gil
      within(confirmar()).getByText(
        'organiser.slots.confirmBody|Pedro Gil|Pedro G.',
      ),
    ).toBeInTheDocument();
    confirmarLiberar();
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('organiser.slots.released'),
    );
    expect(casos.release).toHaveBeenCalledWith('q1', 'u3', 'g-pedro');
    expect(refetch).toHaveBeenCalled();
    expect(
      screen.queryByTestId('liberar-hueco-confirmar'),
    ).not.toBeInTheDocument();
  });

  it('F1: liberado y quitada su fila, el foco va a la línea de plegar', async () => {
    casos.release.mockResolvedValue(undefined);
    const otro = {
      ...ocupado,
      participantId: 'u5',
      userId: 'u5',
      name: 'Ana Ruiz',
      slotName: 'Ana R.',
    };
    const { rerender } = pinta(
      partida({ participants: [yo, libre, ocupado, otro] }),
    );
    desplegar();
    const suBoton = screen.getByRole('button', {
      name: 'organiser.slots.releaseAria|Pedro G.',
    });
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
        quickMatch={partida({ participants: [yo, libre, otro] })}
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

  it('Q16: se libera en otro sitio con «Liberar» abierto', async () => {
    const { rerender } = pinta(partida({ participants: [yo, ocupado] }));
    desplegar();
    fireEvent.click(liberarDe());
    rerender(
      <HuecosDeLaPartida
        quickMatch={partida({ participants: [yo] })}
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

  it('X1: accesible', async () => {
    const { container } = pinta(
      partida({
        status: 'PENDING',
        participants: [yo, libre, ocupado, sinEquipo],
      }),
    );
    expect(await violacionesDeAccesibilidad(container)).toEqual([]);
    desplegar();
    expect(await violacionesDeAccesibilidad(container)).toEqual([]);
  });

  // «Enviar otro enlace» tras liberar (ADR-067: el creador libera y saca otro)
  describe('N: otro enlace para el sitio liberado', () => {
    const enPlazo = {
      status: 'COMPLETED',
      finishedAt: '2026-12-10T10:00:00Z',
      slotsClaimableUntil: '2026-12-12T10:00:00Z',
    };
    const liberado = { ...libre, participantId: 'g-pedro', name: 'Pedro G.' };
    const pintaConCampo = (qm) =>
      render(
        <HuecosDeLaPartida
          quickMatch={qm}
          refetch={refetch}
          ahora={AHORA}
          courseName="Abama"
        />,
      );
    // Libera a Pedro y la relectura ya lo trae libre
    const liberaAPedro = async () => {
      casos.release.mockResolvedValue(undefined);
      const vista = pintaConCampo(
        partida({ ...enPlazo, participants: [yo, ocupado] }),
      );
      desplegar();
      expect(
        screen.queryByRole('button', { name: /organiser\.slots\.sendNewAria/ }),
      ).toBeNull();
      fireEvent.click(liberarDe());
      confirmarLiberar();
      await waitFor(() => expect(refetch).toHaveBeenCalled());
      vista.rerender(
        <HuecosDeLaPartida
          quickMatch={partida({ ...enPlazo, participants: [yo, liberado] })}
          refetch={refetch}
          ahora={AHORA}
          courseName="Abama"
        />,
      );
      return vista;
    };
    const enviarOtro = () =>
      screen.getByRole('button', {
        name: 'organiser.slots.sendNewAria|Pedro G.',
      });

    it('N1: su enlace usado: se saca otro antes del toque, y se envía sin teléfono', async () => {
      casos.getMine.mockResolvedValue({
        id: 'l1',
        url: 'https://x/i/usado',
        usedAt: '2026-12-10T09:00:00Z',
      });
      casos.rotate.mockResolvedValue({ id: 'l2', url: 'https://x/i/nuevo' });
      const abre = vi.spyOn(globalThis, 'open').mockReturnValue(null);
      try {
        await liberaAPedro();
        expect(
          screen.getByText('organiser.slots.releasedRow|Pedro G.'),
        ).toBeInTheDocument();
        await waitFor(() => expect(enviarOtro()).toBeEnabled());
        expect(enviarOtro()).toHaveTextContent('organiser.slots.sendNew');
        // El enlace de su SITIO, no de la cuenta de quien lo ocupó
        expect(casos.getMine).toHaveBeenCalledWith(
          'QUICK_MATCH',
          'q1',
          'g-pedro',
        );
        expect(casos.rotate).toHaveBeenCalledWith('l1');
        expect(compartir.compartirEnlace).not.toHaveBeenCalled();
        fireEvent.click(enviarOtro());
        expect(compartir.compartirEnlace).toHaveBeenCalledWith({
          texto: expect.stringContaining('Pedro G.'),
          url: 'https://x/i/nuevo',
        });
        expect(compartir.compartirEnlace.mock.calls[0][0].texto).toContain(
          'Abama',
        );
        expect(abre).not.toHaveBeenCalled();
      } finally {
        abre.mockRestore();
      }
    });

    it('N2: si el vivo no estaba usado, ese mismo', async () => {
      casos.getMine.mockResolvedValue({ id: 'l1', url: 'https://x/i/vivo' });
      await liberaAPedro();
      await waitFor(() => expect(enviarOtro()).toBeEnabled());
      expect(casos.rotate).not.toHaveBeenCalled();
      fireEvent.click(enviarOtro());
      expect(compartir.compartirEnlace.mock.calls[0][0].url).toBe(
        'https://x/i/vivo',
      );
    });

    it('N3: si no se puede preparar, su aviso y «Reintentar»', async () => {
      casos.getMine.mockResolvedValue({
        id: 'l1',
        url: 'u',
        usedAt: '2026-12-10T09:00:00Z',
      });
      casos.rotate
        .mockRejectedValueOnce(new Error('x'))
        .mockResolvedValue({ id: 'l2', url: 'https://x/i/nuevo' });
      await liberaAPedro();
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'organiser.errors.generic',
      );
      fireEvent.click(screen.getByRole('button', { name: 'organiser.retry' }));
      await waitFor(() => expect(enviarOtro()).toBeEnabled());
      expect(casos.rotate).toHaveBeenCalledTimes(2);
    });

    it('N4: si la hoja falla, «Abrir WhatsApp» con el enlace nuevo', async () => {
      casos.getMine.mockResolvedValue({
        id: 'l1',
        url: 'u',
        usedAt: '2026-12-10T09:00:00Z',
      });
      casos.rotate.mockResolvedValue({ id: 'l2', url: 'https://x/i/nuevo' });
      compartir.compartirEnlace.mockResolvedValueOnce('fallo');
      const abre = vi.spyOn(globalThis, 'open').mockReturnValue(null);
      try {
        await liberaAPedro();
        await waitFor(() => expect(enviarOtro()).toBeEnabled());
        fireEvent.click(enviarOtro());
        fireEvent.click(
          await screen.findByRole('button', {
            name: 'organiser.openWhatsApp',
          }),
        );
        expect(abre).toHaveBeenCalledWith(
          expect.stringMatching(/^https:\/\/wa\.me\/\?text=.*nuevo/),
          '_blank',
          'noopener,noreferrer',
        );
      } finally {
        abre.mockRestore();
      }
    });

    it('N5: si alguien vuelve a ocupar el sitio, su fila se va', async () => {
      casos.getMine.mockResolvedValue({ id: 'l1', url: 'https://x/i/vivo' });
      const vista = await liberaAPedro();
      await waitFor(() => expect(enviarOtro()).toBeEnabled());
      vista.rerender(
        <HuecosDeLaPartida
          quickMatch={partida({ ...enPlazo, participants: [yo, ocupado] })}
          refetch={refetch}
          ahora={AHORA}
          courseName="Abama"
        />,
      );
      expect(
        screen.queryByRole('button', { name: /organiser\.slots\.sendNewAria/ }),
      ).toBeNull();
    });

    it('N6: sin el id de su sitio (una API anterior) no se ofrece: no se pide el de su cuenta', async () => {
      casos.release.mockResolvedValue(undefined);
      const sinSitio = { ...ocupado, slotId: null };
      const vista = pintaConCampo(
        partida({ ...enPlazo, participants: [yo, sinSitio] }),
      );
      desplegar();
      fireEvent.click(liberarDe());
      confirmarLiberar();
      await waitFor(() => expect(refetch).toHaveBeenCalled());
      // La relectura ya lo trae libre
      vista.rerender(
        <HuecosDeLaPartida
          quickMatch={partida({ ...enPlazo, participants: [yo, liberado] })}
          refetch={refetch}
          ahora={AHORA}
          courseName="Abama"
        />,
      );
      await act(async () => {});
      expect(casos.getMine).not.toHaveBeenCalled();
      expect(
        screen.queryByRole('button', { name: /organiser\.slots\.sendNewAria/ }),
      ).toBeNull();
    });

    // Los liberados vienen de la partida (`released`): siguen tras recargar
    const liberadoDeLaPartida = {
      participantId: 'g-pedro',
      name: 'Pedro G.',
      isGuest: true,
      released: true,
    };

    it('N7: un sitio liberado en la partida (tras recargar): «Enviar otro enlace» con el id de su sitio', async () => {
      casos.getMine.mockResolvedValue({
        id: 'l1',
        url: 'https://x/i/usado',
        usedAt: '2026-12-10T09:00:00Z',
      });
      casos.rotate.mockResolvedValue({ id: 'l2', url: 'https://x/i/nuevo' });
      pintaConCampo(
        partida({ ...enPlazo, participants: [yo, liberadoDeLaPartida] }),
      );
      expect(plegable()).toHaveTextContent('organiser.slots.releasedSummary|1');
      desplegar();
      expect(
        screen.getByText('organiser.slots.releasedRow|Pedro G.'),
      ).toBeInTheDocument();
      await waitFor(() => expect(enviarOtro()).toBeEnabled());
      expect(casos.getMine).toHaveBeenCalledWith(
        'QUICK_MATCH',
        'q1',
        'g-pedro',
      );
      expect(casos.rotate).toHaveBeenCalledWith('l1');
    });

    it('N8: liberado en esta visita y ya en la partida: una sola fila', async () => {
      casos.getMine.mockResolvedValue({ id: 'l1', url: 'https://x/i/vivo' });
      const vista = await liberaAPedro();
      vista.rerender(
        <HuecosDeLaPartida
          quickMatch={partida({
            ...enPlazo,
            participants: [yo, liberadoDeLaPartida],
          })}
          refetch={refetch}
          ahora={AHORA}
          courseName="Abama"
        />,
      );
      await waitFor(() => expect(enviarOtro()).toBeEnabled());
      expect(
        screen.getAllByRole('button', {
          name: /organiser\.slots\.sendNewAria/,
        }),
      ).toHaveLength(1);
      expect(plegable()).toHaveTextContent('organiser.slots.releasedSummary|1');
    });

    it('N9: vuelto a ocupar, la partida ya no lo trae liberado: su fila se va', () => {
      const { rerender } = pintaConCampo(
        partida({ ...enPlazo, participants: [yo, liberadoDeLaPartida] }),
      );
      desplegar();
      expect(
        screen.getByText('organiser.slots.releasedRow|Pedro G.'),
      ).toBeInTheDocument();
      rerender(
        <HuecosDeLaPartida
          quickMatch={partida({ ...enPlazo, participants: [yo, ocupado] })}
          refetch={refetch}
          ahora={AHORA}
          courseName="Abama"
        />,
      );
      expect(
        screen.queryByText('organiser.slots.releasedRow|Pedro G.'),
      ).toBeNull();
    });

    it('N10: fuera de plazo, aunque la partida lo traiga, no se ofrece', () => {
      const { container } = pintaConCampo(
        partida({
          status: 'COMPLETED',
          finishedAt: '2026-12-01T10:00:00Z',
          slotsClaimableUntil: '2026-12-03T10:00:00Z',
          participants: [yo, liberadoDeLaPartida],
        }),
      );
      expect(container).toBeEmptyDOMElement();
    });

    // Revisiones (16 dic): pedir el enlace solo cuando quien crea lo pide
    it('N11: con el panel plegado ni se pide ni se saca otro; al desplegarlo, sí', async () => {
      casos.getMine.mockResolvedValue({
        id: 'l1',
        url: 'u',
        usedAt: '2026-12-10T09:00:00Z',
      });
      casos.rotate.mockResolvedValue({ id: 'l2', url: 'https://x/i/nuevo' });
      pintaConCampo(
        partida({ ...enPlazo, participants: [yo, liberadoDeLaPartida] }),
      );
      await act(async () => {});
      expect(casos.getMine).not.toHaveBeenCalled();
      expect(casos.rotate).not.toHaveBeenCalled();
      desplegar();
      await waitFor(() => expect(enviarOtro()).toBeEnabled());
      expect(casos.getMine).toHaveBeenCalledTimes(1);
      expect(casos.rotate).toHaveBeenCalledTimes(1);
    });

    it('N12: sin conexión no se pide: lo dice, y se pide al volver la red', async () => {
      casos.getMine.mockResolvedValue({ id: 'l1', url: 'https://x/i/vivo' });
      const enLinea = vi.spyOn(globalThis.navigator, 'onLine', 'get');
      enLinea.mockReturnValue(false);
      try {
        pintaConCampo(
          partida({ ...enPlazo, participants: [yo, liberadoDeLaPartida] }),
        );
        desplegar();
        await act(async () => {});
        expect(casos.getMine).not.toHaveBeenCalled();
        expect(
          screen.getByText('organiser.slots.errors.offline'),
        ).toBeInTheDocument();
        enLinea.mockReturnValue(true);
        await act(async () => {
          globalThis.dispatchEvent(new globalThis.Event('online'));
        });
        await waitFor(() => expect(enviarOtro()).toBeEnabled());
        expect(screen.queryByText('organiser.slots.errors.offline')).toBeNull();
      } finally {
        enLinea.mockRestore();
      }
    });

    it('N13: con una API que trae el campo, lo liberado en esta visita no cuenta si la relectura no lo trae libre', async () => {
      casos.getMine.mockResolvedValue({ id: 'l1', url: 'https://x/i/vivo' });
      const vista = await liberaAPedro();
      // La relectura trae el campo, y el sitio ya no está libre (otro dato)
      vista.rerender(
        <HuecosDeLaPartida
          quickMatch={partida({
            ...enPlazo,
            participants: [
              { ...yo, released: false },
              { ...liberado, released: false },
            ],
          })}
          refetch={refetch}
          ahora={AHORA}
          courseName="Abama"
        />,
      );
      expect(
        screen.queryByRole('button', { name: /organiser\.slots\.sendNewAria/ }),
      ).toBeNull();
    });

    it('N14: con una API anterior (sin el campo), lo liberado en esta visita sigue', async () => {
      casos.getMine.mockResolvedValue({ id: 'l1', url: 'https://x/i/vivo' });
      await liberaAPedro();
      await waitFor(() => expect(enviarOtro()).toBeEnabled());
    });

    it('N15: en una partida cancelada, aunque la traiga liberada, nada', () => {
      const { container } = pintaConCampo(
        partida({
          status: 'CANCELLED',
          participants: [yo, liberadoDeLaPartida],
        }),
      );
      expect(container).toBeEmptyDOMElement();
    });

    it('N16: con alguien dentro y un sitio libre, el resumen dice las dos cosas; el título, el de dentro', () => {
      const otroLiberado = {
        ...liberadoDeLaPartida,
        participantId: 'g-ana',
        name: 'Ana R.',
      };
      pintaConCampo(
        partida({ ...enPlazo, participants: [yo, ocupado, otroLiberado] }),
      );
      expect(plegable()).toHaveTextContent(
        'organiser.slots.claimedSummary|1 · organiser.slots.releasedSummary|1',
      );
      desplegar();
      expect(
        screen.getByRole('heading', { name: 'organiser.slots.claimedTitle' }),
      ).toBeInTheDocument();
    });

    it('N17: solo sitios libres: su propio título, y la sección se llama así', () => {
      pintaConCampo(
        partida({ ...enPlazo, participants: [yo, liberadoDeLaPartida] }),
      );
      desplegar();
      expect(
        screen.getByRole('region', { name: 'organiser.slots.releasedTitle' }),
      ).toBeInTheDocument();
    });

    it('N18: liberado en la partida pero ya ocupado por alguien (relectura a medias): no se ofrece', () => {
      pintaConCampo(
        partida({
          ...enPlazo,
          participants: [yo, liberadoDeLaPartida, ocupado],
        }),
      );
      desplegar();
      expect(
        screen.queryByText('organiser.slots.releasedRow|Pedro G.'),
      ).toBeNull();
    });

    it('N19: «Liberar» sin el nombre del sitio: el texto sin repetir su nombre', async () => {
      pintaConCampo(
        partida({
          ...enPlazo,
          participants: [yo, { ...ocupado, slotName: null }],
        }),
      );
      desplegar();
      fireEvent.click(liberarDe());
      expect(
        within(confirmar()).getByText(
          'organiser.slots.confirmBodyOwnSpot|Pedro Gil',
        ),
      ).toBeInTheDocument();
    });

    // CodeRabbit (PR #179)
    it('N20: el de un sitio liberado se pide con su estado de ahora (sin lo guardado)', async () => {
      casos.getMine.mockResolvedValue({ id: 'l1', url: 'https://x/i/vivo' });
      pintaConCampo(
        partida({ ...enPlazo, participants: [yo, liberadoDeLaPartida] }),
      );
      desplegar();
      await waitFor(() => expect(enviarOtro()).toBeEnabled());
      expect(casos.fresco).toHaveBeenCalledWith('QUICK_MATCH', 'q1', 'g-pedro');
    });

    it('N21: plegado mientras se pedía, no se saca otro', async () => {
      let suelta;
      casos.getMine.mockReturnValueOnce(
        new Promise((r) => {
          suelta = r;
        }),
      );
      pintaConCampo(
        partida({ ...enPlazo, participants: [yo, liberadoDeLaPartida] }),
      );
      desplegar();
      await waitFor(() => expect(casos.getMine).toHaveBeenCalledTimes(1));
      desplegar();
      await act(async () => {
        suelta({ id: 'l1', url: 'u', usedAt: '2026-12-10T09:00:00Z' });
      });
      await act(async () => {});
      expect(casos.rotate).not.toHaveBeenCalled();
    });
  });
});
