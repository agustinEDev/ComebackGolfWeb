import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { CompartidoError } from '../../domain/value_objects/Compartido';

/**
 * Lo que hace la hoja de compartir (ADR-068, casos F).
 *
 *   #   | situación                                   | qué pasa
 *   ----|---------------------------------------------|---------------------------------------
 *   H1  | al abrir                                    | crea el compartido con el tema de la
 *       |                                             | app, el idioma y la zona; descarga la
 *       |                                             | imagen de ese tema; lista
 *   H2  | elegir el otro tema                         | descarga la otra; mientras, se sigue
 *       |                                             | viendo la de antes (sin parpadeo); lista
 *   H3  | volver al primero                           | no la vuelve a pedir
 *   H4  | enviar                                      | comparte la imagen del tema elegido
 *   H5  | la hoja falla de verdad                     | copia el enlace
 *   H6  | crear falla (429, 409, sin red, otro)       | su problema; sin imagen ni enviar
 *   H7  | la imagen falla                             | su problema; reintentar la vuelve a pedir
 *   H8  | al cerrar                                   | suelta las imágenes (object URL)
 */
const casos = vi.hoisted(() => ({ crear: vi.fn(), imagen: vi.fn() }));
vi.mock('../../composition/compartidos', () => ({
  crearCompartidoUseCase: { execute: (...a) => casos.crear(...a) },
  imagenDelCompartidoUseCase: { execute: (...a) => casos.imagen(...a) },
}));
const compartir = vi.hoisted(() => ({
  imagen: vi.fn(),
  copiar: vi.fn(),
}));
vi.mock('../../utils/compartirEnlace', () => ({
  compartirImagen: (...a) => compartir.imagen(...a),
  copiarEnlace: (...a) => compartir.copiar(...a),
}));

const { useHojaDeCompartir } = await import('./useHojaDeCompartir');

const RUTAS = {
  light: '/api/v1/shares/AbCdEfGhIjKlMnOpQrStUvWxYz012-_9/image/v1/light.png',
  dark: '/api/v1/shares/AbCdEfGhIjKlMnOpQrStUvWxYz012-_9/image/v1/dark.png',
};
const CREADO = {
  url: 'https://www.comebackgolf.com/c/AbCdEfGhIjKlMnOpQrStUvWxYz012-_9',
  mensaje: 'Mira:',
  rutasDeLaImagen: RUTAS,
};
const PIDE = {
  kind: 'SCORECARD',
  scope: 'QUICK_MATCH',
  targetId: 'q1',
  subjectId: 'p1',
};
const blobs = {
  light: new globalThis.Blob(['l']),
  dark: new globalThis.Blob(['d']),
};

let urls;
beforeEach(() => {
  vi.clearAllMocks();
  urls = [];
  vi.stubGlobal('URL', {
    ...globalThis.URL,
    createObjectURL: vi.fn((b) => {
      const u = `blob:${b === blobs.light ? 'claro' : 'oscuro'}`;
      urls.push(u);
      return u;
    }),
    revokeObjectURL: vi.fn(),
  });
  casos.crear.mockResolvedValue(CREADO);
  casos.imagen.mockImplementation((ruta) =>
    Promise.resolve(ruta === RUTAS.light ? blobs.light : blobs.dark),
  );
  compartir.imagen.mockResolvedValue('compartido');
  compartir.copiar.mockResolvedValue(true);
});
afterEach(() => vi.unstubAllGlobals());

const abre = (extra = {}) =>
  renderHook(() =>
    useHojaDeCompartir({
      peticion: PIDE,
      temaInicial: 'light',
      idioma: 'es',
      zona: 'Europe/Madrid',
      ...extra,
    }),
  );

