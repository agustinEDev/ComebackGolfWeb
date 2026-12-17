import { describe, it, expect } from 'vitest';
import { aFicha, problemaDelError } from './CompartidoMapper';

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
