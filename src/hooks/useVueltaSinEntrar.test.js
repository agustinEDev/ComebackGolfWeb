import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  useVueltaSinEntrar,
  MARGEN_AL_VOLVER_MS,
  GRACIA_AL_IRSE_MS,
} from './useVueltaSinEntrar';

/**
 * Volver de Google sin haber entrado, dentro de la app de las tiendas (ADR-014).
 *
 *   U1  sin ida en marcha, la pagina vuelve a verse         | no avisa, ni escucha
 *   U2  con ida, vuelve a verse y pasa el margen             | avisa una vez
 *   U3  con ida, vuelve a verse y aun no paso el margen      | no avisa
 *   U4  con ida, se oculta                                   | no avisa
 *   U5  vuelve a verse y se oculta antes del margen          | no avisa (llego la vuelta)
 *   U6  desmontado antes del margen                          | no avisa, sin escuchas
 *   U7  la ida termina (deja de estar en marcha)             | no avisa
 *   U8  el aviso es el de ahora, no el del primer pintado    |
 *   U9  la pagina empieza a irse con la espera en marcha     | no avisa: llega la vuelta
 *   U10 empezo a irse y luego vuelve a verse (ida a Google)  | avisa, pasada la gracia
 *   U11 la ventana recupera el foco sin haberse ocultado     | avisa, pasado el margen
 */
let visibilidad = 'visible';
const cambia = (valor) => {
  visibilidad = valor;
  act(() => {
    document.dispatchEvent(new window.Event('visibilitychange'));
  });
};
const pasa = (ms) => act(() => vi.advanceTimersByTime(ms));