describe('useHojaDeCompartir', () => {
  it('H1: crea con el tema de la app y descarga su imagen', async () => {
    const { result } = abre();
    await waitFor(() => expect(result.current.lista).toBe(true));
    expect(casos.crear).toHaveBeenCalledWith({
      ...PIDE,
      theme: 'light',
      language: 'es',
      timeZone: 'Europe/Madrid',
    });
    expect(casos.imagen).toHaveBeenCalledWith(RUTAS.light);
    expect(result.current.tema).toBe('light');
    expect(result.current.vista).toBe('blob:claro');
    expect(result.current.problema).toBeNull();
  });

  it('H1: con la app en oscuro, crea y descarga en oscuro', async () => {
    const { result } = abre({ temaInicial: 'dark' });
    await waitFor(() => expect(result.current.lista).toBe(true));
    expect(casos.crear).toHaveBeenCalledWith(
      expect.objectContaining({ theme: 'dark' }),
    );
    expect(casos.imagen).toHaveBeenCalledWith(RUTAS.dark);
    expect(result.current.tema).toBe('dark');
  });

  it('H2/H3: el otro tema, sin parpadeo y sin volver a pedirlo', async () => {
    let suelta;
    casos.imagen.mockImplementation((ruta) =>
      ruta === RUTAS.light
        ? Promise.resolve(blobs.light)
        : new Promise((r) => {
            suelta = () => r(blobs.dark);
          }),
    );
    const { result } = abre();
    await waitFor(() => expect(result.current.lista).toBe(true));
    act(() => result.current.elige('dark'));
    expect(result.current.tema).toBe('dark');
    expect(result.current.lista).toBe(false);
    expect(result.current.vista).toBe('blob:claro');
    await act(async () => suelta());
    expect(result.current.lista).toBe(true);
    expect(result.current.vista).toBe('blob:oscuro');
    act(() => result.current.elige('light'));
    expect(result.current.lista).toBe(true);
    expect(casos.imagen).toHaveBeenCalledTimes(2);
  });

  it('H4: envía la imagen del tema elegido, con el mensaje y el enlace', async () => {
    const { result } = abre();
    await waitFor(() => expect(result.current.lista).toBe(true));
    act(() => result.current.elige('dark'));
    await waitFor(() => expect(result.current.lista).toBe(true));
    await act(async () => result.current.envia());
    expect(compartir.imagen).toHaveBeenCalledWith({
      imagen: blobs.dark,
      mensaje: 'Mira:',
      url: CREADO.url,
    });
    expect(compartir.copiar).not.toHaveBeenCalled();
  });

  it('H5: si la hoja falla de verdad, copia el enlace', async () => {
    compartir.imagen.mockResolvedValue('fallo');
    const { result } = abre();
    await waitFor(() => expect(result.current.lista).toBe(true));
    let copiado;
    await act(async () => {
      copiado = await result.current.envia();
    });
    expect(compartir.copiar).toHaveBeenCalledWith(CREADO.url);
    expect(copiado).toBe('copiado');
  });

  it('H5: cerrar la hoja no copia nada', async () => {
    compartir.imagen.mockResolvedValue('cancelado');
    const { result } = abre();
    await waitFor(() => expect(result.current.lista).toBe(true));
    await act(async () => result.current.envia());
    expect(compartir.copiar).not.toHaveBeenCalled();
  });

  it.each([['LIMIT_REACHED'], ['NOT_AVAILABLE'], ['OFFLINE'], ['UNKNOWN']])(
    'H6: crear falla con %s',
    async (problema) => {
      casos.crear.mockRejectedValue(new CompartidoError(problema));
      const { result } = abre();
      await waitFor(() => expect(result.current.problema).toBe(problema));
      expect(result.current.lista).toBe(false);
      expect(casos.imagen).not.toHaveBeenCalled();
    },
  );

  it('H6: reintentar vuelve a crear', async () => {
    casos.crear.mockRejectedValueOnce(new CompartidoError('UNKNOWN'));
    const { result } = abre();
    await waitFor(() => expect(result.current.problema).toBe('UNKNOWN'));
    await act(async () => result.current.reintenta());
    await waitFor(() => expect(result.current.lista).toBe(true));
    expect(casos.crear).toHaveBeenCalledTimes(2);
  });

  it('H7: si la imagen falla, su problema; reintentar la vuelve a pedir', async () => {
    casos.imagen.mockRejectedValueOnce(new CompartidoError('UNKNOWN'));
    const { result } = abre();
    await waitFor(() => expect(result.current.problema).toBe('IMAGE'));
    expect(result.current.lista).toBe(false);
    await act(async () => result.current.reintenta());
    await waitFor(() => expect(result.current.lista).toBe(true));
    expect(casos.crear).toHaveBeenCalledTimes(1);
    expect(casos.imagen).toHaveBeenCalledTimes(2);
  });

  it('H8: al cerrar suelta las imágenes', async () => {
    const { result, unmount } = abre();
    await waitFor(() => expect(result.current.lista).toBe(true));
    unmount();
    expect(globalThis.URL.revokeObjectURL).toHaveBeenCalledWith('blob:claro');
  });
});
