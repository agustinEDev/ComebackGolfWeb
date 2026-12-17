import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

/**
 * El WhatsApp del asistente por dentro (ADR-067): lo que no se ve desde la
 * pantalla. Las pantallas, en `CreateQuickMatchModal.whatsapp.test.jsx`.
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave) => clave,
    i18n: { language: 'es' },
  }),
}));
vi.mock('../../utils/toast', () => ({ default: { error: vi.fn() } }));
const { registraElFallo } = vi.hoisted(() => ({ registraElFallo: vi.fn() }));
vi.mock('../../utils/registraElFallo', () => ({ registraElFallo }));
const casos = vi.hoisted(() => ({
  guarda: vi.fn(),
  prepara: vi.fn(),
  borra: vi.fn(),
  quita: vi.fn(),
  confirma: vi.fn(),
  enlace: vi.fn(),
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

const { useWhatsAppDelAsistente } = await import('./useWhatsAppDelAsistente');
const { default: customToast } = await import('../../utils/toast');

// Los ajustes del paso 1, cambiables por test (M1)
let ajustes = { golfCourseId: 'c1' };
const monta = () =>
  renderHook(() =>
    useWhatsAppDelAsistente({
      ajustesDeLaPartida: () => ajustes,
      campo: 'Abama',
    }),
  );

describe('useWhatsAppDelAsistente', () => {
  let abre;
  beforeEach(() => {
    vi.clearAllMocks();
    ajustes = { golfCourseId: 'c1' };
    for (const f of ['guarda', 'prepara', 'borra', 'quita', 'confirma'])
      casos[f].mockResolvedValue(undefined);
    casos.enlace.mockResolvedValue({ url: 'https://x/i/t' });
    // La pestaña de WhatsApp Web abierta (sin `noopener`, `open` la devuelve)
    abre = vi.spyOn(globalThis, 'open').mockReturnValue({ opener: globalThis });
  });
  afterEach(() => abre.mockRestore());

  it('con el enlace aún sin preparar, enviar no abre nada ni confirma', () => {
    casos.enlace.mockReturnValue(new Promise(() => {}));
    const { result } = monta();
    act(() => result.current.abre(false));
    let suSitio;
    act(() => {
      suSitio = result.current.envia(
        { firstName: 'Juan', teeColor: 'YELLOW' },
        vi.fn(),
      );
    });
    expect(suSitio).toBeNull();
    expect(abre).not.toHaveBeenCalled();
    expect(casos.confirma).not.toHaveBeenCalled();
  });

  it('M1: la guardada se reutiliza con invitados o con los mismos ajustes; si cambian, otra', async () => {
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    const primera = casos.guarda.mock.calls[0][0].quickMatchId;
    act(() => {
      result.current.envia({ firstName: 'Juan', teeColor: 'YELLOW' }, vi.fn());
    });
    // Con un invitado ya enviado: la misma
    act(() => result.current.abre(true));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    expect(casos.guarda).toHaveBeenCalledTimes(1);
    act(() => result.current.cierra());
    // Sin invitados y los mismos ajustes (con otro objeto): la misma
    ajustes = { golfCourseId: 'c1' };
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    expect(casos.guarda).toHaveBeenCalledTimes(1);
    expect(casos.borra).not.toHaveBeenCalled();
    act(() => result.current.cierra());
    // Sin invitados y otros ajustes: otra, y la de antes se borra
    ajustes = { golfCourseId: 'c2' };
    act(() => result.current.abre(false));
    await waitFor(() => expect(casos.guarda).toHaveBeenCalledTimes(2));
    expect(casos.guarda.mock.calls[1][0].quickMatchId).not.toBe(primera);
    await waitFor(() => expect(casos.borra).toHaveBeenCalledWith(primera));
  });

  const diferido = () => {
    let suelta;
    let falla;
    const promesa = new Promise((r, f) => {
      suelta = r;
      falla = f;
    });
    return { promesa, suelta, falla };
  };

  it('cerrar antes de que se guarde la partida: el sitio ni se prepara', async () => {
    const guardado = diferido();
    casos.guarda.mockReturnValue(guardado.promesa);
    const { result } = monta();
    act(() => result.current.abre(false));
    act(() => result.current.cierra());
    await act(async () => guardado.suelta());
    expect(casos.prepara).not.toHaveBeenCalled();
    expect(casos.quita).not.toHaveBeenCalled();
    expect(result.current.sitio).toBeNull();
  });

  it('cerrar mientras se prepara el sitio: lo quita la preparación, una sola vez, y no pide su enlace', async () => {
    const preparado = diferido();
    casos.prepara.mockReturnValue(preparado.promesa);
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(casos.prepara).toHaveBeenCalled());
    act(() => result.current.cierra());
    expect(casos.quita).not.toHaveBeenCalled();
    await act(async () => preparado.suelta());
    await waitFor(() => expect(casos.quita).toHaveBeenCalledTimes(1));
    const [id, sitio] = casos.prepara.mock.calls[0];
    expect(casos.quita).toHaveBeenCalledWith(id, sitio);
    expect(casos.enlace).not.toHaveBeenCalled();
    expect(result.current.sitio).toBeNull();
  });

  it('cerrar mientras se pide el enlace: también se quita', async () => {
    const pedido = diferido();
    casos.enlace.mockReturnValue(pedido.promesa);
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(casos.enlace).toHaveBeenCalled());
    act(() => result.current.cierra());
    await act(async () => pedido.suelta({ url: 'https://x/i/t' }));
    await waitFor(() => expect(casos.quita).toHaveBeenCalledTimes(1));
    expect(result.current.sitio).toBeNull();
  });

  it('si quitarlo falla dos veces, queda pendiente y se quita antes de empezar', async () => {
    casos.quita
      .mockRejectedValueOnce(new Error('red'))
      .mockRejectedValueOnce(new Error('red'));
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    const [id, sitio] = casos.prepara.mock.calls[0];
    act(() => result.current.cierra());
    await waitFor(() => expect(casos.quita).toHaveBeenCalledTimes(2));
    let habia;
    await act(async () => {
      habia = await result.current.antesDeEmpezar();
    });
    expect(habia).toBe(true);
    expect(casos.quita).toHaveBeenCalledTimes(3);
    expect(casos.quita).toHaveBeenLastCalledWith(id, sitio);
    // Quitado: ya no queda nada
    await act(async () => {
      habia = await result.current.antesDeEmpezar();
    });
    expect(habia).toBe(false);
  });

  it('uno que ya no existe (404) no queda pendiente', async () => {
    casos.quita.mockRejectedValueOnce(
      Object.assign(new Error('x'), { status: 404, deLaApi: true }),
    );
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    act(() => result.current.cierra());
    await waitFor(() => expect(casos.quita).toHaveBeenCalledTimes(1));
    let habia;
    await act(async () => {
      habia = await result.current.antesDeEmpezar();
    });
    expect(habia).toBe(false);
    expect(casos.quita).toHaveBeenCalledTimes(1);
  });

  it('si el segundo intento dice que ya no está (404), tampoco queda pendiente', async () => {
    casos.quita
      .mockRejectedValueOnce(new Error('red'))
      .mockRejectedValueOnce(
        Object.assign(new Error('x'), { status: 404, deLaApi: true }),
      );
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    act(() => result.current.cierra());
    await waitFor(() => expect(casos.quita).toHaveBeenCalledTimes(2));
    let habia;
    await act(async () => {
      habia = await result.current.antesDeEmpezar();
    });
    expect(habia).toBe(false);
  });

  it('confirmar falla y quitar también: fuera de la lista, pendiente, sin romper nada', async () => {
    casos.confirma.mockRejectedValue(new Error('x'));
    casos.quita.mockRejectedValue(new Error('x'));
    const alFallar = vi.fn();
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    act(() => {
      result.current.envia({ firstName: 'Juan', teeColor: 'YELLOW' }, alFallar);
    });
    await waitFor(() => expect(alFallar).toHaveBeenCalled());
    await waitFor(() => expect(casos.quita).toHaveBeenCalledTimes(2));
    casos.quita.mockResolvedValue(undefined);
    let habia;
    await act(async () => {
      habia = await result.current.antesDeEmpezar();
    });
    expect(habia).toBe(true);
  });

  it('empezar espera a las confirmaciones en vuelo', async () => {
    const confirmado = diferido();
    casos.confirma.mockReturnValue(confirmado.promesa);
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    act(() => {
      result.current.envia({ firstName: 'Juan', teeColor: 'YELLOW' }, vi.fn());
    });
    let listo = false;
    let espera;
    act(() => {
      espera = result.current.antesDeEmpezar().then(() => {
        listo = true;
      });
    });
    await act(async () => {});
    expect(listo).toBe(false);
    await act(async () => {
      confirmado.suelta();
      await espera;
    });
    expect(listo).toBe(true);
  });

  it('tras SLOT_NOT_CONFIRMED: quita lo preparado que no está en la lista', async () => {
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    const [id, sitio] = casos.prepara.mock.calls[0];
    let habia;
    await act(async () => {
      habia = await result.current.antesDeEmpezar({ enLaLista: ['otro'] });
    });
    expect(habia).toBe(true);
    expect(casos.quita).toHaveBeenCalledWith(id, sitio);
  });

  // Una guardada con un sitio listo y otro ya enviado (confirmándose o no)
  const conUnaGuardada = async () => {
    const hook = monta();
    act(() => hook.result.current.abre(false));
    await waitFor(() =>
      expect(hook.result.current.sitio?.estado).toBe('listo'),
    );
    return hook;
  };

  it('H1: si borrarla falla, todo queda como estaba; si sale bien, se olvida', async () => {
    casos.borra.mockRejectedValueOnce(new Error('x'));
    const { result } = await conUnaGuardada();
    const id = result.current.idGuardada;
    const [, sitio] = casos.prepara.mock.calls[0];
    await act(async () => {
      await expect(result.current.borra()).rejects.toThrow('x');
    });
    expect(result.current.hayGuardada).toBe(true);
    expect(result.current.idGuardada).toBe(id);
    expect(result.current.sitio?.estado).toBe('listo');
    // Su sitio preparado sigue apuntado: se quita antes de empezar
    let habia;
    await act(async () => {
      habia = await result.current.antesDeEmpezar({ enLaLista: [] });
    });
    expect(habia).toBe(true);
    expect(casos.quita).toHaveBeenCalledWith(id, sitio);
    await act(async () => {
      await result.current.borra();
    });
    expect(casos.borra).toHaveBeenLastCalledWith(id);
    expect(result.current.hayGuardada).toBe(false);
    expect(result.current.sitio).toBeNull();
  });

  it('H2: quitado a propósito mientras se confirma y la confirmación falla: sin aviso y se quita una vez', async () => {
    const confirmado = diferido();
    casos.confirma.mockReturnValue(confirmado.promesa);
    const alFallar = vi.fn();
    const { result } = await conUnaGuardada();
    let suSitio;
    act(() => {
      suSitio = result.current.envia(
        { firstName: 'Juan', teeColor: 'YELLOW' },
        alFallar,
      );
    });
    act(() => result.current.quita(suSitio));
    await act(async () => {});
    // Espera a su confirmación: si no, esta llegaría después
    expect(casos.quita).not.toHaveBeenCalled();
    await act(async () => {
      confirmado.falla(new Error('x'));
    });
    await waitFor(() => expect(casos.quita).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(casos.quita).toHaveBeenCalledTimes(1);
    expect(customToast.error).not.toHaveBeenCalled();
    expect(alFallar).not.toHaveBeenCalled();
  });

  it('H2b: quitado mientras se confirma y la confirmación sale bien: se quita después', async () => {
    const confirmado = diferido();
    casos.confirma.mockReturnValue(confirmado.promesa);
    const { result } = await conUnaGuardada();
    const id = result.current.idGuardada;
    let suSitio;
    act(() => {
      suSitio = result.current.envia(
        { firstName: 'Juan', teeColor: 'YELLOW' },
        vi.fn(),
      );
    });
    act(() => result.current.quita(suSitio));
    await act(async () => {});
    expect(casos.quita).not.toHaveBeenCalled();
    await act(async () => {
      confirmado.suelta();
    });
    await waitFor(() => expect(casos.quita).toHaveBeenCalledWith(id, suSitio));
  });

  it('H3: al desmontarse sin empezar ni cancelar, se borra sin aviso; aunque falle', async () => {
    casos.borra.mockRejectedValue(new Error('x'));
    const { result, unmount } = await conUnaGuardada();
    const id = result.current.idGuardada;
    unmount();
    await waitFor(() => expect(casos.borra).toHaveBeenCalledWith(id));
    expect(customToast.error).not.toHaveBeenCalled();
  });

  it('H3c: si cancelar falló, al desmontarse se intenta otra vez', async () => {
    casos.borra.mockRejectedValueOnce(new Error('x'));
    const { result, unmount } = await conUnaGuardada();
    await act(async () => {
      await result.current.borra().catch(() => {});
    });
    unmount();
    await waitFor(() => expect(casos.borra).toHaveBeenCalledTimes(2));
  });

  it('H3b: ya empezada, o ya borrándose, al desmontarse no se borra (otra vez)', async () => {
    const primero = await conUnaGuardada();
    act(() => primero.result.current.empezo());
    primero.unmount();
    await act(async () => {});
    expect(casos.borra).not.toHaveBeenCalled();
    const segundo = await conUnaGuardada();
    act(() => {
      segundo.result.current.borra();
    });
    segundo.unmount();
    await act(async () => {});
    expect(casos.borra).toHaveBeenCalledTimes(1);
  });

  it('H4: mandada a empezar sin respuesta, quizá empezó: ni se borra ni se cambia', async () => {
    const { result, unmount } = await conUnaGuardada();
    const id = result.current.idGuardada;
    act(() => result.current.quizaEmpezo());
    // Sin invitados también se reintenta con ella
    expect(result.current.idParaEmpezar(false)).toBe(id);
    await act(async () => {
      await result.current.borra();
    });
    act(() => result.current.cierra());
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    expect(casos.guarda).toHaveBeenCalledTimes(1);
    unmount();
    await act(async () => {});
    expect(casos.borra).not.toHaveBeenCalled();
  });

  it('M1b: 429 al prepararlo: fallo con su motivo; otro fallo, sin él', async () => {
    casos.prepara.mockRejectedValueOnce(
      Object.assign(new Error('x'), { status: 429 }),
    );
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('fallo'));
    expect(result.current.sitio.demasiadas).toBe(true);
    casos.prepara.mockRejectedValueOnce(
      Object.assign(new Error('x'), { status: 500 }),
    );
    act(() => result.current.reintenta(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('fallo'));
    expect(result.current.sitio.demasiadas).toBe(false);
    act(() => result.current.reintenta(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    expect(result.current.sitio.demasiadas).toBeUndefined();
  });

  it('B3: lo que falla por detrás va a Sentry por su sitio, sin la persona ni su enlace', async () => {
    const fallo = Object.assign(new Error('x'), { status: 500 });
    casos.confirma.mockRejectedValue(fallo);
    casos.quita.mockRejectedValue(fallo);
    casos.borra.mockRejectedValue(fallo);
    const { result, unmount } = await conUnaGuardada();
    act(() => {
      result.current.envia({ firstName: 'Juan', teeColor: 'YELLOW' }, vi.fn());
    });
    await waitFor(() =>
      expect(registraElFallo).toHaveBeenCalledWith(
        'asistente-quitar-sitio',
        fallo,
      ),
    );
    expect(registraElFallo).toHaveBeenCalledWith(
      'asistente-confirmar-sitio',
      fallo,
    );
    unmount();
    await waitFor(() =>
      expect(registraElFallo).toHaveBeenCalledWith(
        'asistente-borrar-al-salir',
        fallo,
      ),
    );
    // Solo su sitio y el error: ni nombre, ni teléfono, ni enlace
    for (const argumentos of registraElFallo.mock.calls) {
      expect(argumentos).toHaveLength(2);
      expect(JSON.stringify(argumentos)).not.toMatch(/Juan|600|https/);
    }
  });

  it('B3c: si no se puede borrar la guardada vieja (otros ajustes), también', async () => {
    const fallo = Object.assign(new Error('x'), { status: 500 });
    casos.borra.mockRejectedValue(fallo);
    const { result } = await conUnaGuardada();
    act(() => result.current.cierra());
    ajustes = { golfCourseId: 'c2' };
    act(() => result.current.abre(false));
    await waitFor(() =>
      expect(registraElFallo).toHaveBeenCalledWith(
        'asistente-borrar-vieja',
        fallo,
      ),
    );
  });

  it('B3b: si preparar falla, también', async () => {
    const fallo = Object.assign(new Error('x'), { status: 503 });
    casos.prepara.mockRejectedValue(fallo);
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('fallo'));
    expect(registraElFallo).toHaveBeenCalledWith(
      'asistente-preparar-sitio',
      fallo,
    );
  });

  // Revisión de CodeRabbit (PR #177)
  const de404 = () =>
    Object.assign(new Error('x'), { status: 404, deLaApi: true });
  const sinRespuesta = () => Object.assign(new Error('x'), { status: 503 });

  it('C1: mandada a empezar, ni cancelar ni salir la borran; si dijo que no, sí', async () => {
    const { result, unmount } = await conUnaGuardada();
    act(() => result.current.empieza());
    expect(result.current.bloqueada()).toBe(true);
    let dicho;
    await act(async () => {
      dicho = await result.current.borra();
    });
    expect(dicho).toBe('bloqueado');
    expect(casos.borra).not.toHaveBeenCalled();
    act(() => result.current.noEmpezo());
    expect(result.current.bloqueada()).toBe(false);
    unmount();
    await waitFor(() => expect(casos.borra).toHaveBeenCalledTimes(1));
  });

  it('C1b: en vuelo, al salir tampoco se borra', async () => {
    const { result, unmount } = await conUnaGuardada();
    act(() => result.current.empieza());
    unmount();
    await act(async () => {});
    expect(casos.borra).not.toHaveBeenCalled();
  });

  it('C2: un 404 que no viene de la API no cuenta como quitado', async () => {
    casos.quita.mockRejectedValue(
      Object.assign(new Error('x'), { status: 404 }),
    );
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    act(() => result.current.cierra());
    await waitFor(() => expect(casos.quita).toHaveBeenCalledTimes(2));
    casos.quita.mockResolvedValue(undefined);
    let habia;
    await act(async () => {
      habia = await result.current.antesDeEmpezar();
    });
    expect(habia).toBe(true);
  });

  it('C3: un pendiente cuyo segundo intento dice que ya no está sale de pendientes', async () => {
    casos.quita
      .mockRejectedValueOnce(sinRespuesta())
      .mockRejectedValueOnce(sinRespuesta());
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    act(() => result.current.cierra());
    await waitFor(() => expect(casos.quita).toHaveBeenCalledTimes(2));
    casos.quita
      .mockRejectedValueOnce(sinRespuesta())
      .mockRejectedValueOnce(de404());
    await act(async () => {
      await result.current.antesDeEmpezar();
    });
    expect(casos.quita).toHaveBeenCalledTimes(4);
    let habia;
    await act(async () => {
      habia = await result.current.antesDeEmpezar();
    });
    expect(habia).toBe(false);
    expect(casos.quita).toHaveBeenCalledTimes(4);
  });

  it('C4: un guardado sin respuesta clara pudo crearse: cancelar la borra; un 4xx, no', async () => {
    casos.guarda.mockRejectedValueOnce(sinRespuesta());
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('fallo'));
    const dudosa = casos.guarda.mock.calls[0][0].quickMatchId;
    expect(result.current.hayGuardada).toBe(false);
    await act(async () => {
      await result.current.borra();
    });
    expect(casos.borra).toHaveBeenCalledWith(dudosa);
    casos.guarda.mockRejectedValueOnce(
      Object.assign(new Error('x'), { status: 422 }),
    );
    act(() => result.current.reintenta(false));
    await waitFor(() => expect(casos.guarda).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('fallo'));
    const rechazada = casos.guarda.mock.calls[1][0].quickMatchId;
    await act(async () => {
      await result.current.borra();
    });
    expect(casos.borra).not.toHaveBeenCalledWith(rechazada);
  });

  it('C4b: sustituirla (otros ajustes) también borra la dudosa', async () => {
    casos.guarda.mockRejectedValueOnce(sinRespuesta());
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('fallo'));
    const dudosa = casos.guarda.mock.calls[0][0].quickMatchId;
    act(() => result.current.reintenta(false));
    await waitFor(() => expect(casos.borra).toHaveBeenCalledWith(dudosa));
  });

  it('C5: si su enlace falla con el formulario ya cerrado, el sitio se quita', async () => {
    const enlace = diferido();
    casos.enlace.mockReturnValue(enlace.promesa);
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(casos.enlace).toHaveBeenCalled());
    const [id, sitio] = casos.prepara.mock.calls[0];
    act(() => result.current.cierra());
    await act(async () => {
      enlace.falla(new Error('x'));
    });
    await waitFor(() => expect(casos.quita).toHaveBeenCalledWith(id, sitio));
    expect(casos.quita).toHaveBeenCalledTimes(1);
  });

  it('C6: cada pendiente se quita de SU partida', async () => {
    casos.quita
      .mockRejectedValueOnce(sinRespuesta())
      .mockRejectedValueOnce(sinRespuesta());
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    const [primera, sitio] = casos.prepara.mock.calls[0];
    act(() => result.current.cierra());
    await waitFor(() => expect(casos.quita).toHaveBeenCalledTimes(2));
    ajustes = { golfCourseId: 'c2' };
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    expect(result.current.idGuardada).not.toBe(primera);
    await act(async () => {
      await result.current.antesDeEmpezar();
    });
    expect(casos.quita).toHaveBeenLastCalledWith(primera, sitio);
  });

  it('C7: preparar el sitio sin respuesta: pudo crearse y se quita; un 4xx, no', async () => {
    casos.prepara.mockRejectedValueOnce(sinRespuesta());
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('fallo'));
    const [id, sitio] = casos.prepara.mock.calls[0];
    await waitFor(() => expect(casos.quita).toHaveBeenCalledWith(id, sitio));
    casos.prepara.mockRejectedValueOnce(
      Object.assign(new Error('x'), { status: 409 }),
    );
    act(() => result.current.reintenta(false));
    await waitFor(() => expect(casos.prepara).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('fallo'));
    expect(casos.quita).toHaveBeenCalledTimes(1);
  });

  it('C8: empezar espera también a lo que se está quitando', async () => {
    const quitado = diferido();
    casos.quita.mockReturnValueOnce(quitado.promesa);
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    act(() => result.current.cierra());
    await waitFor(() => expect(casos.quita).toHaveBeenCalledTimes(1));
    let listo = false;
    let espera;
    act(() => {
      espera = result.current.antesDeEmpezar().then(() => {
        listo = true;
      });
    });
    await act(async () => {});
    expect(listo).toBe(false);
    await act(async () => {
      quitado.suelta();
      await espera;
    });
    expect(listo).toBe(true);
  });

  // Pasada del Kind (16 dic 2026)
  it('K1: en parejas, el sitio se prepara con su equipo; reintentar, con el de ahora', async () => {
    casos.enlace.mockRejectedValueOnce(new Error('x'));
    const { result } = monta();
    act(() => result.current.abre(false, 'B'));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('fallo'));
    expect(casos.prepara.mock.calls[0][2]).toBe('B');
    act(() => result.current.reintenta(false, 'A'));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    expect(casos.prepara.mock.calls[1][2]).toBe('A');
  });

  it('K2: reintentar espera a que se quite el sitio de antes (la última plaza)', async () => {
    casos.enlace.mockRejectedValueOnce(new Error('x'));
    const quitado = diferido();
    casos.quita.mockReturnValueOnce(quitado.promesa);
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('fallo'));
    act(() => result.current.reintenta(false));
    await waitFor(() => expect(casos.quita).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(result.current.sitio?.estado).toBe('preparando');
    expect(casos.prepara).toHaveBeenCalledTimes(1);
    await act(async () => {
      quitado.suelta();
    });
    await waitFor(() => expect(casos.prepara).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
  });

  it('K2b: si se cierra mientras se quita el de antes, ya no se prepara', async () => {
    casos.enlace.mockRejectedValueOnce(new Error('x'));
    const quitado = diferido();
    casos.quita.mockReturnValueOnce(quitado.promesa);
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('fallo'));
    act(() => result.current.reintenta(false));
    act(() => result.current.cierra());
    await act(async () => {
      quitado.suelta();
    });
    await act(async () => {});
    expect(casos.prepara).toHaveBeenCalledTimes(1);
    expect(result.current.sitio).toBeNull();
  });

  it.each([
    ['TOO_MANY_REQUESTS', true, false],
    ['LIMIT_REACHED', false, true],
  ])(
    'K3: el 429 de su enlace (%s, envuelto): demasiadas %s, tope del día %s',
    async (problema, demasiadas, topeDelDia) => {
      casos.enlace.mockRejectedValueOnce(
        Object.assign(new Error('x'), { problem: problema }),
      );
      const { result } = monta();
      act(() => result.current.abre(false));
      await waitFor(() => expect(result.current.sitio?.estado).toBe('fallo'));
      expect(result.current.sitio.demasiadas).toBe(demasiadas);
      expect(result.current.sitio.topeDelDia).toBe(topeDelDia);
    },
  );

  // Reservar otro sitio espera a lo que se está quitando (revisiones)
  it('K4: WhatsApp → a mano → WhatsApp en la última plaza: reserva tras quitar el de antes', async () => {
    const quitado = diferido();
    casos.quita.mockReturnValueOnce(quitado.promesa);
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    act(() => result.current.cierra());
    act(() => result.current.abre(false));
    await waitFor(() => expect(casos.quita).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(casos.prepara).toHaveBeenCalledTimes(1);
    await act(async () => {
      quitado.suelta();
    });
    await waitFor(() => expect(casos.prepara).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
  });

  it('K5: reservar sin respuesta (5xx): reintentar espera a que se quite el dudoso', async () => {
    casos.prepara.mockRejectedValueOnce(
      Object.assign(new Error('x'), { status: 503 }),
    );
    const quitado = diferido();
    casos.quita.mockReturnValueOnce(quitado.promesa);
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('fallo'));
    await waitFor(() => expect(casos.quita).toHaveBeenCalledTimes(1));
    act(() => result.current.reintenta(false));
    await act(async () => {});
    expect(casos.prepara).toHaveBeenCalledTimes(1);
    await act(async () => {
      quitado.suelta();
    });
    await waitFor(() => expect(casos.prepara).toHaveBeenCalledTimes(2));
  });

  it('K6: reintentar dos veces seguidas reserva un solo sitio más', async () => {
    casos.enlace.mockRejectedValueOnce(new Error('x'));
    const quitado = diferido();
    casos.quita.mockReturnValueOnce(quitado.promesa);
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('fallo'));
    act(() => result.current.reintenta(false));
    act(() => result.current.reintenta(false));
    await act(async () => {
      quitado.suelta();
    });
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    expect(casos.prepara).toHaveBeenCalledTimes(2);
  });

  it('K7: si se borra la partida mientras espera, no reserva', async () => {
    const quitado = diferido();
    casos.quita.mockReturnValueOnce(quitado.promesa);
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    act(() => result.current.cierra());
    act(() => result.current.abre(false));
    await act(async () => {
      await result.current.borra();
    });
    await act(async () => {
      quitado.suelta();
    });
    await act(async () => {});
    expect(casos.prepara).toHaveBeenCalledTimes(1);
    expect(result.current.sitio).toBeNull();
  });

  it('K7b: con el borrado en vuelo, reservar espera a saber cómo acaba', async () => {
    const quitado = diferido();
    casos.quita.mockReturnValueOnce(quitado.promesa);
    const borrado = diferido();
    casos.borra.mockReturnValueOnce(borrado.promesa);
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('listo'));
    act(() => result.current.cierra());
    act(() => result.current.abre(false));
    let cancelado;
    act(() => {
      cancelado = result.current.borra().catch(() => 'fallo');
    });
    await act(async () => {
      quitado.suelta();
    });
    await act(async () => {});
    expect(casos.prepara).toHaveBeenCalledTimes(1);
    // No se pudo borrar: la partida sigue y ya se reserva
    await act(async () => {
      borrado.falla(new Error('x'));
      await cancelado;
    });
    await waitFor(() => expect(casos.prepara).toHaveBeenCalledTimes(2));
  });

  it('K8: si la web rechaza reservar antes de mandarlo (validación), no se intenta quitar', async () => {
    casos.prepara.mockRejectedValueOnce(
      Object.assign(new Error('x'), { noSeHizo: true }),
    );
    const { result } = monta();
    act(() => result.current.abre(false));
    await waitFor(() => expect(result.current.sitio?.estado).toBe('fallo'));
    await act(async () => {});
    expect(casos.quita).not.toHaveBeenCalled();
  });

  it('K9: el fallo dice si el sitio llegó a reservarse', async () => {
    casos.enlace.mockRejectedValueOnce(new Error('x'));
    const uno = monta();
    act(() => uno.result.current.abre(false));
    await waitFor(() => expect(uno.result.current.sitio?.estado).toBe('fallo'));
    expect(uno.result.current.sitio.reservado).toBe(true);
    casos.prepara.mockRejectedValueOnce(
      Object.assign(new Error('x'), { status: 409 }),
    );
    const dos = monta();
    act(() => dos.result.current.abre(false));
    await waitFor(() => expect(dos.result.current.sitio?.estado).toBe('fallo'));
    expect(dos.result.current.sitio.reservado).toBe(false);
  });
});
