import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { StrictMode, createElement } from 'react';
import { CompartidoError } from '../../domain/value_objects/Compartido';

/**
 * Lo que hace la hoja de compartir (ADR-068, casos F): un compartido POR TEMA, que
 * es lo que lleva el enlace, creado cuando hace falta.
 *
 *   #   | situación                                   | qué pasa
 *   ----|---------------------------------------------|---------------------------------------
 *   H1  | al abrir                                    | crea el del tema de la app (su idioma y
 *       |                                             | su zona) y descarga su imagen; lista
 *   H1b | con la app en oscuro                        | el oscuro
 *   H2  | elegir el otro tema                         | crea (una vez) el de ese tema y su
 *       |                                             | imagen; mientras, la de antes (sin
 *       |                                             | parpadeo); volver no pide nada
 *   H3  | copiar y enviar tras cambiar de tema        | el enlace y la imagen del tema elegido
 *   H4  | en el ordenador                             | «Enviar» no espera a la imagen
 *   H5  | la hoja falla de verdad                     | devuelve 'fallo' sin copiar nada (tras
 *       |                                             | esperar, Safari ya no deja)
 *   H6  | crear falla                                 | su problema; sin imagen
 *   H6b | reintentar                                  | vuelve a crear
 *   H7  | la imagen falla / no hay ruta               | IMAGE (se reintenta) / NO_IMAGE
 *   H8  | al cerrar                                   | suelta las direcciones locales
 *   H9  | volver a abrir (misma memoria)              | reutiliza lo creado y la imagen
 *   H10 | StrictMode (el efecto dos veces)            | un solo POST
 *   H11 | otra petición con la misma memoria          | la suya: nunca lo de otra
 *   H12 | en la app, la imagen falla o no la hay      | «Enviar» sigue: texto y enlace por su
 *       | (IMAGE / NO_IMAGE)                          | hoja nativa, nunca bloqueado
 *   H12b| en el navegador, igual                      | espera, como antes (H7)
 *   H12c| en la app, otro problema (crear falla)      | sin enlace no hay nada que mandar
 */
const casos = vi.hoisted(() => ({ crear: vi.fn(), imagen: vi.fn() }));
vi.mock('../../composition/compartidos', () => ({
  crearCompartidoUseCase: { execute: (...a) => casos.crear(...a) },
  imagenDelCompartidoUseCase: { execute: (...a) => casos.imagen(...a) },
}));
const compartir = vi.hoisted(() => ({
  imagen: vi.fn(),
  copiar: vi.fn(),
  conHoja: true,
  deLaApp: false,
}));
vi.mock('../../utils/compartirEnlace', () => ({
  compartirImagen: (...a) => compartir.imagen(...a),
  copiarEnlace: (...a) => compartir.copiar(...a),
  // Con hoja (la de la app o la del móvil) se espera a la imagen
  seComparteLaImagen: () => compartir.conHoja,
}));
vi.mock('../../utils/compartirDelMovil', () => ({
  hayCompartirDeLaApp: () => compartir.deLaApp,
}));

const { useHojaDeCompartir } = await import('./useHojaDeCompartir');

const REF = { light: 'A'.repeat(32), dark: 'B'.repeat(32) };
const ruta = (tema) => `/api/v1/shares/${REF[tema]}/image/v1/${tema}.png`;
const creado = (tema) => ({
  url: `https://www.comebackgolf.com/c/${REF[tema]}`,
  mensaje: `Mira ${tema}`,
  rutasDeLaImagen: { light: ruta('light'), dark: ruta('dark') },
});
const PIDE = {
  kind: 'SCORECARD',
  scope: 'QUICK_MATCH',
  targetId: 'q1',
  subjectId: 'p1',
};
const blobs = {
  light: new globalThis.Blob(['l'], { type: 'image/png' }),
  dark: new globalThis.Blob(['d'], { type: 'image/png' }),
};

beforeEach(() => {
  vi.clearAllMocks();
  compartir.conHoja = true;
  compartir.deLaApp = false;
  vi.stubGlobal('URL', {
    ...globalThis.URL,
    createObjectURL: vi.fn((b) => `blob:${b === blobs.light ? 'l' : 'd'}`),
    revokeObjectURL: vi.fn(),
  });
  casos.crear.mockImplementation(({ theme }) => Promise.resolve(creado(theme)));
  casos.imagen.mockImplementation((r) =>
    Promise.resolve(r.endsWith('light.png') ? blobs.light : blobs.dark),
  );
  compartir.imagen.mockResolvedValue('compartido');
  compartir.copiar.mockResolvedValue(true);
});
afterEach(() => vi.unstubAllGlobals());

