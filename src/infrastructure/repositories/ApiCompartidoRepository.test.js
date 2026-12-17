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
