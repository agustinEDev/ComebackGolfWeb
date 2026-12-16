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
const sesion = vi.hoisted(() => ({
  user: { id: 'u1', email: 'yo@x.es' },
  refetch: vi.fn(),
}));
vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ ...sesion, loading: false }),
}));
vi.mock('../../hooks/useReenvioDeVerificacion', () => ({
  useReenvioDeVerificacion: () => ({
    reenviar: vi.fn(),
    enviando: false,
    mensaje: null,
    esError: false,
  }),
}));
vi.mock('../../utils/toast', () => ({
  default: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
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
  approval: vi.fn(),
  personal: vi.fn(),
}));
vi.mock('../../composition/enlacesDeInvitacion', () => ({
  getMyInviteLinkUseCase: { execute: (...a) => casos.getMine(...a) },
  rotateInviteLinkUseCase: { execute: vi.fn() },
  setInviteLinkApprovalUseCase: { execute: (...a) => casos.approval(...a) },
  sendPersonalInvitationUseCase: { execute: (...a) => casos.personal(...a) },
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
    expect(casos.getMine).toHaveBeenCalledWith('COMPETITION', 'c1');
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

  // R11 (ADR-067): las dos opciones, a alguien por WhatsApp y el de grupo
  describe('invitar a alguien por WhatsApp', () => {
    const escribe = (nombre) =>
      fireEvent.change(screen.getByLabelText('organiser.personal.nameLabel'), {
        target: { value: nombre },
      });
    const crea = () =>
      fireEvent.click(
        screen.getByRole('button', { name: 'organiser.personal.create' }),
      );

    it('T10: las dos opciones, con el título de grupo en el de siempre', async () => {
      pinta();
      expect(
        screen.getByRole('heading', { name: 'organiser.personal.title' }),
      ).toBeInTheDocument();
      expect(
        await screen.findByRole('heading', { name: 'organiser.groupTitle' }),
      ).toBeInTheDocument();
    });

    it('T11: con su nombre crea la invitación, pide SU enlace y lo manda por WhatsApp', async () => {
      casos.personal.mockResolvedValue({ id: 'i9', inviteeName: 'Juan' });
      casos.getMine.mockImplementation((_k, _id, personalFor) =>
        Promise.resolve(
          personalFor
            ? enlace({ id: 'l9', url: 'https://x/i/juan', personalFor })
            : enlace(),
        ),
      );
      pinta();
      escribe('  Juan  ');
      crea();
      await waitFor(() =>
        expect(casos.personal).toHaveBeenCalledWith('c1', 'Juan'),
      );
      const enviar = await screen.findByRole('button', {
        name: 'organiser.slots.sendAria|Juan',
      });
      expect(casos.getMine).toHaveBeenCalledWith('COMPETITION', 'c1', 'i9');
      fireEvent.click(enviar);
      // La hoja de compartir con el mensaje y el enlace: el contacto, en WhatsApp
      expect(compartir.compartirEnlace).toHaveBeenCalledWith({
        texto: 'organiser.personal.messageCompetition|Juan',
        url: 'https://x/i/juan',
      });
      // En un torneo no se saca otro enlace de una invitación
      expect(
        screen.queryByRole('button', {
          name: 'organiser.slots.rotateAria|Juan',
        }),
      ).toBeNull();
      expect(screen.getByLabelText('organiser.personal.nameLabel')).toHaveValue(
        '',
      );
    });

    it('T12: sin nombre no se crea nada', async () => {
      pinta();
      escribe('   ');
      crea();
      expect(
        await screen.findByText('organiser.personal.errors.name'),
      ).toBeInTheDocument();
      expect(casos.personal).not.toHaveBeenCalled();
    });

    it('T13: si falla al crearla, lo dice (sin red, el suyo)', async () => {
      casos.personal.mockRejectedValueOnce(
        Object.assign(new Error('x'), { status: 409 }),
      );
      pinta();
      escribe('Juan');
      crea();
      expect(
        await screen.findByText('organiser.errors.generic'),
      ).toBeInTheDocument();
      casos.personal.mockRejectedValueOnce(
        Object.assign(new TypeError('Failed to fetch'), { sinConexion: true }),
      );
      crea();
      expect(
        await screen.findByText('organiser.errors.offline'),
      ).toBeInTheDocument();
    });

    it('T14: de la agenda, solo el nombre: el envío no lleva teléfono', async () => {
      globalThis.navigator.contacts = {
        select: vi
          .fn()
          .mockResolvedValue([
            { name: ['Juan Pérez'], tel: ['+34 600 11 22 33'] },
          ]),
      };
      const abre = vi.spyOn(globalThis, 'open').mockReturnValue(null);
      try {
        casos.personal.mockResolvedValue({
          id: 'i9',
          inviteeName: 'Juan Pérez',
        });
        pinta();
        fireEvent.click(
          screen.getByRole('button', {
            name: 'organiser.personal.pickContact',
          }),
        );
        await waitFor(() =>
          expect(
            screen.getByLabelText('organiser.personal.nameLabel'),
          ).toHaveValue('Juan Pérez'),
        );
        expect(globalThis.navigator.contacts.select).toHaveBeenCalledWith(
          ['name'],
          { multiple: false },
        );
        crea();
        fireEvent.click(
          await screen.findByRole('button', {
            name: 'organiser.slots.sendAria|Juan Pérez',
          }),
        );
        expect(compartir.compartirEnlace.mock.calls[0][0]).toEqual({
          texto: 'organiser.personal.messageCompetition|Juan Pérez',
          url: expect.any(String),
        });
        expect(abre).not.toHaveBeenCalled();
      } finally {
        abre.mockRestore();
        delete globalThis.navigator.contacts;
      }
    });

    it('T16: sin el correo verificado, su aviso con «reenviar», sin fallo que reintentar', async () => {
      casos.personal.mockRejectedValueOnce(
        Object.assign(new Error('x'), {
          status: 403,
          errorCode: 'EMAIL_NOT_VERIFIED',
        }),
      );
      pinta();
      escribe('Juan');
      crea();
      expect(
        await screen.findByTestId('aviso-verificar-para-llegar-a-otros'),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'emailVerification.resend' }),
      ).toBeInTheDocument();
      expect(screen.queryByText('organiser.errors.generic')).toBeNull();
      expect(
        screen.queryByRole('button', { name: 'organiser.retry' }),
      ).toBeNull();
    });

    it('T16b: con la copia sin verificar, se pregunta antes; si sigue sin verificar, el aviso y no se crea', async () => {
      sesion.user = { id: 'u1', email: 'yo@x.es', email_verified: false };
      sesion.refetch.mockResolvedValueOnce({ id: 'u1', email_verified: false });
      try {
        pinta();
        escribe('Juan');
        crea();
        expect(
          await screen.findByTestId('aviso-verificar-para-llegar-a-otros'),
        ).toBeInTheDocument();
        expect(sesion.refetch).toHaveBeenCalled();
        expect(casos.personal).not.toHaveBeenCalled();
        // Ya verificado (desde el correo): se crea
        sesion.refetch.mockResolvedValueOnce({
          id: 'u1',
          email_verified: true,
        });
        casos.personal.mockResolvedValueOnce({ id: 'i9', inviteeName: 'Juan' });
        crea();
        await waitFor(() =>
          expect(casos.personal).toHaveBeenCalledWith('c1', 'Juan'),
        );
      } finally {
        sesion.user = { id: 'u1', email: 'yo@x.es' };
      }
    });

    it('T18: con el freno de invitaciones (429), la misma frase que por correo', async () => {
      casos.personal.mockRejectedValueOnce(
        Object.assign(new Error('x'), {
          status: 429,
          errorCode: 'INVITATION_RATE_LIMIT',
          data: { limit: 4 },
        }),
      );
      pinta();
      escribe('Juan');
      crea();
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'errors.rateLimited:4',
      );
    });

    it('T19: el freno sin el número: el aviso genérico del envío', async () => {
      casos.personal.mockRejectedValueOnce(
        Object.assign(new Error('x'), {
          status: 429,
          errorCode: 'INVITATION_RATE_LIMIT',
        }),
      );
      pinta();
      escribe('Juan');
      crea();
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'errors.failedToSend',
      );
    });

    it('T17: mientras se crea, ni el nombre ni la agenda cambian', async () => {
      globalThis.navigator.contacts = { select: vi.fn() };
      let suelta;
      casos.personal.mockReturnValueOnce(
        new Promise((r) => {
          suelta = r;
        }),
      );
      try {
        pinta();
        escribe('Juan');
        crea();
        expect(
          screen.getByLabelText('organiser.personal.nameLabel'),
        ).toBeDisabled();
        expect(
          screen.getByRole('button', {
            name: 'organiser.personal.pickContact',
          }),
        ).toBeDisabled();
        await act(async () => {
          suelta({ id: 'i9', inviteeName: 'Juan' });
        });
        expect(
          screen.getByLabelText('organiser.personal.nameLabel'),
        ).toBeEnabled();
      } finally {
        delete globalThis.navigator.contacts;
      }
    });

    it('T15: quien no es el creador no ve ninguna de las dos', () => {
      const { container } = pinta({ isCreator: false });
      expect(container).toBeEmptyDOMElement();
    });
  });
});
