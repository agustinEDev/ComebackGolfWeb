import { describe, it, expect } from 'vitest';
import {
  aCompartidoCreado,
  aFicha,
  problemaAlCrear,
  problemaDelError,
} from './CompartidoMapper';

const TOKEN = 'AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';
const IMAGEN = `/api/v1/shares/${TOKEN}/image/v1/dark.png`;

/**
 *   #   | caso                                            | qué pasa
 *   ----|-------------------------------------------------|-------------------------------
 *   M1  | OK con todo                                     | a camelCase; las dos imágenes
 *   M2  | GONE                                            | solo el estado
 *   M3  | open_path propio / de otro sitio / raro         | solo el propio (`/…`, no `//`)
 *   M4  | image_path que no es el de una imagen compartida| sin imágenes
 *   M5  | un estado que no se conoce                      | GONE (la genérica)
 *   M6  | errores: 404 de la API, sin red, otro           | NOT_FOUND, OFFLINE, UNKNOWN
 */
describe('CompartidoMapper', () => {
  it('M1: la ficha, con la imagen en los dos temas', () => {
    expect(
      aFicha({
        state: 'OK',
        kind: 'SCORECARD',
        scope: 'QUICK_MATCH',
        theme: 'dark',
        label: 'Tarjeta',
        chip: 'Final',
        title: 'Partida en El Saler',
        subtitle: 'El Saler · Par 72',
        sharer_name: 'Agustín',
        headline: 'Agustín te ha compartido…',
        image_path: IMAGEN,
        open_path: '/quick-matches/q1/shared',
      }),
    ).toEqual({
      estado: 'OK',
      tipo: 'SCORECARD',
      alcance: 'QUICK_MATCH',
      etiqueta: 'Tarjeta',
      chip: 'Final',
      titulo: 'Partida en El Saler',
      quienComparte: 'Agustín',
      imagenes: {
        light: `/api/v1/shares/${TOKEN}/image/v1/light.png`,
        dark: IMAGEN,
      },
      rutaParaAbrir: '/quick-matches/q1/shared',
    });
  });

  it('M2: GONE, solo el estado', () => {
    expect(aFicha({ state: 'GONE' })).toEqual({
      estado: 'GONE',
      tipo: null,
      alcance: null,
      etiqueta: null,
      chip: null,
      titulo: null,
      quienComparte: null,
      imagenes: null,
      rutaParaAbrir: null,
    });
  });

  it.each([
    ['/competitions/c1', '/competitions/c1'],
    ['//evil.test/x', null],
    ['https://evil.test', null],
    ['/\\evil.test', null],
    ['competitions/c1', null],
    // Un carácter de control que el navegador borra deja `//evil.com` (B-1)
    ['/\t/evil.com', null],
    ['/\n/evil.com', null],
    [null, null],
    [42, null],
  ])('M3: open_path %p sale %p', (ruta, esperada) => {
    expect(
      aFicha({ state: 'OK', image_path: IMAGEN, open_path: ruta })
        .rutaParaAbrir,
    ).toBe(esperada);
  });

  it.each([
    ['/api/v1/avatars/x.png'],
    [`https://evil.test/api/v1/shares/${TOKEN}/image/v1/dark.png`],
    [`/api/v1/shares/${TOKEN}/image/v1/dark.png?x=1`],
    [null],
  ])('M4: image_path %p no da imágenes', (ruta) => {
    expect(aFicha({ state: 'OK', image_path: ruta }).imagenes).toBeNull();
  });

  it('M5: un estado que no se conoce es la genérica', () => {
    expect(aFicha({ state: 'RARO' }).estado).toBe('GONE');
    expect(aFicha(null).estado).toBe('GONE');
  });

  it.each([
    [{ status: 404, deLaApi: true }, 'NOT_FOUND'],
    [{ response: { status: 404 }, deLaApi: true }, 'NOT_FOUND'],
    // El 404 de un proxy o un portal cautivo no ha llegado a preguntar
    [{ status: 404 }, 'UNKNOWN'],
    [{ sinConexion: true }, 'OFFLINE'],
    [{ status: 500 }, 'UNKNOWN'],
    [new TypeError('x'), 'UNKNOWN'],
  ])('M6: %o es %s', (error, problema) => {
    expect(problemaDelError(error)).toBe(problema);
  });
});

