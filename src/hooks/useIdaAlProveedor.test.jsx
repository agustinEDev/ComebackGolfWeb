import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useIdaAlProveedor, MARGEN_SIN_SALIR_MS } from './useIdaAlProveedor';
import { MARGEN_AL_VOLVER_MS } from './useVueltaSinEntrar';

/**
 * La ida a un proveedor (Apple o Google) que sale de la página: una sola a la
 * vez, y que no se quede «en marcha» para siempre si la página no se fue
 * (doble toque en el móvil, 2.100.0; revisión de eb3b43fa).
 *
 *   #    caso                                            | se espera
 *   -----|-----------------------------------------------|----------------------------------------
 *   H1   empieza dos veces seguidas                      | la segunda, false; una sola ida
 *   H2   libera                                          | se puede empezar otra vez
 *   H3   la página no se va y sigue a la vista           | a los MARGEN ms, libre; avisa (alVolverSinSalir)
 *   H4   pagehide                                        | la página se va: nunca se libera
 *   H5   beforeunload y la navegación se cancela         | no se libera al primer plazo; sí al plazo
 *                                                       | alargado desde el beforeunload
 *   H6   oculta al cumplirse (la pestaña de Android)     | no se libera; al volver a verse, tras el
 *                                                       | margen de useVueltaSinEntrar, sí
 *   H7   vigilar la salida ya desmontado                 | no arma nada
 *   H8   desmontado con el plazo armado                  | sin temporizadores
 *   H9   volver atrás con la página guardada (bfcache)   | libre y avisa; un pageshow normal, no
 *   H10  sin vigilar la vuelta (hoja nativa)            | ni bfcache ni la vuelta lo liberan
 *   H11  lo guardado para la ida                        | liberar no toca nada guardado (el
 *                                                       | state y el nonce siguen valiendo)
 *   H12  datos móviles lentos: 5 s sin irse              | aún en marcha (el margen es de 10 s)
 */
let visibilidad = 'visible';
const cambiaLaVisibilidad = (valor) => {
  visibilidad = valor;
  act(() => {
    document.dispatchEvent(new window.Event('visibilitychange'));
  });
};
const evento = (nombre, extra = {}) =>
  act(() => {
    globalThis.dispatchEvent(Object.assign(new window.Event(nombre), extra));
  });
const pasa = (ms) => act(() => vi.advanceTimersByTime(ms));

describe('useIdaAlProveedor', () => {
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
    sessionStorage.clear();
  });

  const monta = (opciones) =>
    renderHook((props) => useIdaAlProveedor(props), {
      initialProps: opciones,
    });

  const salio = (result) => {
    let empezo;
    act(() => {
      empezo = result.current.empieza();
    });
    act(() => result.current.vigilaLaSalida());
    return empezo;
  };

  it('H1-H2 una sola ida a la vez, hasta liberarla', () => {
    const { result } = monta();
    let primera;
    let segunda;
    act(() => {
      primera = result.current.empieza();
      segunda = result.current.empieza();
    });
    expect(primera).toBe(true);
    expect(segunda).toBe(false);
    expect(result.current.yendo).toBe(true);
    act(() => result.current.libera());
    expect(result.current.yendo).toBe(false);
    let otra;
    act(() => {
      otra = result.current.empieza();
    });
    expect(otra).toBe(true);
  });

  it('H3 si la página no se va, se libera al cabo del margen y avisa', () => {
    const alVolverSinSalir = vi.fn();
    const { result } = monta({ alVolverSinSalir });
    salio(result);
    pasa(MARGEN_SIN_SALIR_MS - 1);
    expect(result.current.yendo).toBe(true);
    pasa(1);
    expect(result.current.yendo).toBe(false);
    expect(alVolverSinSalir).toHaveBeenCalledOnce();
  });

  it('H4 si la página se va (pagehide), nunca', () => {
    const { result } = monta();
    salio(result);
    evento('pagehide');
    pasa(MARGEN_SIN_SALIR_MS * 3);
    expect(result.current.yendo).toBe(true);
  });

  it('H5 beforeunload alarga el plazo; si la navegación se cancela, se libera después', () => {
    const { result } = monta();
    salio(result);
    pasa(MARGEN_SIN_SALIR_MS - 1000);
    evento('beforeunload');
    pasa(1000);
    expect(result.current.yendo).toBe(true);
    pasa(MARGEN_SIN_SALIR_MS - 1000);
    expect(result.current.yendo).toBe(false);
  });

  it('H6 oculta al cumplirse (pestaña de Android): solo al volver a verse', () => {
    const { result } = monta();
    salio(result);
    cambiaLaVisibilidad('hidden');
    pasa(MARGEN_SIN_SALIR_MS * 2);
    expect(result.current.yendo).toBe(true);
    cambiaLaVisibilidad('visible');
    pasa(MARGEN_AL_VOLVER_MS - 1);
    expect(result.current.yendo).toBe(true);
    pasa(1);
    expect(result.current.yendo).toBe(false);
  });

  it('H7 vigilar la salida ya desmontado no arma nada', () => {
    const { result, unmount } = monta();
    act(() => {
      result.current.empieza();
    });
    const vigila = result.current.vigilaLaSalida;
    unmount();
    vigila();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('H8 desmontado con el plazo armado: sin temporizadores', () => {
    const { result, unmount } = monta();
    salio(result);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('H9 volver atrás con la página guardada la libera; un pageshow normal, no', () => {
    const alVolverSinSalir = vi.fn();
    const { result } = monta({ alVolverSinSalir });
    salio(result);
    evento('pageshow', { persisted: false });
    expect(result.current.yendo).toBe(true);
    evento('pageshow', { persisted: true });
    expect(result.current.yendo).toBe(false);
    expect(alVolverSinSalir).toHaveBeenCalledOnce();
  });

  it('H10 sin vigilar la vuelta, ni bfcache ni la vuelta la liberan', () => {
    const { result } = monta({ vigilaLaVuelta: false });
    act(() => {
      result.current.empieza();
    });
    evento('pageshow', { persisted: true });
    cambiaLaVisibilidad('hidden');
    cambiaLaVisibilidad('visible');
    pasa(MARGEN_AL_VOLVER_MS * 2);
    expect(result.current.yendo).toBe(true);
  });

  it('H11 liberar no toca lo guardado para la ida', () => {
    sessionStorage.setItem('apple_oauth_state', 'login:x');
    const { result } = monta();
    salio(result);
    pasa(MARGEN_SIN_SALIR_MS);
    expect(result.current.yendo).toBe(false);
    expect(sessionStorage.getItem('apple_oauth_state')).toBe('login:x');
  });

  it('H12 con datos móviles lentos, 5 s sin irse aún no la libera', () => {
    expect(MARGEN_SIN_SALIR_MS).toBe(10_000);
    const { result } = monta();
    salio(result);
    pasa(5_000);
    expect(result.current.yendo).toBe(true);
  });
});