describe('useVueltaSinEntrar', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    visibilidad = 'visible';
    Object.defineProperty(document, 'visibilityState', {
      get: () => visibilidad,
      configurable: true,
    });
  });
  afterEach(() => {
    delete document.visibilityState;
    vi.useRealTimers();
  });

  it('U1: sin ida en marcha no escucha ni avisa', () => {
    const poner = vi.spyOn(document, 'addEventListener');
    const alVolver = vi.fn();
    renderHook(() => useVueltaSinEntrar(false, alVolver));

    cambia('hidden');
    cambia('visible');
    pasa(MARGEN_AL_VOLVER_MS * 2);

    expect(alVolver).not.toHaveBeenCalled();
    expect(poner).not.toHaveBeenCalledWith(
      'visibilitychange',
      expect.any(Function),
    );
    poner.mockRestore();
  });

  it('U2 y U3: avisa una vez, y solo pasado el margen', () => {
    const alVolver = vi.fn();
    renderHook(() => useVueltaSinEntrar(true, alVolver));

    cambia('hidden');
    cambia('visible');
    pasa(MARGEN_AL_VOLVER_MS - 1);
    expect(alVolver).not.toHaveBeenCalled();

    pasa(1);
    expect(alVolver).toHaveBeenCalledTimes(1);
  });

  it('el margen deja sitio a que la app cargue la vuelta de Google', () => {
    expect(MARGEN_AL_VOLVER_MS).toBeGreaterThanOrEqual(1000);
    expect(MARGEN_AL_VOLVER_MS).toBeLessThanOrEqual(3000);
  });

  it('U4: al ocultarse no avisa', () => {
    const alVolver = vi.fn();
    renderHook(() => useVueltaSinEntrar(true, alVolver));

    cambia('hidden');
    pasa(MARGEN_AL_VOLVER_MS * 2);

    expect(alVolver).not.toHaveBeenCalled();
  });

  it('U5: si se oculta otra vez antes del margen, no avisa', () => {
    const alVolver = vi.fn();
    renderHook(() => useVueltaSinEntrar(true, alVolver));

    cambia('visible');
    pasa(MARGEN_AL_VOLVER_MS - 1);
    cambia('hidden');
    pasa(MARGEN_AL_VOLVER_MS * 2);

    expect(alVolver).not.toHaveBeenCalled();
  });

  it('U6: desmontado antes del margen, ni avisa ni deja escuchas', () => {
    const quitar = vi.spyOn(document, 'removeEventListener');
    const alVolver = vi.fn();
    const { unmount } = renderHook(() => useVueltaSinEntrar(true, alVolver));

    cambia('visible');
    unmount();
    pasa(MARGEN_AL_VOLVER_MS * 2);

    expect(alVolver).not.toHaveBeenCalled();
    expect(quitar).toHaveBeenCalledWith(
      'visibilitychange',
      expect.any(Function),
    );
    quitar.mockRestore();
  });

  it('U7: si la ida deja de estar en marcha antes del margen, no avisa', () => {
    const alVolver = vi.fn();
    const { rerender } = renderHook(
      ({ saliendo }) => useVueltaSinEntrar(saliendo, alVolver),
      { initialProps: { saliendo: true } },
    );

    cambia('visible');
    rerender({ saliendo: false });
    pasa(MARGEN_AL_VOLVER_MS * 2);

    expect(alVolver).not.toHaveBeenCalled();
  });

  it('U8: avisa a la funcion del ultimo pintado', () => {
    const primera = vi.fn();
    const ultima = vi.fn();
    const { rerender } = renderHook(
      ({ alVolver }) => useVueltaSinEntrar(true, alVolver),
      { initialProps: { alVolver: primera } },
    );

    rerender({ alVolver: ultima });
    cambia('visible');
    pasa(MARGEN_AL_VOLVER_MS);

    expect(primera).not.toHaveBeenCalled();
    expect(ultima).toHaveBeenCalledTimes(1);
  });

  const empiezaAIrse = () =>
    act(() => {
      window.dispatchEvent(new window.Event('beforeunload'));
    });

  it('U9: si la pagina empieza a irse con la espera en marcha, no avisa', () => {
    // La vuelta buena: Android trae la app al frente y carga la vuelta de Google.
    // Con mala cobertura esta pagina sigue viva mas que el margen
    const alVolver = vi.fn();
    renderHook(() => useVueltaSinEntrar(true, alVolver));

    cambia('visible');
    pasa(MARGEN_AL_VOLVER_MS - 1);
    empiezaAIrse();
    pasa(GRACIA_AL_IRSE_MS * 3);

    expect(alVolver).not.toHaveBeenCalled();
  });

  it('U10: empezar a irse no es irse: al volver a verse avisa, pasada la gracia', () => {
    // La salida hacia Google tambien avisa de que la pagina empieza a irse, y en
    // la app no se va: si eso bastara para callar, el boton no volveria nunca
    const alVolver = vi.fn();
    renderHook(() => useVueltaSinEntrar(true, alVolver));

    empiezaAIrse();
    pasa(1000);
    cambia('hidden');
    cambia('visible');
    // A 1 s de empezar a irse: manda la gracia, no el margen
    pasa(GRACIA_AL_IRSE_MS - 1000 - 1);
    expect(alVolver).not.toHaveBeenCalled();
    pasa(1);
    expect(alVolver).toHaveBeenCalledTimes(1);
  });

  it('U10: pasada la gracia desde que empezo a irse, vuelve a mandar el margen', () => {
    const alVolver = vi.fn();
    renderHook(() => useVueltaSinEntrar(true, alVolver));

    empiezaAIrse();
    pasa(GRACIA_AL_IRSE_MS * 2);
    cambia('visible');
    pasa(MARGEN_AL_VOLVER_MS - 1);
    expect(alVolver).not.toHaveBeenCalled();
    pasa(1);
    expect(alVolver).toHaveBeenCalledTimes(1);
  });

  it('la gracia es mayor que el margen, y no eterna', () => {
    expect(GRACIA_AL_IRSE_MS).toBeGreaterThan(MARGEN_AL_VOLVER_MS);
    expect(GRACIA_AL_IRSE_MS).toBeLessThanOrEqual(10000);
  });

  it('U11: la ventana recupera el foco sin haberse ocultado: avisa igual', () => {
    // Dos ventanas a la vez en una tableta: la app nunca deja de verse
    const alVolver = vi.fn();
    renderHook(() => useVueltaSinEntrar(true, alVolver));

    act(() => {
      window.dispatchEvent(new window.Event('focus'));
    });
    pasa(MARGEN_AL_VOLVER_MS);

    expect(alVolver).toHaveBeenCalledTimes(1);
  });

  it('U11: el foco con la pagina oculta no avisa', () => {
    const alVolver = vi.fn();
    renderHook(() => useVueltaSinEntrar(true, alVolver));

    cambia('hidden');
    act(() => {
      window.dispatchEvent(new window.Event('focus'));
    });
    pasa(GRACIA_AL_IRSE_MS * 2);

    expect(alVolver).not.toHaveBeenCalled();
  });

  it('U6: desmontado, no deja ninguna de sus escuchas en la ventana', () => {
    const quitar = vi.spyOn(window, 'removeEventListener');
    const { unmount } = renderHook(() => useVueltaSinEntrar(true, vi.fn()));

    unmount();

    for (const evento of ['focus', 'beforeunload']) {
      expect(quitar, evento).toHaveBeenCalledWith(evento, expect.any(Function));
    }
    quitar.mockRestore();
  });
});
