import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  act,
  render,
  renderHook,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react';
import { violacionesDeAccesibilidad } from '../../pruebas/violacionesDeAccesibilidad';
import { InviteLinkError } from '../../domain/value_objects/InviteLink';

/**
 * «Invitar por WhatsApp» del creador (W1, W2; ADR-066).
 *
 *   #   | situación                                   | qué se ve / qué pasa
 *   ----|---------------------------------------------|-------------------------------------
 *   I1  | al montar                                   | «Preparando…»; pide su enlace; luego el
 *       |                                             | botón y el enlace escrito
 *   I2  | pedirlo falla (tope del día)                | su aviso y «Reintentar», que lo pide otra vez
 *   I3  | «Invitar por WhatsApp»                      | comparte el mensaje con el enlace
 *   I4  | «Copiar enlace», bien y mal                 | «Enlace copiado» / copiar a mano
 *   I5  | «Sacar otro» y confirmar                    | rotate con su id; se cierra; el nuevo
 *   I6  | sacar otro falla con el modal abierto       | el fallo dentro; el modal sigue
 *   I7  | se cierra con la petición en vuelo          | «Cerrar» y que sigue; luego el fallo, flotando
 *   I8  | sin «Anular» (decisión del 11 dic)           | no hay botón de anular
 *   I9  | Escape en la confirmación                   | se cierra sin hacer nada
 *   I10 | sin `conAprobacion`                         | sin interruptor
 *   I11 | la hoja de compartir falla                  | «Abrir WhatsApp», un botón que abre wa.me
 *       |                                             | en su toque (sin el token en atributos)
 *   I13 | el enlace escrito y la alternativa          | dentro de `sentry-block` (Replay)
 *   A10 | al apagarla, el vivo es otro                | lo enseña con el aviso de renovado
 *   I12 | pedirlo falla sin red                       | «Sin conexión»
 *   A7  | la aprobación de un enlace ya cambiado      | no pisa el nuevo
 *   A8  | dos aprobaciones que llegan al revés        | se queda la última pedida
 *   A9  | 409 REVOKED (anulado en otra pestaña)       | pide el vivo, lo enseña y lo dice
 *   A1  | encender «Aprobar cada entrada»             | approval(id, true); encendido
 *   A2  | apagar con 3 pedidas, entran 2              | «Han entrado 2» y «Las demás siguen
 *       |                                             | pendientes»; avisa con 2
 *   A3  | apagar con 2 pedidas, entran 2              | «Han entrado 2», sin «pendientes»
 *   A4  | apagar con 1 pedida, no entra ninguna       | «Las solicitudes siguen pendientes»
 *   A5  | apagar sin pedidas                          | nada que decir
 *   A6  | la API no lo admite                         | su aviso
 *   X1  | accesibilidad                               | axe, sin nada
 */

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, opciones) =>
      opciones?.count !== undefined ? `${clave}:${opciones.count}` : clave,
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
  compartirEnlace: vi.fn(),
  copiarEnlace: vi.fn(),
  direccionDeWhatsApp: vi.fn(),
}));
vi.mock('../../utils/compartirEnlace', () => compartir);

const casos = vi.hoisted(() => ({
  getMine: vi.fn(),
  rotate: vi.fn(),
  approval: vi.fn(),
}));
vi.mock('../../composition/enlacesDeInvitacion', () => ({
  getMyInviteLinkUseCase: { execute: (...a) => casos.getMine(...a) },
  rotateInviteLinkUseCase: { execute: (...a) => casos.rotate(...a) },
  setInviteLinkApprovalUseCase: { execute: (...a) => casos.approval(...a) },
}));

const { default: InvitarPorWhatsApp } = await import('./InvitarPorWhatsApp');
const { useEnlaceDelCreador } = await import('./useEnlaceDelCreador');

const enlace = (extra = {}) => ({
  id: 'l1',
  url: 'https://www.comebackgolf.com/i/uno',
  token: 'uno',
  requiresApproval: false,
  approvedCount: 0,
  ...extra,
});

const pinta = (props = {}) =>
  render(
    <InvitarPorWhatsApp
      targetKind="COMPETITION"
      targetId="c1"
      mensaje="Te invito a la Copa"
      pista="Entran directo"
      {...props}
    />,
  );

const boton = (nombre) => screen.getByRole('button', { name: nombre });
const listo = () => screen.findByRole('button', { name: 'organiser.share' });
const dialogo = () => screen.getByTestId('invitar-por-whatsapp-confirmar');
const interruptor = () => screen.getByRole('switch');