/**
 *   #   | al crear                                        | qué sale
 *   ----|-------------------------------------------------|-------------------------------
 *   K1  | la respuesta                                    | url, el mensaje SIN el enlace (ni
 *       |                                                 | los «:» de antes) y las rutas
 *   K2  | una ruta de imagen que no es la de un compartido| null en ese tema
 *   K3  | errores: sin red, 429 diario / por minuto, 422, | OFFLINE, LIMIT_REACHED /
 *       | 409, 404, otro                                  | TOO_MANY_REQUESTS, NOT_SUPPORTED,
 *       |                                                 | NOT_AVAILABLE, NOT_FOUND, UNKNOWN
 *   K4  | el enlace: solo <esta web o la oficial>/c/<ref> | si no, null
 */
describe('CompartidoMapper · al crear', () => {
  // La web de la prueba (jsdom): http://localhost:3000
  const URL_DEL_ENLACE = `${globalThis.location.origin}/c/${TOKEN}`;

  it('K1: el enlace, el mensaje sin el enlace y las rutas', () => {
    expect(
      aCompartidoCreado({
        url: URL_DEL_ENLACE,
        text: `Tarjeta de Ana en Copa, en Comeback Golf: ${URL_DEL_ENLACE}`,
        image_paths: {
          light: `/api/v1/shares/${TOKEN}/image/v1/light.png`,
          dark: IMAGEN,
        },
      }),
    ).toEqual({
      url: URL_DEL_ENLACE,
      mensaje: 'Tarjeta de Ana en Copa, en Comeback Golf',
      rutasDeLaImagen: {
        light: `/api/v1/shares/${TOKEN}/image/v1/light.png`,
        dark: IMAGEN,
      },
    });
  });

  it('K1: un mensaje sin el enlace al final se queda entero', () => {
    expect(
      aCompartidoCreado({ url: URL_DEL_ENLACE, text: 'Hola', image_paths: {} })
        .mensaje,
    ).toBe('Hola');
  });

  it.each([
    [`https://www.comebackgolf.com/c/${TOKEN}`, true],
    [`https://evil.test/c/${TOKEN}`, false],
    [`${globalThis.location.origin}/i/${TOKEN}`, false],
    [`${globalThis.location.origin}/c/corto`, false],
    [`${globalThis.location.origin}/c/${TOKEN}?x=1`, false],
    ['no es una url', false],
  ])('K4: el enlace %s vale: %s', (url, vale) => {
    expect(aCompartidoCreado({ url, text: '', image_paths: {} }).url).toBe(
      vale ? url : null,
    );
  });

  it('K2: una ruta de otro sitio no vale', () => {
    expect(
      aCompartidoCreado({
        url: URL_DEL_ENLACE,
        text: '',
        image_paths: { light: 'https://evil.test/x.png', dark: IMAGEN },
      }).rutasDeLaImagen,
    ).toEqual({ light: null, dark: IMAGEN });
  });

  it.each([
    [{ sinConexion: true }, 'OFFLINE'],
    [{ status: 429, errorCode: 'SHARE_LIMIT_REACHED' }, 'LIMIT_REACHED'],
    // El de peticiones por minuto: se espera un momento y se vuelve a probar
    [{ status: 429 }, 'TOO_MANY_REQUESTS'],
    [{ status: 422, errorCode: 'SHARE_NOT_SUPPORTED' }, 'NOT_SUPPORTED'],
    [{ status: 422, errorCode: 'SHARE_TOO_BIG' }, 'NOT_SUPPORTED'],
    [{ status: 409, errorCode: 'SHARE_NOT_AVAILABLE' }, 'NOT_AVAILABLE'],
    [{ status: 404, deLaApi: true }, 'NOT_FOUND'],
    [{ status: 500 }, 'UNKNOWN'],
  ])('K3: %o es %s', (error, problema) => {
    expect(problemaAlCrear(error)).toBe(problema);
  });
});
