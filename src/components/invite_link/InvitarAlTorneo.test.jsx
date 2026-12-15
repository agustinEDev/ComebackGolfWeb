import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  act,
  render,
  screen,
  fireEvent,
  waitFor,
} from '@testing-library/react';

/**
 * «Invitar por WhatsApp» en la ficha del torneo (W1, W2).
 *
 *   #   | situación                                  | qué se ve
 *   ----|--------------------------------------------|----------------------------------
 *   T1  | creador, abierto, privado                  | el panel del torneo, con su nombre
 *       |                                            | y el interruptor
 *   T2  | no es el creador                           | nada (ni se pide el enlace)
 *   T3  | borrador, cerrado, en juego, terminado     | nada
 *   T4  | público                                    | sin interruptor
 *   T5  | apagar: cuenta las pedidas por el enlace   | «quedan» con 2 de enlace y 1 no;
 *       | y relee la ficha si entró alguien          | relee
 *   T6  | encendido                                  | la pista de aprobar
 *   T7  | equipos formados o plazo vencido           | nada (ni se pide el enlace)
 *   T4b | visibilidad que no es PRIVATE              | sin interruptor
 *   T8  | el plazo vence con la ficha abierta        | el panel se va (se vuelve a mirar al
 *       |                                            | vencer)
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, o) =>
      o?.name
        ? `${clave}|${o.name}`
        : o?.count !== undefined
          ? `${clave}:${o.count}`
          : clave,
    i18n: { language: 'es' },
  }),
}));
vi.mock('../../utils/toast', () => ({
  default: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
const compartir = vi.hoisted(() => ({
  compartirEnlace: vi.fn().mockResolvedValue('compartido'),
  copiarEnlace: vi.fn(),
}));
vi.mock('../../utils/compartirEnlace', () => compartir);
const casos = vi.hoisted(() => ({ getMine: vi.fn(), approval: vi.fn() }));
vi.mock('../../composition/enlacesDeInvitacion', () => ({
  getMyInviteLinkUseCase: { execute: (...a) => casos.getMine(...a) },
  rotateInviteLinkUseCase: { execute: vi.fn() },
  setInviteLinkApprovalUseCase: { execute: (...a) => casos.approval(...a) },
}));

const { default: InvitarAlTorneo } = await import('./InvitarAlTorneo');

const torneo = (extra = {}) => ({
  id: 'c1',
  name: 'Copa de Invierno',
  status: 'ACTIVE',
  visibility: 'PRIVATE',
  ...extra,
});
const enlace = (extra = {}) => ({
  id: 'l1',
  url: 'https://x/i/uno',
  requiresApproval: false,
  approvedCount: 0,
  ...extra,
});
const releer = vi.fn();
const pinta = (props = {}) =>
  render(
    <InvitarAlTorneo
      competition={torneo()}
      isCreator
      enrollments={[]}
      alCambiarLasInscripciones={releer}
      {...props}
    />,
  );

describe('InvitarAlTorneo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    casos.getMine.mockResolvedValue(enlace());
  });

  it('T1: creador, abierto y privado', async () => {
    pinta();
    fireEvent.click(
      await screen.findByRole('button', { name: 'organiser.share' }),
    );
    expect(casos.getMine).toHaveBeenCalledWith('COMPETITION', 'c1', null);
    expect(compartir.compartirEnlace).toHaveBeenCalledWith({
      texto: 'organiser.message.COMPETITION|Copa de Invierno',
      url: 'https://x/i/uno',
    });
    expect(screen.getByRole('switch')).toBeInTheDocument();
    expect(screen.getByText('organiser.hint')).toBeInTheDocument();
  });

  it('T2: quien no lo creó no lo ve', () => {
    const { container } = pinta({ isCreator: false });
    expect(container).toBeEmptyDOMElement();
    expect(casos.getMine).not.toHaveBeenCalled();
  });

  it.each([['DRAFT'], ['CLOSED'], ['IN_PROGRESS'], ['COMPLETED']])(
    'T3: %s, nada',
    (status) => {
      const { container } = pinta({ competition: torneo({ status }) });
      expect(container).toBeEmptyDOMElement();
    },
  );

  it.each([
    ['equipos formados', { teamsAssigned: true }],
    [
      'plazo vencido',
      {
        enrollmentDeadlineApplies: true,
        enrollmentDeadline: '2020-01-01T12:00:00+01:00',
      },
    ],
  ])('T7: %s, nada (ni se pide el enlace)', (_, extra) => {
    const { container } = pinta({ competition: torneo(extra) });
    expect(container).toBeEmptyDOMElement();
    expect(casos.getMine).not.toHaveBeenCalled();
  });

  it.each([
    [
      'un plazo que no se aplica',
      {
        enrollmentDeadlineApplies: false,
        enrollmentDeadline: '2020-01-01T12:00:00+01:00',
      },
    ],
    [
      'un plazo por venir',
      {
        enrollmentDeadlineApplies: true,
        enrollmentDeadline: '2999-01-01T12:00:00+01:00',
      },
    ],
  ])('T7b: con %s, sí', async (_, extra) => {
    pinta({ competition: torneo(extra) });
    await screen.findByRole('button', { name: 'organiser.share' });
  });

  it('T8: si el plazo vence con la ficha abierta, el panel se va', async () => {
    vi.useFakeTimers({
      toFake: ['Date', 'setTimeout', 'clearTimeout'],
      shouldAdvanceTime: true,
    });
    try {
      const dentro = new Date(Date.now() + 5000).toISOString();
      pinta({
        competition: torneo({
          enrollmentDeadlineApplies: true,
          enrollmentDeadline: dentro,
        }),
      });
      await screen.findByRole('button', { name: 'organiser.share' });
      await act(() => vi.advanceTimersByTimeAsync(6000));
      expect(screen.queryByTestId('invitar-por-whatsapp')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([[undefined], ['OTRA']])(
    'T4b: visibilidad %p, sin interruptor',
    async (visibility) => {
      pinta({ competition: torneo({ visibility }) });
      await screen.findByRole('button', { name: 'organiser.share' });
      expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    },
  );

  it('T4: público, sin interruptor', async () => {
    pinta({ competition: torneo({ visibility: 'PUBLIC' }) });
    await screen.findByRole('button', { name: 'organiser.share' });
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('T5: apagar cuenta solo las pedidas por el enlace y relee', async () => {
    casos.getMine.mockResolvedValue(enlace({ requiresApproval: true }));
    casos.approval.mockResolvedValue(enlace({ approvedCount: 1 }));
    pinta({
      enrollments: [
        { id: 'e1', status: 'REQUESTED', joinedViaLink: true },
        { id: 'e2', status: 'REQUESTED', joinedViaLink: true },
        { id: 'e3', status: 'REQUESTED', joinedViaLink: false },
        { id: 'e4', status: 'APPROVED', joinedViaLink: true },
      ],
    });
    await screen.findByRole('button', { name: 'organiser.share' });
    fireEvent.click(screen.getByRole('switch'));
    const aviso = await screen.findByRole('status');
    expect(aviso).toHaveTextContent('organiser.approval.approved:1');
    expect(aviso).toHaveTextContent('organiser.approval.restPending');
    await waitFor(() => expect(releer).toHaveBeenCalled());
  });

  it('T5b: si no entra nadie, no relee', async () => {
    casos.getMine.mockResolvedValue(enlace({ requiresApproval: true }));
    casos.approval.mockResolvedValue(enlace({ approvedCount: 0 }));
    pinta({
      enrollments: [{ id: 'e1', status: 'REQUESTED', joinedViaLink: true }],
    });
    await screen.findByRole('button', { name: 'organiser.share' });
    fireEvent.click(screen.getByRole('switch'));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'organiser.approval.allPending',
    );
    expect(releer).not.toHaveBeenCalled();
  });

  it('T5c: las pedidas sin enlace no cuentan como pendientes', async () => {
    casos.getMine.mockResolvedValue(enlace({ requiresApproval: true }));
    casos.approval.mockResolvedValue(enlace({ approvedCount: 1 }));
    pinta({
      enrollments: [
        { id: 'e1', status: 'REQUESTED', joinedViaLink: true },
        { id: 'e2', status: 'REQUESTED', joinedViaLink: false },
      ],
    });
    await screen.findByRole('button', { name: 'organiser.share' });
    fireEvent.click(screen.getByRole('switch'));
    const aviso = await screen.findByRole('status');
    expect(aviso).toHaveTextContent('organiser.approval.approved:1');
    expect(aviso).not.toHaveTextContent('Pending');
  });

  it('T6: encendido, la pista de aprobar', async () => {
    casos.getMine.mockResolvedValue(enlace({ requiresApproval: true }));
    pinta();
    expect(
      await screen.findByText('organiser.hintApproval'),
    ).toBeInTheDocument();
  });
});
