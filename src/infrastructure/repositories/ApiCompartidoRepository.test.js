import { describe, it, expect, vi, beforeEach } from 'vitest';
import ApiCompartidoRepository from './ApiCompartidoRepository';
import { CompartidoError } from '../../domain/value_objects/Compartido';

vi.mock('../http/api.js', async () => {
  const rutas = await vi.importActual('../http/rutaDeLaApi');
  return {
    segmento: rutas.segmento,
    urlDeImagenDeLaApi: rutas.urlDeImagenDeLaApi,
    default: vi.fn(),
  };
});

vi.mock('../http/urlDeLaApi', () => ({
  getApiBaseUrl: () => 'https://api.ejemplo.test',
}));

import apiRequest from '../http/api.js';

const TOKEN = 'AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';

/** La ficha de un compartido (ADR-068): un GET con la sesión si la hay. */
describe('ApiCompartidoRepository', () => {
  beforeEach(() => vi.clearAllMocks());

  it('la ficha es un GET de su referencia, mapeada', async () => {
    apiRequest.mockResolvedValue({ state: 'GONE' });
    const ficha = await new ApiCompartidoRepository().ver(TOKEN);
    expect(apiRequest).toHaveBeenCalledWith(`/api/v1/shares/${TOKEN}`);
    expect(ficha.estado).toBe('GONE');
  });

  it('las imágenes salen con la dirección entera de la API', async () => {
    apiRequest.mockResolvedValue({
      state: 'OK',
      image_path: `/api/v1/shares/${TOKEN}/image/v1/dark.png`,
    });
    const ficha = await new ApiCompartidoRepository().ver(TOKEN);
    expect(ficha.imagenes).toEqual({
      light: `https://api.ejemplo.test/api/v1/shares/${TOKEN}/image/v1/light.png`,
      dark: `https://api.ejemplo.test/api/v1/shares/${TOKEN}/image/v1/dark.png`,
    });
  });

  it('un error sale como CompartidoError con su problema y su causa', async () => {
    const causa = Object.assign(new Error('x'), { sinConexion: true });
    apiRequest.mockRejectedValue(causa);
    const error = await new ApiCompartidoRepository()
      .ver(TOKEN)
      .catch((e) => e);
    expect(error).toBeInstanceOf(CompartidoError);
    expect(error.problem).toBe('OFFLINE');
    expect(error.cause).toBe(causa);
  });
});

describe('ApiCompartidoRepository · crear y la imagen', () => {
  beforeEach(() => vi.clearAllMocks());

  it('crear es un POST con lo que pide la API, a snake_case', async () => {
    apiRequest.mockResolvedValue({
      url: 'https://www.comebackgolf.com/c/x',
      text: 'Mira',
      image_paths: {},
    });
    await new ApiCompartidoRepository().crear({
      kind: 'SCORECARD',
      scope: 'QUICK_MATCH',
      targetId: 'q1',
      subjectId: 'p1',
      theme: 'dark',
      language: 'es',
      timeZone: 'Europe/Madrid',
    });
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/shares', {
      method: 'POST',
      body: JSON.stringify({
        kind: 'SCORECARD',
        scope: 'QUICK_MATCH',
        target_id: 'q1',
        subject_id: 'p1',
        theme: 'dark',
        language: 'es',
        time_zone: 'Europe/Madrid',
      }),
    });
  });

  it('sin destino ni jugador (unas estadísticas), no los manda', async () => {
    apiRequest.mockResolvedValue({ url: 'u', text: '', image_paths: {} });
    await new ApiCompartidoRepository().crear({
      kind: 'STATS',
      scope: 'PROFILE',
      targetId: null,
      subjectId: null,
      theme: 'light',
      language: 'es',
      timeZone: 'UTC',
    });
    expect(JSON.parse(apiRequest.mock.calls[0][1].body)).toEqual({
      kind: 'STATS',
      scope: 'PROFILE',
      theme: 'light',
      language: 'es',
      time_zone: 'UTC',
    });
  });

  it('un 429 al crear sale como LIMIT_REACHED', async () => {
    apiRequest.mockRejectedValue({ status: 429 });
    const error = await new ApiCompartidoRepository()
      .crear({ kind: 'STATS', scope: 'PROFILE', theme: 'light' })
      .catch((e) => e);
    expect(error).toBeInstanceOf(CompartidoError);
    expect(error.problem).toBe('LIMIT_REACHED');
  });

  it('la imagen se descarga como Blob, por apiRequest', async () => {
    const png = new globalThis.Blob(['png']);
    apiRequest.mockResolvedValue(png);
    const ruta = `/api/v1/shares/${TOKEN}/image/v1/light.png`;
    await expect(new ApiCompartidoRepository().imagen(ruta)).resolves.toBe(png);
    expect(apiRequest).toHaveBeenCalledWith(ruta, { comoBlob: true });
  });

  it('un fallo al descargarla sale como CompartidoError', async () => {
    apiRequest.mockRejectedValue({ sinConexion: true });
    const error = await new ApiCompartidoRepository()
      .imagen(`/api/v1/shares/${TOKEN}/image/v1/light.png`)
      .catch((e) => e);
    expect(error.problem).toBe('OFFLINE');
  });
});