describe('InvitarPorWhatsApp', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    casos.getMine.mockResolvedValue(enlace());
    compartir.compartirEnlace.mockResolvedValue('compartido');
  });

  it('I1: pide su enlace al montar y lo enseña', async () => {
    pinta();
    expect(screen.getByRole('status')).toHaveTextContent('organiser.loading');
    await listo();
    expect(casos.getMine).toHaveBeenCalledWith('COMPETITION', 'c1', null);
    expect(
      screen.getByText('https://www.comebackgolf.com/i/uno'),
    ).toBeInTheDocument();
    expect(screen.getByText('Entran directo')).toBeInTheDocument();
  });

  it('I2: si falla, su aviso y reintentar', async () => {
    casos.getMine.mockRejectedValueOnce(new InviteLinkError('LIMIT_REACHED'));
    pinta();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'organiser.errors.LIMIT_REACHED',
    );
    fireEvent.click(boton('organiser.retry'));
    await listo();
    expect(casos.getMine).toHaveBeenCalledTimes(2);
  });

  it('I3: comparte el mensaje con el enlace', async () => {
    pinta();
    fireEvent.click(await listo());
    expect(compartir.compartirEnlace).toHaveBeenCalledWith({
      texto: 'Te invito a la Copa',
      url: 'https://www.comebackgolf.com/i/uno',
    });
  });

  it('I4: copiar, bien y mal', async () => {
    pinta();
    await listo();
    compartir.copiarEnlace.mockResolvedValueOnce(true);
    fireEvent.click(boton('organiser.copy'));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('organiser.copied'),
    );
    expect(compartir.copiarEnlace).toHaveBeenCalledWith(
      'https://www.comebackgolf.com/i/uno',
    );
    compartir.copiarEnlace.mockResolvedValueOnce(false);
    fireEvent.click(boton('organiser.copy'));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('organiser.copyFailed'),
    );
  });

  it('I5: sacar otro, confirmado, deja el nuevo', async () => {
    casos.rotate.mockResolvedValue(
      enlace({ id: 'l2', url: 'https://www.comebackgolf.com/i/dos' }),
    );
    pinta();
    await listo();
    fireEvent.click(boton('organiser.rotate'));
    expect(within(dialogo()).getByText('organiser.confirm.rotateBody'));
    fireEvent.click(
      within(dialogo()).getByRole('button', {
        name: 'organiser.confirm.rotate',
      }),
    );
    await waitFor(() =>
      expect(
        screen.queryByTestId('invitar-por-whatsapp-confirmar'),
      ).not.toBeInTheDocument(),
    );
    expect(casos.rotate).toHaveBeenCalledWith('l1');
    expect(
      screen.getByText('https://www.comebackgolf.com/i/dos'),
    ).toBeInTheDocument();
  });

  it('I6: si falla con el modal abierto, el fallo va dentro', async () => {
    casos.rotate.mockRejectedValue(new InviteLinkError('LIMIT_REACHED'));
    pinta();
    await listo();
    fireEvent.click(boton('organiser.rotate'));
    fireEvent.click(
      within(dialogo()).getByRole('button', {
        name: 'organiser.confirm.rotate',
      }),
    );
    expect(await within(dialogo()).findByRole('alert')).toHaveTextContent(
      'organiser.errors.LIMIT_REACHED',
    );
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('I7: cerrar en vuelo dice «Cerrar» y el fallo sale flotando', async () => {
    let falla;
    casos.rotate.mockReturnValue(
      new Promise((_, rechaza) => {
        falla = rechaza;
      }),
    );
    pinta();
    await listo();
    fireEvent.click(boton('organiser.rotate'));
    fireEvent.click(
      within(dialogo()).getByRole('button', {
        name: 'organiser.confirm.rotate',
      }),
    );
    expect(
      within(dialogo()).getByText('organiser.confirm.stillGoes'),
    ).toBeInTheDocument();
    fireEvent.click(
      within(dialogo()).getByRole('button', {
        name: 'organiser.confirm.close',
      }),
    );
    expect(
      screen.queryByTestId('invitar-por-whatsapp-confirmar'),
    ).not.toBeInTheDocument();
    falla(new InviteLinkError('UNKNOWN'));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('organiser.errors.generic'),
    );
  });

  it('I8: no hay «Anular»', async () => {
    pinta();
    await listo();
    expect(
      screen.queryByRole('button', { name: /revoke/ }),
    ).not.toBeInTheDocument();
  });

  it('I9: Escape cierra la confirmación sin hacer nada', async () => {
    pinta();
    await listo();
    fireEvent.click(boton('organiser.rotate'));
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() =>
      expect(
        screen.queryByTestId('invitar-por-whatsapp-confirmar'),
      ).not.toBeInTheDocument(),
    );
    expect(casos.rotate).not.toHaveBeenCalled();
  });

  it('I11: si la hoja falla, «Abrir WhatsApp» con otro toque', async () => {
    compartir.compartirEnlace.mockResolvedValue('fallo');
    compartir.direccionDeWhatsApp.mockReturnValue('https://wa.me/?text=x');
    const abre = vi.spyOn(globalThis, 'open').mockImplementation(() => null);
    pinta();
    fireEvent.click(await listo());
    const abrir = await screen.findByRole('button', {
      name: 'organiser.openWhatsApp',
    });
    // Un botón y no un enlace: el token no queda en ningún atributo (Replay)
    expect(
      screen.queryByRole('link', { name: 'organiser.openWhatsApp' }),
    ).toBeNull();
    expect(document.body.innerHTML).not.toContain('wa.me');
    fireEvent.click(abrir);
    expect(abre).toHaveBeenCalledWith(
      'https://wa.me/?text=x',
      '_blank',
      'noopener,noreferrer',
    );
    expect(compartir.direccionDeWhatsApp).toHaveBeenCalledWith(
      'Te invito a la Copa',
      'https://www.comebackgolf.com/i/uno',
    );
    abre.mockRestore();
  });

  it('I13: lo que enseña el enlace no lo graba Replay (sentry-block)', async () => {
    compartir.compartirEnlace.mockResolvedValue('fallo');
    pinta();
    fireEvent.click(await listo());
    await screen.findByRole('button', { name: 'organiser.openWhatsApp' });
    const escrito = screen.getByText('https://www.comebackgolf.com/i/uno');
    expect(escrito.closest('.sentry-block')).not.toBeNull();
    expect(
      screen
        .getByRole('button', { name: 'organiser.openWhatsApp' })
        .closest('.sentry-block'),
    ).not.toBeNull();
  });

  it('I11b: si se comparte, no hay alternativa', async () => {
    pinta();
    fireEvent.click(await listo());
    await waitFor(() => expect(compartir.compartirEnlace).toHaveBeenCalled());
    expect(
      screen.queryByRole('link', { name: 'organiser.openWhatsApp' }),
    ).not.toBeInTheDocument();
  });

  it('I12: sin red, «Sin conexión»', async () => {
    casos.getMine.mockRejectedValueOnce(
      new InviteLinkError('UNKNOWN', { cause: new TypeError('fetch') }),
    );
    pinta();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'organiser.errors.offline',
    );
  });

  it('I10: sin aprobación, sin interruptor', async () => {
    pinta();
    await listo();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  describe('aprobar cada entrada', () => {
    it('A1: encenderlo', async () => {
      casos.approval.mockResolvedValue(enlace({ requiresApproval: true }));
      pinta({ conAprobacion: true });
      await listo();
      expect(interruptor()).toHaveAttribute('aria-checked', 'false');
      fireEvent.click(interruptor());
      await waitFor(() =>
        expect(interruptor()).toHaveAttribute('aria-checked', 'true'),
      );
      expect(casos.approval).toHaveBeenCalledWith('l1', true);
    });

    it.each([
      [3, 2, 'organiser.approval.approved:2', 'organiser.approval.restPending'],
      [2, 2, 'organiser.approval.approved:2', null],
      [1, 0, null, 'organiser.approval.allPending'],
    ])(
      'A2-A4: apagar con %i pedidas y %i que entran',
      async (pedidas, entran, entraron, pendientes) => {
        casos.getMine.mockResolvedValue(enlace({ requiresApproval: true }));
        casos.approval.mockResolvedValue(
          enlace({ requiresApproval: false, approvedCount: entran }),
        );
        const alApagar = vi.fn();
        pinta({
          conAprobacion: true,
          pendientesPorEnlace: pedidas,
          alApagarLaAprobacion: alApagar,
        });
        await listo();
        fireEvent.click(interruptor());
        const aviso = await screen.findByRole('status');
        if (entraron) expect(aviso).toHaveTextContent(entraron);
        else expect(aviso).not.toHaveTextContent('approved');
        if (pendientes) expect(aviso).toHaveTextContent(pendientes);
        else expect(aviso).not.toHaveTextContent('Pending');
        expect(casos.approval).toHaveBeenCalledWith('l1', false);
        expect(alApagar).toHaveBeenCalledWith(entran);
      },
    );

    it('A5: apagar sin pedidas no dice nada', async () => {
      casos.getMine.mockResolvedValue(enlace({ requiresApproval: true }));
      casos.approval.mockResolvedValue(enlace({ requiresApproval: false }));
      pinta({ conAprobacion: true });
      await listo();
      fireEvent.click(interruptor());
      await waitFor(() =>
        expect(interruptor()).toHaveAttribute('aria-checked', 'false'),
      );
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('A6: si la API no lo admite, su aviso', async () => {
      casos.approval.mockRejectedValue(
        new InviteLinkError('APPROVAL_NOT_SUPPORTED'),
      );
      pinta({ conAprobacion: true });
      await listo();
      fireEvent.click(interruptor());
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'organiser.errors.APPROVAL_NOT_SUPPORTED',
      );
      expect(interruptor()).toHaveAttribute('aria-checked', 'false');
    });
  });

  describe('respuestas de la aprobación', () => {
    it('A7: la de un enlace que ya se cambió no pisa el nuevo', async () => {
      let responde;
      casos.approval.mockReturnValue(
        new Promise((r) => {
          responde = r;
        }),
      );
      casos.rotate.mockResolvedValue(
        enlace({ id: 'l2', url: 'https://www.comebackgolf.com/i/dos' }),
      );
      pinta({ conAprobacion: true });
      await listo();
      fireEvent.click(interruptor());
      fireEvent.click(boton('organiser.rotate'));
      fireEvent.click(
        within(dialogo()).getByRole('button', {
          name: 'organiser.confirm.rotate',
        }),
      );
      expect(
        await screen.findByText('https://www.comebackgolf.com/i/dos'),
      ).toBeInTheDocument();
      responde(enlace({ requiresApproval: true }));
      await waitFor(() => expect(interruptor()).not.toBeDisabled());
      expect(
        screen.getByText('https://www.comebackgolf.com/i/dos'),
      ).toBeInTheDocument();
      expect(interruptor()).toHaveAttribute('aria-checked', 'false');
    });

    it('A7b: apagarla y que llegue tarde, con otro enlace: sin resultado, pero relee', async () => {
      let responde;
      casos.getMine.mockResolvedValue(enlace({ requiresApproval: true }));
      casos.approval.mockReturnValue(
        new Promise((r) => {
          responde = r;
        }),
      );
      casos.rotate.mockResolvedValue(
        enlace({
          id: 'l2',
          url: 'https://www.comebackgolf.com/i/dos',
          requiresApproval: true,
        }),
      );
      const alApagar = vi.fn();
      pinta({
        conAprobacion: true,
        pendientesPorEnlace: 2,
        alApagarLaAprobacion: alApagar,
      });
      await listo();
      fireEvent.click(interruptor());
      fireEvent.click(boton('organiser.rotate'));
      fireEvent.click(
        within(dialogo()).getByRole('button', {
          name: 'organiser.confirm.rotate',
        }),
      );
      await screen.findByText('https://www.comebackgolf.com/i/dos');
      responde(enlace({ requiresApproval: false, approvedCount: 1 }));
      await waitFor(() => expect(interruptor()).not.toBeDisabled());
      expect(screen.queryByText(/approved|Pending/)).toBeNull();
      // Entró gente: la ficha se relee igual, aunque el enlace no se pise
      expect(alApagar).toHaveBeenCalledWith(1);
      expect(interruptor()).toHaveAttribute('aria-checked', 'true');
      expect(
        screen.getByText('https://www.comebackgolf.com/i/dos'),
      ).toBeInTheDocument();
    });

    it('A7c: superada y sin nadie que entrara: ni relee', async () => {
      let responde;
      casos.getMine.mockResolvedValue(enlace({ requiresApproval: true }));
      casos.approval.mockReturnValue(
        new Promise((r) => {
          responde = r;
        }),
      );
      casos.rotate.mockResolvedValue(
        enlace({ id: 'l2', url: 'https://www.comebackgolf.com/i/dos' }),
      );
      const alApagar = vi.fn();
      pinta({ conAprobacion: true, alApagarLaAprobacion: alApagar });
      await listo();
      fireEvent.click(interruptor());
      fireEvent.click(boton('organiser.rotate'));
      fireEvent.click(
        within(dialogo()).getByRole('button', {
          name: 'organiser.confirm.rotate',
        }),
      );
      await screen.findByText('https://www.comebackgolf.com/i/dos');
      responde(enlace({ requiresApproval: false, approvedCount: 0 }));
      await waitFor(() => expect(interruptor()).not.toBeDisabled());
      expect(alApagar).not.toHaveBeenCalled();
    });

    it('A8: dos que llegan al revés: se queda la última pedida', async () => {
      const respuestas = [];
      casos.approval.mockImplementation(
        () =>
          new Promise((r) => {
            respuestas.push(r);
          }),
      );
      const { result } = renderHook(() =>
        useEnlaceDelCreador({ targetKind: 'COMPETITION', targetId: 'c1' }),
      );
      await waitFor(() => expect(result.current.enlace).not.toBeNull());
      let primera;
      let segunda;
      act(() => {
        primera = result.current.cambiarLaAprobacion(true);
        segunda = result.current.cambiarLaAprobacion(false);
      });
      await act(async () => {
        respuestas[1](enlace({ requiresApproval: false }));
        await segunda;
        respuestas[0](enlace({ requiresApproval: true }));
        await primera;
      });
      expect(result.current.enlace.requiresApproval).toBe(false);
    });

    it('A10: al apagarla, si el servidor ya tiene otro enlace vivo, lo enseña', async () => {
      casos.getMine
        .mockResolvedValueOnce(enlace({ requiresApproval: true }))
        .mockResolvedValueOnce(
          enlace({ id: 'l4', url: 'https://www.comebackgolf.com/i/cuatro' }),
        );
      casos.approval.mockResolvedValue(enlace({ requiresApproval: false }));
      pinta({ conAprobacion: true });
      await listo();
      fireEvent.click(interruptor());
      expect(
        await screen.findByText('https://www.comebackgolf.com/i/cuatro'),
      ).toBeInTheDocument();
      expect(screen.getByText('organiser.renewed')).toBeInTheDocument();
      expect(casos.getMine).toHaveBeenLastCalledWith('COMPETITION', 'c1', null);
    });

    it('A10b: al apagarla, si el vivo es el mismo, sin aviso', async () => {
      casos.getMine.mockResolvedValue(enlace({ requiresApproval: true }));
      casos.approval.mockResolvedValue(enlace({ requiresApproval: false }));
      pinta({ conAprobacion: true });
      await listo();
      fireEvent.click(interruptor());
      await waitFor(() => expect(casos.getMine).toHaveBeenCalledTimes(2));
      await waitFor(() =>
        expect(interruptor()).toHaveAttribute('aria-checked', 'false'),
      );
      expect(screen.queryByText('organiser.renewed')).toBeNull();
    });

    it('A9b: al apagarla en uno anulado, no dice cuántas entraron', async () => {
      casos.getMine.mockResolvedValue(enlace({ requiresApproval: true }));
      casos.approval.mockRejectedValue(new InviteLinkError('REVOKED'));
      const alApagar = vi.fn();
      pinta({
        conAprobacion: true,
        pendientesPorEnlace: 1,
        alApagarLaAprobacion: alApagar,
      });
      await listo();
      fireEvent.click(interruptor());
      expect(await screen.findByText('organiser.renewed')).toBeInTheDocument();
      expect(screen.queryByText(/Pending|approved/)).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(alApagar).not.toHaveBeenCalled();
    });

    it('A9: anulado en otra pestaña: pide el vivo y lo dice', async () => {
      casos.approval.mockRejectedValue(new InviteLinkError('REVOKED'));
      pinta({ conAprobacion: true });
      await listo();
      casos.getMine.mockResolvedValue(
        enlace({
          id: 'l3',
          url: 'https://www.comebackgolf.com/i/tres',
          requiresApproval: true,
        }),
      );
      fireEvent.click(interruptor());
      expect(
        await screen.findByText('https://www.comebackgolf.com/i/tres'),
      ).toBeInTheDocument();
      expect(screen.getByText('organiser.renewed')).toBeInTheDocument();
      expect(casos.getMine).toHaveBeenCalledTimes(2);
      expect(interruptor()).toHaveAttribute('aria-checked', 'true');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  it('X1: accesible', async () => {
    const { container } = pinta({ conAprobacion: true });
    await listo();
    expect(await violacionesDeAccesibilidad(container)).toEqual([]);
    fireEvent.click(boton('organiser.rotate'));
    expect(await violacionesDeAccesibilidad(document.body)).toEqual([]);
  });
});
