import { describe, it, expect, vi, beforeEach } from 'vitest';
import ApiUserRepository from './ApiUserRepository';

/**
 * Eliminar la cuenta propia y denunciar a un jugador (1 dic 2026): lo que se
 * manda a la API y lo que vuelve.
 *
 *   #   | método                        | petición                                   | devuelve
 *   ----|-------------------------------|--------------------------------------------|-----------------
 *   R1  | requestAccountDeletionCode    | POST /users/me/deletion-code, sin cuerpo   | nada
 *   R2  | deleteOwnAccount({password})  | POST /users/me/delete {password}           | 'deleted'
 *   R3  | deleteOwnAccount({code})      | POST /users/me/delete {code}               | 'deleted'
 *   R4  | deleteOwnAccount              | 200 con otro `result` (el viejo            | rechaza: no se dice
 *       |                               | «deactivated», otro, ninguno, sin cuerpo)  | «eliminada» de lo que
 *       |                               |                                            | no se sabe
 *   R5  | reportUser(id, motivo)        | POST /users/{id}/report {reason}           | nada
 *   R6  | reportUser(id, motivo+texto)  | {reason, details} con el texto recortado   | nada
 *   R7  | reportUser con texto en blanco| sin `details`                              | nada
 *   R8  | reportUser con id raro        | el id va como un segmento escapado         | nada
 *   R9  | cualquiera que falla          | el error de la API sube tal cual           | (rechaza)
 */
vi.mock('../http/api.js', async () => ({
  segmento: (await vi.importActual('../http/rutaDeLaApi')).segmento,
  default: vi.fn(),
}));

import apiRequest from '../http/api.js';

describe('ApiUserRepository · eliminar la cuenta y denunciar', () => {
  let repo;

  beforeEach(() => {
    vi.clearAllMocks();
    repo = new ApiUserRepository();
  });

  it('R1: pide el código para eliminar la cuenta', async () => {
    apiRequest.mockResolvedValueOnce(null);

    await expect(repo.requestAccountDeletionCode()).resolves.toBeUndefined();

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/users/me/deletion-code', {
      method: 'POST',
    });
  });

  it('R2: elimina con la contraseña y devuelve «deleted»', async () => {
    apiRequest.mockResolvedValueOnce({ result: 'deleted' });

    await expect(
      repo.deleteOwnAccount({ password: 'Secreta1!' }),
    ).resolves.toBe('deleted');

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/users/me/delete', {
      method: 'POST',
      body: JSON.stringify({ password: 'Secreta1!' }),
    });
  });

  it('R3: elimina con el código y devuelve «deleted»', async () => {
    apiRequest.mockResolvedValueOnce({ result: 'deleted' });

    await expect(repo.deleteOwnAccount({ code: '123456' })).resolves.toBe(
      'deleted',
    );

    expect(JSON.parse(apiRequest.mock.calls[0][1].body)).toEqual({
      code: '123456',
    });
  });

  it.each([
    ['un resultado viejo', { result: 'deactivated' }],
    ['otro resultado', { result: 'otra-cosa' }],
    ['sin resultado', {}],
    ['sin cuerpo', null],
  ])(
    'R4: un 200 que no dice «deleted» (%s) rechaza: no se da por eliminada',
    async (_caso, respuesta) => {
      apiRequest.mockResolvedValueOnce(respuesta);

      await expect(repo.deleteOwnAccount({ code: '123456' })).rejects.toThrow(
        /unexpected/i,
      );
    },
  );

  it('R5: denuncia con el motivo', async () => {
    apiRequest.mockResolvedValueOnce({});

    await expect(
      repo.reportUser('u1', { reason: 'OFFENSIVE_NAME' }),
    ).resolves.toBeUndefined();

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/users/u1/report', {
      method: 'POST',
      body: JSON.stringify({ reason: 'OFFENSIVE_NAME' }),
    });
  });

  it('R6: con el texto, recortado', async () => {
    apiRequest.mockResolvedValueOnce({});

    await repo.reportUser('u1', { reason: 'OTHER', details: '  Me insulta  ' });

    expect(JSON.parse(apiRequest.mock.calls[0][1].body)).toEqual({
      reason: 'OTHER',
      details: 'Me insulta',
    });
  });

  it('R7: un texto en blanco no se manda', async () => {
    apiRequest.mockResolvedValueOnce({});

    await repo.reportUser('u1', { reason: 'HARASSMENT', details: '   ' });

    expect(JSON.parse(apiRequest.mock.calls[0][1].body)).toEqual({
      reason: 'HARASSMENT',
    });
  });

  it('R8: el id va escapado como un segmento', async () => {
    apiRequest.mockResolvedValueOnce({});

    await repo.reportUser('a b', { reason: 'OTHER' });

    expect(apiRequest.mock.calls[0][0]).toBe('/api/v1/users/a%20b/report');
  });

  it('R9: el error de la API sube tal cual', async () => {
    const fallo = Object.assign(new Error('x'), {
      status: 429,
      errorCode: 'REPORT_LIMIT_REACHED',
    });
    apiRequest.mockRejectedValue(fallo);

    await expect(repo.reportUser('u1', { reason: 'OTHER' })).rejects.toBe(
      fallo,
    );
    await expect(repo.deleteOwnAccount({ code: '123456' })).rejects.toBe(fallo);
    await expect(repo.requestAccountDeletionCode()).rejects.toBe(fallo);
  });
});
