import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';

/**
 * «Añadir por WhatsApp» en el asistente de partida rápida (ADR-067; Agustín,
 * 15 dic 2026): todo en el asistente, en un toque.
 *
 *   #   | situación                                  | qué pasa
 *   ----|--------------------------------------------|-------------------------------------
 *   A1  | abrir el formulario de WhatsApp            | se guarda la partida sin empezar (su id,
 *       |                                            | sus ajustes), se prepara un sitio y se
 *       |                                            | pide su enlace; el botón espera
 *   A2  | «Añadir y enviar» (agenda: solo nombre)    | WhatsApp sin número en ese toque; se
 *       |                                            | confirma el sitio; queda «Por WhatsApp»
 *   A3  | nombre a mano                              | wa.me sin número (en el ordenador)
 *   A4  | volver a mano sin enviar                   | se quita su sitio
 *   A5  | con un invitado por WhatsApp               | ajustes del paso 1 bloqueados, dicho
 *   A6  | «Confirmar e iniciar»                      | se empieza la guardada, sin repetirle
 *   A7  | «Cancelar» con invitados                   | confirmación y se borra la partida
 *   A8  | PLAYERS_BLOCKED al empezar                 | su aviso
 *   A9  | abrir, cerrar y empezar sin invitados      | la guardada se borra y se crea otra
 *   A10 | no se pudo confirmar su sitio              | fuera de la lista, con aviso
 *   A14 | cancelar falla                             | aviso; la guardada y sus filas siguen
 *   A18 | se desmonta sin empezar ni cancelar        | se borra la guardada, sin aviso
 *   A18b| se desmonta ya empezada                    | no se borra nada
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, params) =>
      params?.name !== undefined ? `${key}|${params.name}` : key,
    i18n: { language: 'es' },
  }),
}));

vi.mock('../golf_course/GolfCourseSearchBox', () => ({
  default: ({ onCourseSelect }) => (
    <button
      type="button"
      data-testid="select-course-stub"
      onClick={() => onCourseSelect({ id: 'course-1', name: 'Abama' })}
    >
      Select course
    </button>
  ),
}));

const toast = vi.hoisted(() => ({
  info: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
}));
vi.mock('../../utils/toast', () => ({ default: toast }));

const casos = vi.hoisted(() => ({
  iniciar: vi.fn(),
  leer: vi.fn(),
  guarda: vi.fn(),
  prepara: vi.fn(),
  confirma: vi.fn(),
  quita: vi.fn(),
  borra: vi.fn(),
  enlace: vi.fn(),
}));
vi.mock('../../composition', () => ({
  createAndStartQuickMatchUseCase: { execute: (...a) => casos.iniciar(...a) },
  getQuickMatchUseCase: { execute: (...a) => casos.leer(...a) },
  listFriendsUseCase: {
    execute: () => Promise.resolve({ friendships: [], totalCount: 0 }),
  },
  getGolfCourseUseCase: {
    execute: () =>
      Promise.resolve({
        tees: [
          {
            color: 'YELLOW',
            gender: 'MALE',
            identifier: null,
            courseRating: 71,
            slopeRating: 128,
          },
        ],
      }),
  },
  listMyQuickMatchesUseCase: {
    execute: () => Promise.resolve({ quickMatches: [] }),
  },
}));
// La composición con el servicio y la caché de verdad, y casos de uso falsos
vi.mock('../../composition/enlacesDeInvitacion', async () => {
  const { creaElAsistenteDeWhatsApp } =
    await import('../../application/services/asistenteDeWhatsApp');
  const { default: CachedInviteLinkRepository } =
    await import('../../infrastructure/repositories/CachedInviteLinkRepository');
  const enlaces = new CachedInviteLinkRepository({
    getMine: (...a) => casos.enlace(...a),
  });
  const getMyInviteLinkUseCase = {
    execute: (...a) => enlaces.getMine(...a),
  };
  const caso = (nombre) => ({ execute: (...a) => casos[nombre](...a) });
  return {
    enlaces,
    getMyInviteLinkUseCase,
    creaElWhatsAppDelAsistente: (opciones) =>
      creaElAsistenteDeWhatsApp({
        casos: {
          guardaLaPartida: caso('guarda'),
          preparaUnSitio: caso('prepara'),
          confirmaElSitio: caso('confirma'),
          quitaElSitio: caso('quita'),
          borraLaPartida: caso('borra'),
          enlacePersonal: getMyInviteLinkUseCase,
        },
        ...opciones,
      }),
  };
});

const { default: CreateQuickMatchModal } =
  await import('./CreateQuickMatchModal');
const { enlaces } = await import('../../composition/enlacesDeInvitacion');
const olvidaLosEnlaces = () => enlaces.clear();

const yo = {
  id: 'user-1',
  country_code: 'ES',
  display_name: 'Yo',
  handicap: 10,
};

const abre = (props = {}) =>
  render(
    <MemoryRouter>
      <CreateQuickMatchModal
        onClose={vi.fn()}
        onStarted={vi.fn()}
        currentUser={yo}
        {...props}
      />
    </MemoryRouter>,
  );

const eligeBarra = (testId) => {
  fireEvent.click(screen.getByTestId(testId));
  fireEvent.click(
    screen.getByTestId('quick-match-tee-panel-option-YELLOW|MALE'),
  );
};

const alPaso2 = async () => {
  fireEvent.click(screen.getByTestId('scoring-format-option-STABLEFORD'));
  fireEvent.click(screen.getByTestId('select-course-stub'));
  await screen.findByTestId('quick-match-creator-tee');
  eligeBarra('quick-match-creator-tee');
  fireEvent.click(screen.getByTestId('quick-match-course-next'));
  await screen.findByTestId('quick-match-participants-next');
};

const abreWhatsApp = async () => {
  fireEvent.click(screen.getByTestId('quick-match-tab-guest'));
  fireEvent.click(screen.getByTestId('quick-match-guest-reserved'));
};

const listo = () =>
  waitFor(() =>
    expect(screen.getByTestId('quick-match-add-guest')).toHaveTextContent(
      'create.participants.addReserved',
    ),
  );

const rellena = (nombre = 'Juan') => {
  fireEvent.change(screen.getByTestId('quick-match-guest-first-name'), {
    target: { value: nombre },
  });
  eligeBarra('quick-match-guest-tee');
};

const idGuardada = () => casos.guarda.mock.calls.at(-1)[0].quickMatchId;
const sitio = () => casos.prepara.mock.calls.at(-1)[1];

describe('CreateQuickMatchModal · añadir por WhatsApp', () => {
  let abreVentana;
  beforeEach(() => {
    vi.clearAllMocks();
    casos.iniciar.mockResolvedValue({ id: 'qm-x' });
    casos.guarda.mockResolvedValue(undefined);
    casos.prepara.mockResolvedValue(undefined);
    casos.confirma.mockResolvedValue(undefined);
    casos.quita.mockResolvedValue(undefined);
    casos.borra.mockResolvedValue(undefined);
    casos.enlace.mockResolvedValue({ id: 'l1', url: 'https://x/i/juan' });
    // La pestaña de WhatsApp Web abierta (sin `noopener`, `open` la devuelve)
    abreVentana = vi
      .spyOn(globalThis, 'open')
      .mockReturnValue({ opener: globalThis });
    olvidaLosEnlaces();
  });
  afterEach(() => {
    abreVentana.mockRestore();
    delete globalThis.navigator.contacts;
  });

  it('A1: abrir el formulario guarda la partida, prepara su sitio y pide su enlace; el botón espera', async () => {
    let suelta;
    casos.enlace.mockReturnValue(
      new Promise((r) => {
        suelta = r;
      }),
    );
    abre();
    await alPaso2();
    await abreWhatsApp();
    const boton = screen.getByTestId('quick-match-add-guest');
    expect(boton).toBeDisabled();
    expect(boton).toHaveTextContent('create.participants.whatsappPreparing');
    await waitFor(() => expect(casos.enlace).toHaveBeenCalled());
    expect(casos.guarda).toHaveBeenCalledWith(
      expect.objectContaining({
        quickMatchId: expect.stringMatching(/^[0-9a-f-]{36}$/),
        golfCourseId: 'course-1',
        scoringFormat: 'STABLEFORD',
        creatorTeeColor: 'YELLOW',
        creatorTeeGender: 'MALE',
      }),
    );
    expect(casos.prepara).toHaveBeenCalledWith(
      idGuardada(),
      expect.stringMatching(/^[0-9a-f-]{36}$/),
      null,
    );
    expect(casos.enlace).toHaveBeenCalledWith(
      'QUICK_MATCH',
      idGuardada(),
      sitio(),
    );
    suelta({ id: 'l1', url: 'https://x/i/juan' });
    await listo();
    expect(screen.getByTestId('quick-match-add-guest')).toBeEnabled();
  });

  it('A2: de la agenda solo el nombre; «Añadir y enviar» abre WhatsApp sin número en ese toque y confirma su sitio', async () => {
    globalThis.navigator.contacts = {
      select: vi
        .fn()
        .mockResolvedValue([
          { name: ['Juan Pérez'], tel: ['+34 600 11 22 33'] },
        ]),
    };
    abre();
    await alPaso2();
    await abreWhatsApp();
    fireEvent.click(screen.getByTestId('quick-match-guest-contacts'));
    await waitFor(() =>
      expect(screen.getByTestId('quick-match-guest-first-name')).toHaveValue(
        'Juan Pérez',
      ),
    );
    expect(screen.getByTestId('quick-match-guest-last-name')).toHaveValue('');
    eligeBarra('quick-match-guest-tee');
    await listo();
    fireEvent.click(screen.getByTestId('quick-match-add-guest'));
    // En el mismo toque, sin esperar a nada
    expect(abreVentana).toHaveBeenCalledWith(
      expect.stringMatching(/^https:\/\/wa\.me\/\?text=.*juan/),
      '_blank',
    );
    expect(casos.confirma).toHaveBeenCalledWith(idGuardada(), sitio(), {
      firstName: 'Juan Pérez',
      lastName: null,
      teeColor: 'YELLOW',
      teeGender: 'MALE',
      team: null,
    });
    expect(
      screen.getByText('create.participants.reservedBadge'),
    ).toBeInTheDocument();
    expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
  });

  it('A2b: en la lista, «Volver a enviar» su mismo enlace (si no le llegó)', async () => {
    abre();
    await alPaso2();
    await abreWhatsApp();
    rellena('Ana');
    await listo();
    fireEvent.click(screen.getByTestId('quick-match-add-guest'));
    const suSitio = sitio();
    const reenviar = await screen.findByRole('button', {
      name: 'organiser.slots.resendAria|Ana',
    });
    expect(casos.enlace).toHaveBeenLastCalledWith(
      'QUICK_MATCH',
      idGuardada(),
      suSitio,
    );
    abreVentana.mockClear();
    fireEvent.click(reenviar);
    expect(abreVentana).toHaveBeenCalledWith(
      expect.stringMatching(/^https:\/\/wa\.me\/\?text=/),
      '_blank',
    );
  });

  it('A3: a mano, WhatsApp sin número (en el ordenador)', async () => {
    abre();
    await alPaso2();
    await abreWhatsApp();
    rellena('Ana');
    await listo();
    fireEvent.click(screen.getByTestId('quick-match-add-guest'));
    expect(abreVentana).toHaveBeenCalledWith(
      expect.stringMatching(/^https:\/\/wa\.me\/\?text=/),
      '_blank',
    );
  });

  it('A4: volver a «a mano» sin enviar quita su sitio', async () => {
    abre();
    await alPaso2();
    await abreWhatsApp();
    await listo();
    fireEvent.click(screen.getByTestId('quick-match-guest-manual'));
    await waitFor(() =>
      expect(casos.quita).toHaveBeenCalledWith(idGuardada(), sitio()),
    );
  });

  it('A5: con un invitado por WhatsApp, los ajustes del paso 1 quedan bloqueados', async () => {
    abre();
    await alPaso2();
    await abreWhatsApp();
    rellena();
    await listo();
    fireEvent.click(screen.getByTestId('quick-match-add-guest'));
    fireEvent.click(screen.getByTestId('quick-match-participants-back'));
    expect(
      await screen.findByTestId('quick-match-ajustes-bloqueados'),
    ).toHaveTextContent('create.course.lockedByWhatsApp');
    expect(screen.getByTestId('select-course-stub')).toBeDisabled();
    expect(
      screen.getByTestId('scoring-format-option-STABLEFORD'),
    ).toBeDisabled();
    expect(screen.getByTestId('quick-match-course-next')).toBeEnabled();
  });

  const hastaElResumen = async () => {
    fireEvent.click(screen.getByTestId('quick-match-participants-next'));
    fireEvent.click(await screen.findByTestId('quick-match-scorers-next'));
    return screen.findByTestId('quick-match-start');
  };

  it('A6: «Confirmar e iniciar» empieza la guardada, sin volver a mandar al invitado', async () => {
    const onStarted = vi.fn();
    abre({ onStarted });
    await alPaso2();
    await abreWhatsApp();
    rellena();
    await listo();
    fireEvent.click(screen.getByTestId('quick-match-add-guest'));
    fireEvent.click(await hastaElResumen());
    await waitFor(() => expect(casos.iniciar).toHaveBeenCalled());
    const peticion = casos.iniciar.mock.calls[0][0];
    expect(peticion.quickMatchId).toBe(idGuardada());
    expect(peticion.participants).toEqual([]);
    expect(casos.borra).not.toHaveBeenCalled();
    await waitFor(() => expect(onStarted).toHaveBeenCalledWith('qm-x'));
  });

  it('A7: «Cancelar» con invitados pide confirmación y borra la partida', async () => {
    const onClose = vi.fn();
    abre({ onClose });
    await alPaso2();
    await abreWhatsApp();
    rellena();
    await listo();
    fireEvent.click(screen.getByTestId('quick-match-add-guest'));
    fireEvent.click(
      screen.getByRole('button', { name: 'create.participants.back' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'create.cancel' }));
    const modal = screen.getByRole('dialog', {
      name: 'create.cancelWithWhatsApp.title',
    });
    expect(
      within(modal).getByText('create.cancelWithWhatsApp.body'),
    ).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(within(modal).getByTestId('confirm-modal-confirm'));
    await waitFor(() => expect(casos.borra).toHaveBeenCalledWith(idGuardada()));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('A8: PLAYERS_BLOCKED al empezar: su aviso', async () => {
    casos.iniciar.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 409,
        errorCode: 'PLAYERS_BLOCKED',
      }),
    );
    abre();
    await alPaso2();
    await abreWhatsApp();
    rellena();
    await listo();
    fireEvent.click(screen.getByTestId('quick-match-add-guest'));
    fireEvent.click(await hastaElResumen());
    expect(
      await screen.findByText('create.errors.playersBlocked'),
    ).toBeInTheDocument();
  });

  it('A9: abrir y cerrar sin enviar, y empezar: la guardada se borra y se crea otra', async () => {
    abre();
    await alPaso2();
    await abreWhatsApp();
    await listo();
    const guardada = idGuardada();
    fireEvent.click(screen.getByTestId('quick-match-guest-manual'));
    fireEvent.change(screen.getByTestId('quick-match-guest-first-name'), {
      target: { value: 'Ana' },
    });
    fireEvent.change(screen.getByTestId('quick-match-guest-last-name'), {
      target: { value: 'Gil' },
    });
    eligeBarra('quick-match-guest-tee');
    fireEvent.click(screen.getByTestId('quick-match-add-guest'));
    fireEvent.click(await hastaElResumen());
    await waitFor(() => expect(casos.iniciar).toHaveBeenCalled());
    expect(casos.borra).toHaveBeenCalledWith(guardada);
    expect(casos.iniciar.mock.calls[0][0].quickMatchId).not.toBe(guardada);
  });

  it('A10: si no se pudo confirmar su sitio, sale de la lista con su aviso', async () => {
    casos.confirma.mockRejectedValue(new Error('x'));
    abre();
    await alPaso2();
    await abreWhatsApp();
    rellena();
    await listo();
    fireEvent.click(screen.getByTestId('quick-match-add-guest'));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'organiser.wizard.notSaved|Juan',
      ),
    );
    expect(screen.queryByText('create.participants.reservedBadge')).toBeNull();
    expect(casos.quita).toHaveBeenCalledWith(idGuardada(), sitio());
  });

  const conUnInvitado = async (nombre = 'Juan') => {
    await alPaso2();
    await abreWhatsApp();
    rellena(nombre);
    await listo();
    fireEvent.click(screen.getByTestId('quick-match-add-guest'));
  };

  it('A11: empezar espera a que se confirme su sitio (el botón espera)', async () => {
    let confirma;
    casos.confirma.mockReturnValue(
      new Promise((r) => {
        confirma = r;
      }),
    );
    abre();
    await conUnInvitado();
    const empezar = await hastaElResumen();
    fireEvent.click(empezar);
    await waitFor(() => expect(empezar).toBeDisabled());
    expect(casos.iniciar).not.toHaveBeenCalled();
    confirma();
    await waitFor(() => expect(casos.iniciar).toHaveBeenCalled());
  });

  it('A12: SLOT_NOT_CONFIRMED por un sitio suelto: se quita y se reintenta una vez', async () => {
    abre();
    await conUnInvitado();
    // Otro que se abrió y no se pudo quitar: falla al cerrar (2) y al
    // empezar (2); al reintentar, ya sí
    casos.quita
      .mockRejectedValueOnce(new Error('red'))
      .mockRejectedValueOnce(new Error('red'))
      .mockRejectedValueOnce(new Error('red'))
      .mockRejectedValueOnce(new Error('red'));
    await abreWhatsApp();
    await listo();
    const suelto = sitio();
    fireEvent.click(screen.getByTestId('quick-match-guest-manual'));
    await waitFor(() => expect(casos.quita).toHaveBeenCalledTimes(2));
    casos.iniciar
      .mockRejectedValueOnce(
        Object.assign(new Error('x'), {
          status: 409,
          errorCode: 'SLOT_NOT_CONFIRMED',
        }),
      )
      .mockResolvedValue({ id: 'qm-x' });
    fireEvent.click(await hastaElResumen());
    await waitFor(() => expect(casos.iniciar).toHaveBeenCalledTimes(2));
    expect(casos.quita).toHaveBeenLastCalledWith(idGuardada(), suelto);
    expect(casos.quita).toHaveBeenCalledTimes(5);
    expect(screen.queryByText('create.errors.slotNotConfirmed')).toBeNull();
  });

  it('A12b: si al reintentar vuelve a fallar, no se reintenta más: su aviso', async () => {
    abre();
    await conUnInvitado();
    casos.quita.mockRejectedValue(new Error('red'));
    await abreWhatsApp();
    await listo();
    fireEvent.click(screen.getByTestId('quick-match-guest-manual'));
    await waitFor(() => expect(casos.quita).toHaveBeenCalledTimes(2));
    casos.iniciar.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 409,
        errorCode: 'SLOT_NOT_CONFIRMED',
      }),
    );
    fireEvent.click(await hastaElResumen());
    expect(
      await screen.findByText('create.errors.slotNotConfirmed'),
    ).toBeInTheDocument();
    expect(casos.iniciar).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['SLOT_NOT_CONFIRMED', 'create.errors.slotNotConfirmed'],
    ['PENDING_SETTINGS_CHANGED', 'create.errors.settingsChanged'],
  ])('A13: %s que no se arregla: su aviso', async (codigo, texto) => {
    casos.iniciar.mockRejectedValue(
      Object.assign(new Error('x'), { status: 409, errorCode: codigo }),
    );
    abre();
    await conUnInvitado();
    fireEvent.click(await hastaElResumen());
    expect(await screen.findByText(texto)).toBeInTheDocument();
  });

  it('A14: si no se puede cancelar, lo dice y el asistente sigue', async () => {
    casos.borra.mockRejectedValue(new Error('x'));
    const onClose = vi.fn();
    abre({ onClose });
    await conUnInvitado();
    fireEvent.click(screen.getByTestId('quick-match-participants-back'));
    fireEvent.click(screen.getByRole('button', { name: 'create.cancel' }));
    fireEvent.click(screen.getByTestId('confirm-modal-confirm'));
    expect(
      await screen.findByText('create.errors.cancelFailed'),
    ).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    // Todo como estaba: la misma guardada, y su fila con «Volver a enviar»
    const guardada = idGuardada();
    fireEvent.click(screen.getByTestId('quick-match-course-next'));
    expect(
      await screen.findByRole('button', {
        name: 'organiser.slots.resendAria|Juan',
      }),
    ).toBeInTheDocument();
    expect(casos.guarda).toHaveBeenCalledTimes(1);
    casos.borra.mockResolvedValue(undefined);
    fireEvent.click(screen.getByTestId('quick-match-participants-back'));
    fireEvent.click(
      await screen.findByRole('button', { name: 'create.cancel' }),
    );
    fireEvent.click(screen.getByTestId('confirm-modal-confirm'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(casos.borra).toHaveBeenLastCalledWith(guardada);
  });

  it('A18: si el asistente se va sin empezar ni cancelar, la guardada se borra sin aviso', async () => {
    casos.borra.mockRejectedValue(new Error('x'));
    const { unmount } = abre();
    await conUnInvitado();
    const guardada = idGuardada();
    unmount();
    await waitFor(() => expect(casos.borra).toHaveBeenCalledWith(guardada));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('A18b: ya empezada, al irse no se borra', async () => {
    const onStarted = vi.fn();
    const { unmount } = abre({ onStarted });
    await conUnInvitado();
    fireEvent.click(await hastaElResumen());
    await waitFor(() => expect(onStarted).toHaveBeenCalled());
    unmount();
    await new Promise((r) => setTimeout(r, 0));
    expect(casos.borra).not.toHaveBeenCalled();
  });

  it('A15: quitar al último invitado libera los ajustes; volver a invitar con otros guarda otra partida', async () => {
    abre();
    await conUnInvitado();
    const primera = idGuardada();
    const suSitio = sitio();
    fireEvent.click(screen.getByTestId(`quick-match-remove-${suSitio}`));
    await waitFor(() =>
      expect(casos.quita).toHaveBeenCalledWith(primera, suSitio),
    );
    fireEvent.click(screen.getByTestId('quick-match-participants-back'));
    await screen.findByTestId('quick-match-course-next');
    expect(screen.queryByTestId('quick-match-ajustes-bloqueados')).toBeNull();
    expect(screen.getByTestId('select-course-stub')).toBeEnabled();
    fireEvent.click(screen.getByTestId('scoring-format-option-MEDAL'));
    fireEvent.click(screen.getByTestId('quick-match-course-next'));
    await screen.findByTestId('quick-match-participants-next');
    await abreWhatsApp();
    await listo();
    expect(idGuardada()).not.toBe(primera);
    await waitFor(() => expect(casos.borra).toHaveBeenCalledWith(primera));
  });

  it('A15b: con los mismos ajustes, volver a invitar reutiliza la guardada', async () => {
    abre();
    await conUnInvitado();
    const primera = idGuardada();
    fireEvent.click(screen.getByTestId(`quick-match-remove-${sitio()}`));
    await waitFor(() => expect(casos.quita).toHaveBeenCalled());
    fireEvent.click(screen.getByTestId('quick-match-participants-back'));
    fireEvent.click(await screen.findByTestId('quick-match-course-next'));
    await screen.findByTestId('quick-match-participants-next');
    await abreWhatsApp();
    await listo();
    expect(casos.guarda).toHaveBeenCalledTimes(1);
    expect(idGuardada()).toBe(primera);
    expect(casos.borra).not.toHaveBeenCalled();
  });

  it('A19: demasiadas invitaciones seguidas (429): su aviso, y reintentar', async () => {
    casos.prepara.mockRejectedValueOnce(
      Object.assign(new Error('x'), { status: 429 }),
    );
    abre();
    await alPaso2();
    await abreWhatsApp();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'create.participants.whatsappTooMany',
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'create.participants.whatsappRetry' }),
    );
    await listo();
  });

  it('A20: con la confirmación de cancelar abierta, el asistente queda inerte y el foco va a «Cancelar»; al cerrarla vuelve', async () => {
    abre();
    await conUnInvitado();
    fireEvent.click(screen.getByTestId('quick-match-participants-back'));
    const abridor = await screen.findByRole('button', {
      name: 'create.cancel',
    });
    abridor.focus();
    fireEvent.click(abridor);
    const aviso = screen.getByRole('dialog', {
      name: 'create.cancelWithWhatsApp.title',
    });
    const cancelarDelAviso = within(aviso).getByRole('button', {
      name: 'modal.cancel',
    });
    expect(cancelarDelAviso).toHaveFocus();
    expect(
      document.querySelector('[aria-labelledby="quick-match-modal-title"]'),
    ).toHaveAttribute('inert');
    fireEvent.click(cancelarDelAviso);
    expect(
      document.querySelector('[aria-labelledby="quick-match-modal-title"]'),
    ).not.toHaveAttribute('inert');
    expect(abridor).toHaveFocus();
  });

  it('A21: si se mandó a empezar sin respuesta, cancelar no la borra: el asistente sigue con su aviso', async () => {
    casos.iniciar.mockRejectedValue(
      Object.assign(new Error('x'), { status: 503 }),
    );
    const onClose = vi.fn();
    abre({ onClose });
    await conUnInvitado();
    fireEvent.click(await hastaElResumen());
    await waitFor(() => expect(casos.iniciar).toHaveBeenCalled());
    fireEvent.click(await screen.findByTestId('quick-match-summary-back'));
    fireEvent.click(await screen.findByTestId('quick-match-scorers-back'));
    fireEvent.click(await screen.findByTestId('quick-match-participants-back'));
    fireEvent.click(
      await screen.findByRole('button', { name: 'create.cancel' }),
    );
    expect(
      await screen.findByText('create.errors.maybeStarted'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('dialog', { name: 'create.cancelWithWhatsApp.title' }),
    ).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(casos.borra).not.toHaveBeenCalled();
  });

  it('A22: en el resumen, el hándicap de un invitado por WhatsApp no se edita: «De su perfil»', async () => {
    abre();
    await conUnInvitado();
    await hastaElResumen();
    const suSitio = sitio();
    expect(
      screen.getByTestId(`quick-match-handicap-profile-${suSitio}`),
    ).toHaveTextContent('create.summary.handicapFromProfile');
    expect(
      screen.queryByTestId(`quick-match-handicap-button-${suSitio}`),
    ).toBeNull();
    // Quien crea sí lo edita
    expect(
      screen.getAllByRole('button', {
        name: /create\.summary\.editHandicapNamed/,
      }),
    ).toHaveLength(1);
  });

  it('A23: un intento anterior quizá creado y releído: vale aquel, y la guardada se borra al salir', async () => {
    const onStarted = vi.fn();
    const { unmount } = abre({ onStarted });
    await alPaso2();
    // Sin WhatsApp: a mano, y sin respuesta al empezar
    fireEvent.click(screen.getByTestId('quick-match-tab-guest'));
    fireEvent.change(screen.getByTestId('quick-match-guest-first-name'), {
      target: { value: 'Ana' },
    });
    fireEvent.change(screen.getByTestId('quick-match-guest-last-name'), {
      target: { value: 'Gil' },
    });
    eligeBarra('quick-match-guest-tee');
    fireEvent.click(screen.getByTestId('quick-match-add-guest'));
    casos.iniciar.mockRejectedValueOnce(
      Object.assign(new Error('x'), { status: 503 }),
    );
    fireEvent.click(await hastaElResumen());
    await waitFor(() => expect(casos.iniciar).toHaveBeenCalledTimes(1));
    const dudoso = casos.iniciar.mock.calls[0][0].quickMatchId;
    // Ahora con uno por WhatsApp: se relee aquel antes de empezar la guardada
    fireEvent.click(await screen.findByTestId('quick-match-summary-back'));
    fireEvent.click(await screen.findByTestId('quick-match-scorers-back'));
    await abreWhatsApp();
    rellena('Juan');
    await listo();
    fireEvent.click(screen.getByTestId('quick-match-add-guest'));
    const guardada = idGuardada();
    casos.leer.mockResolvedValueOnce({ id: 'qm-antes' });
    fireEvent.click(await hastaElResumen());
    await waitFor(() => expect(onStarted).toHaveBeenCalledWith('qm-antes'));
    expect(casos.leer).toHaveBeenCalledWith(dudoso);
    expect(casos.iniciar).toHaveBeenCalledTimes(1);
    unmount();
    await waitFor(() => expect(casos.borra).toHaveBeenCalledWith(guardada));
  });

  it('A24: el tope de enlaces del día: su aviso, sin «Reintentar»', async () => {
    casos.enlace.mockRejectedValueOnce(
      Object.assign(new Error('x'), { problem: 'LIMIT_REACHED' }),
    );
    abre();
    await alPaso2();
    await abreWhatsApp();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'create.participants.whatsappDailyLimit',
    );
    expect(
      screen.queryByRole('button', {
        name: 'create.participants.whatsappRetry',
      }),
    ).toBeNull();
  });

  it('A16: ya entró (su enlace usado): «Ya ha entrado», sin nada que enviar', async () => {
    abre();
    await conUnInvitado();
    casos.enlace.mockResolvedValue({
      id: 'l1',
      url: 'https://x/i/juan',
      usedAt: '2026-12-15T10:00:00Z',
    });
    // Al volver del paso 3 se monta otra vez: el enlace sale de lo guardado
    olvidaLosEnlaces();
    fireEvent.click(screen.getByTestId('quick-match-participants-next'));
    fireEvent.click(await screen.findByTestId('quick-match-scorers-back'));
    expect(
      await screen.findByText('organiser.slots.alreadyIn|Juan'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /organiser\.slots\.(re)?sendAria/ }),
    ).toBeNull();
  });

  it('A17: ir al paso 3 y volver no vuelve a pedir su enlace', async () => {
    abre();
    await conUnInvitado();
    await screen.findByRole('button', {
      name: 'organiser.slots.resendAria|Juan',
    });
    const pedidas = casos.enlace.mock.calls.length;
    fireEvent.click(screen.getByTestId('quick-match-participants-next'));
    fireEvent.click(await screen.findByTestId('quick-match-scorers-back'));
    await screen.findByRole('button', {
      name: 'organiser.slots.resendAria|Juan',
    });
    expect(casos.enlace.mock.calls.length).toBe(pedidas);
  });
});