const opciones = (extra = {}) => ({
  peticion: PIDE,
  temaInicial: 'light',
  idioma: 'es',
  zona: 'Europe/Madrid',
  memoria: {},
  ...extra,
});
// La memoria del botón es la misma en cada render (un `useRef` en la app)
const abre = (extra = {}) => {
  const fijas = opciones(extra);
  return renderHook(() => useHojaDeCompartir(fijas));
};

describe('useHojaDeCompartir', () => {
  it('H1: crea el del tema de la app y descarga su imagen', async () => {
    const { result } = abre();
    await waitFor(() => expect(result.current.lista).toBe(true));
    expect(casos.crear).toHaveBeenCalledTimes(1);
    expect(casos.crear).toHaveBeenCalledWith({
      ...PIDE,
      theme: 'light',
      language: 'es',
      timeZone: 'Europe/Madrid',
    });
    expect(casos.imagen).toHaveBeenCalledWith(ruta('light'));
    expect(result.current.url).toBe(creado('light').url);
    expect(result.current.vista).toBe('blob:l');
    expect(result.current.problema).toBeNull();
  });

  it('H1b: con la app en oscuro, el oscuro', async () => {
    const { result } = abre({ temaInicial: 'dark' });
    await waitFor(() => expect(result.current.lista).toBe(true));
    expect(casos.crear).toHaveBeenCalledWith(
      expect.objectContaining({ theme: 'dark' }),
    );
    expect(casos.imagen).toHaveBeenCalledWith(ruta('dark'));
    expect(result.current.url).toBe(creado('dark').url);
  });

  it('H2: el otro tema se crea una vez; mientras, la imagen de antes', async () => {
    let suelta;
    casos.crear.mockImplementation(({ theme }) =>
      theme === 'light'
        ? Promise.resolve(creado('light'))
        : new Promise((r) => {
            suelta = () => r(creado('dark'));
          }),
    );
    const { result } = abre();
    await waitFor(() => expect(result.current.lista).toBe(true));
    act(() => result.current.elige('dark'));
    expect(result.current.tema).toBe('dark');
    expect(result.current.lista).toBe(false);
    expect(result.current.url).toBeNull();
    expect(result.current.vista).toBe('blob:l');
    await act(async () => suelta());
    await waitFor(() => expect(result.current.lista).toBe(true));
    expect(result.current.vista).toBe('blob:d');
    act(() => result.current.elige('light'));
    expect(result.current.lista).toBe(true);
    expect(casos.crear).toHaveBeenCalledTimes(2);
    expect(casos.imagen).toHaveBeenCalledTimes(2);
  });

  it('H3: copiar y enviar llevan el enlace y la imagen del tema elegido', async () => {
    const { result } = abre();
    await waitFor(() => expect(result.current.lista).toBe(true));
    act(() => result.current.elige('dark'));
    await waitFor(() => expect(result.current.lista).toBe(true));
    await act(async () => result.current.copia());
    expect(compartir.copiar).toHaveBeenCalledWith(creado('dark').url);
    await act(async () => result.current.envia());
    expect(compartir.imagen).toHaveBeenCalledWith({
      imagen: blobs.dark,
      mensaje: 'Mira dark',
      url: creado('dark').url,
    });
  });

  it('H4: en el ordenador, «Enviar» no espera a la imagen (WhatsApp Web)', async () => {
    compartir.conHoja = false;
    casos.imagen.mockReturnValue(new Promise(() => {}));
    const { result } = abre();
    await waitFor(() => expect(result.current.lista).toBe(true));
    await act(async () => result.current.envia());
    expect(compartir.imagen).toHaveBeenCalledWith({
      imagen: null,
      mensaje: 'Mira light',
      url: creado('light').url,
    });
  });

  it('H5: si la hoja falla de verdad, devuelve el fallo sin copiar', async () => {
    compartir.imagen.mockResolvedValue('fallo');
    const { result } = abre();
    await waitFor(() => expect(result.current.lista).toBe(true));
    let como;
    await act(async () => {
      como = await result.current.envia();
    });
    expect(como).toBe('fallo');
    expect(compartir.copiar).not.toHaveBeenCalled();
  });

  it.each([
    ['LIMIT_REACHED'],
    ['TOO_MANY_REQUESTS'],
    ['NOT_AVAILABLE'],
    ['NOT_SUPPORTED'],
    ['OFFLINE'],
  ])('H6: crear falla con %s', async (problema) => {
    casos.crear.mockRejectedValue(new CompartidoError(problema));
    const { result } = abre();
    await waitFor(() => expect(result.current.problema).toBe(problema));
    expect(result.current.lista).toBe(false);
    expect(casos.imagen).not.toHaveBeenCalled();
  });

  it('H6b: reintentar vuelve a crear', async () => {
    casos.crear.mockRejectedValueOnce(new CompartidoError('UNKNOWN'));
    const memoria = {};
    const { result } = abre({ memoria });
    await waitFor(() => expect(result.current.problema).toBe('UNKNOWN'));
    act(() => result.current.reintenta());
    await waitFor(() => expect(result.current.lista).toBe(true));
    expect(casos.crear).toHaveBeenCalledTimes(2);
  });

  it('H7: si la imagen falla, IMAGE; reintentar solo la vuelve a pedir', async () => {
    casos.imagen.mockRejectedValueOnce(new CompartidoError('UNKNOWN'));
    const { result } = abre();
    await waitFor(() => expect(result.current.problema).toBe('IMAGE'));
    expect(result.current.lista).toBe(false);
    act(() => result.current.reintenta());
    await waitFor(() => expect(result.current.lista).toBe(true));
    expect(casos.crear).toHaveBeenCalledTimes(1);
    expect(casos.imagen).toHaveBeenCalledTimes(2);
  });

  it('H7: sin ruta de la imagen, NO_IMAGE sin pedirla', async () => {
    casos.crear.mockResolvedValue({
      ...creado('light'),
      rutasDeLaImagen: { light: null, dark: null },
    });
    const { result } = abre();
    await waitFor(() => expect(result.current.problema).toBe('NO_IMAGE'));
    expect(casos.imagen).not.toHaveBeenCalled();
  });

  it('H8: al cerrar suelta las direcciones locales', async () => {
    const { result, unmount } = abre();
    await waitFor(() => expect(result.current.lista).toBe(true));
    unmount();
    expect(globalThis.URL.revokeObjectURL).toHaveBeenCalledWith('blob:l');
  });

  it('H9: volver a abrir con la misma memoria reutiliza lo creado', async () => {
    const memoria = {};
    const primera = abre({ memoria });
    await waitFor(() => expect(primera.result.current.lista).toBe(true));
    primera.unmount();
    const segunda = abre({ memoria });
    await waitFor(() => expect(segunda.result.current.lista).toBe(true));
    expect(casos.crear).toHaveBeenCalledTimes(1);
    expect(casos.imagen).toHaveBeenCalledTimes(1);
    expect(segunda.result.current.url).toBe(creado('light').url);
  });

  it('H11: con la misma memoria, otra petición nunca reutiliza lo de otra', async () => {
    const memoria = {};
    const primera = abre({ memoria });
    await waitFor(() => expect(primera.result.current.lista).toBe(true));
    primera.unmount();
    const otra = abre({ memoria, peticion: { ...PIDE, subjectId: 'p2' } });
    await waitFor(() => expect(otra.result.current.lista).toBe(true));
    expect(casos.crear).toHaveBeenCalledTimes(2);
    expect(casos.crear).toHaveBeenLastCalledWith(
      expect.objectContaining({ subjectId: 'p2' }),
    );
    expect(casos.imagen).toHaveBeenCalledTimes(2);
  });

  it('H10: en StrictMode, un solo POST', async () => {
    const fijas = opciones();
    const { result } = renderHook(() => useHojaDeCompartir(fijas), {
      wrapper: ({ children }) => createElement(StrictMode, null, children),
    });
    await waitFor(() => expect(result.current.lista).toBe(true));
    expect(casos.crear).toHaveBeenCalledTimes(1);
  });

  it('H12: en la app, si la imagen falla, «Enviar» manda el texto y el enlace', async () => {
    compartir.deLaApp = true;
    casos.imagen.mockRejectedValue(new CompartidoError('UNKNOWN'));
    const { result } = abre();
    await waitFor(() => expect(result.current.problema).toBe('IMAGE'));
    expect(result.current.lista).toBe(true);
    await act(async () => result.current.envia());
    expect(compartir.imagen).toHaveBeenCalledWith({
      imagen: null,
      mensaje: 'Mira light',
      url: creado('light').url,
    });
  });

  it('H12: en la app, sin ruta de la imagen, también', async () => {
    compartir.deLaApp = true;
    casos.crear.mockResolvedValue({
      ...creado('light'),
      rutasDeLaImagen: { light: null, dark: null },
    });
    const { result } = abre();
    await waitFor(() => expect(result.current.problema).toBe('NO_IMAGE'));
    expect(result.current.lista).toBe(true);
  });

  it('H12b: en el navegador, si la imagen falla, espera (como antes)', async () => {
    casos.imagen.mockRejectedValue(new CompartidoError('UNKNOWN'));
    const { result } = abre();
    await waitFor(() => expect(result.current.problema).toBe('IMAGE'));
    expect(result.current.lista).toBe(false);
  });

  it('H12c: en la app, si crear falla, no hay nada que mandar', async () => {
    compartir.deLaApp = true;
    casos.crear.mockRejectedValue(new CompartidoError('UNKNOWN'));
    const { result } = abre();
    await waitFor(() => expect(result.current.problema).toBe('UNKNOWN'));
    expect(result.current.lista).toBe(false);
  });
});
