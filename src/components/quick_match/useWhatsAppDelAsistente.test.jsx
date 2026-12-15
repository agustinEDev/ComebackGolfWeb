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
const casos = vi.hoisted(() => ({
  guarda: vi.fn(),
  prepara: vi.fn(),
  borra: vi.fn(),
  quita: vi.fn(),
  confirma: vi.fn(),
  enlace: vi.fn(),
}));
vi.mock('../../composition/enlacesDeInvitacion', () => ({
  getMyInviteLinkUseCase: { execute: (...a) => casos.enlace(...a) },
  invitarDesdeElAsistenteUseCase: {
    guardaLaPartida: (...a) => casos.guarda(...a),
    preparaUnSitio: (...a) => casos.prepara(...a),
    confirmaElSitio: (...a) => casos.confirma(...a),
    quitaElSitio: (...a) => casos.quita(...a),
    borraLaPartida: (...a) => casos.borra(...a),
  },
}));

const { useWhatsAppDelAsistente } = await import('./useWhatsAppDelAsistente');

const monta = () =>
  renderHook(() =>
    useWhatsAppDelAsistente({
      ajustesDeLaPartida: () => ({ golfCourseId: 'c1' }),
      campo: 'Abama',
    }),
  );

describe('useWhatsAppDelAsistente', () => {
  let abre;
  beforeEach(() => {
    vi.clearAllMocks();
    for (const f of ['guarda', 'prepara', 'borra', 'quita', 'confirma'])
      casos[f].mockResolvedValue(undefined);
    casos.enlace.mockResolvedValue({ url: 'https://x/i/t' });
    abre = vi.spyOn(globalThis, 'open').mockReturnValue(null);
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

  it('con invitados se reutiliza la guardada; sin ellos, se borra y se guarda otra', async () => {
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
    // Sin invitados (se quitó): otra, y la de antes se borra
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
      Object.assign(new Error('x'), { status: 404 }),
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
      .mockRejectedValueOnce(Object.assign(new Error('x'), { status: 404 }));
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
});
