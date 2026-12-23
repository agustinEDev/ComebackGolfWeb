import { describe, it, expect, beforeEach, vi } from 'vitest';
import ApiHandicapRepository from './ApiHandicapRepository';
import * as apiModule from '../http/api';

vi.mock('../http/api', async () => ({
  segmento: (await vi.importActual('../http/rutaDeLaApi')).segmento,
  default: vi.fn(),
}));

/**
 * El refresco del hándicap propio (FE #677). El login ya no lo hace: esperaba a
 * la RFEG antes de contestar (BE #340). Ahora se pide aparte.
 */
describe('ApiHandicapRepository · refreshMine (FE #677)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('R1: pide el refresco del hándicap propio y traduce la respuesta', async () => {
    apiModule.default.mockResolvedValue({ needs_handicap: true, handicap: 18 });

    const resultado = await new ApiHandicapRepository().refreshMine();

    expect(apiModule.default).toHaveBeenCalledWith(
      '/api/v1/handicaps/refresh-mine',
      {
        method: 'POST',
      },
    );
    expect(resultado).toEqual({
      needsHandicap: true,
      handicap: 18,
      rfegRecordPending: null,
    });
  });

  it('R1b: sin hándicap guardado llega null, no undefined', async () => {
    apiModule.default.mockResolvedValue({ needs_handicap: true });

    const resultado = await new ApiHandicapRepository().refreshMine();

    expect(resultado).toEqual({
      needsHandicap: true,
      handicap: null,
      rfegRecordPending: null,
    });
  });
});

/**
 * La ficha de la RFEG (23 dic 2026): «¿Eres tú?», «No soy yo» y «No estoy
 * federado». Nombre y licencia inventados: no hay datos reales en el repo.
 */
describe('ApiHandicapRepository · la ficha federativa', () => {
  const usuario = {
    id: 'u1',
    email: 'lucas@example.com',
    first_name: 'Lucas',
    last_name: 'Prado-Torres Calvo',
    handicap: 14.2,
    rfeg_licence: 'GC01234567',
    rfeg_record_pending: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    [true, true],
    [false, false],
    ['true', null],
    [undefined, null],
  ])(
    'F1: refreshMine dice si la ficha está pendiente (%s → %s)',
    async (llega, sale) => {
      apiModule.default.mockResolvedValue({
        needs_handicap: true,
        handicap: 18,
        rfeg_record_pending: llega,
      });

      const resultado = await new ApiHandicapRepository().refreshMine();

      expect(resultado.rfegRecordPending).toBe(sale);
    },
  );

  it('F2: pide las fichas compatibles y las traduce', async () => {
    apiModule.default.mockResolvedValue({
      candidates: [
        {
          licence: 'GC01234567',
          full_name: 'LUCAS MATEO PRADO TORRES CALVO',
          club: 'CLUB DE PRUEBA',
          federation: 'CANARIAS',
          handicap: 14.2,
        },
      ],
    });

    const fichas = await new ApiHandicapRepository().listRfegCandidates();

    expect(apiModule.default).toHaveBeenCalledWith(
      '/api/v1/handicaps/rfeg-candidates',
    );
    expect(fichas).toEqual([
      {
        licence: 'GC01234567',
        fullName: 'LUCAS MATEO PRADO TORRES CALVO',
        club: 'CLUB DE PRUEBA',
        federation: 'CANARIAS',
        handicap: 14.2,
      },
    ]);
  });

  it.each([[{}], [null], [{ candidates: 'no' }], [{ candidates: [] }]])(
    'F3: sin lista de fichas (%j) no hay ninguna',
    async (respuesta) => {
      apiModule.default.mockResolvedValue(respuesta);

      expect(await new ApiHandicapRepository().listRfegCandidates()).toEqual(
        [],
      );
    },
  );

  it('F4: una ficha sin licencia no se enseña: no se podría confirmar', async () => {
    apiModule.default.mockResolvedValue({
      candidates: [
        { full_name: 'SIN LICENCIA' },
        { licence: '', full_name: 'VACIA' },
        null,
        { licence: 'GC01234567', full_name: 'LA BUENA' },
      ],
    });

    const fichas = await new ApiHandicapRepository().listRfegCandidates();

    expect(fichas.map((f) => f.licence)).toEqual(['GC01234567']);
  });

  it('F5: confirma la ficha por su licencia y devuelve el usuario', async () => {
    apiModule.default.mockResolvedValue(usuario);

    const resultado = await new ApiHandicapRepository().confirmRfegRecord(
      'GC01234567',
    );

    expect(apiModule.default).toHaveBeenCalledWith(
      '/api/v1/handicaps/rfeg-record',
      { method: 'POST', body: JSON.stringify({ licence: 'GC01234567' }) },
    );
    expect(resultado.rfegLicence).toBe('GC01234567');
    expect(resultado.rfegRecordPending).toBe(false);
  });

  it('F6: «No soy yo» borra la ficha con DELETE', async () => {
    apiModule.default.mockResolvedValue({ ...usuario, rfeg_licence: null });

    const resultado = await new ApiHandicapRepository().unlinkRfegRecord();

    expect(apiModule.default).toHaveBeenCalledWith(
      '/api/v1/handicaps/rfeg-record',
      { method: 'DELETE' },
    );
    expect(resultado.rfegLicence).toBeNull();
  });

  it('F7: «No estoy federado» apaga el aviso', async () => {
    apiModule.default.mockResolvedValue({
      ...usuario,
      rfeg_licence: null,
      rfeg_record_pending: false,
    });

    const resultado = await new ApiHandicapRepository().declareNotFederated();

    expect(apiModule.default).toHaveBeenCalledWith(
      '/api/v1/handicaps/not-federated',
      { method: 'POST' },
    );
    expect(resultado.rfegRecordPending).toBe(false);
  });

  it('F8: un fallo de la API llega tal cual a quien llama', async () => {
    const fallo = Object.assign(new Error('RFEG'), { status: 503 });
    apiModule.default.mockRejectedValue(fallo);
    const repo = new ApiHandicapRepository();

    await expect(repo.listRfegCandidates()).rejects.toBe(fallo);
    await expect(repo.confirmRfegRecord('GC01234567')).rejects.toBe(fallo);
    await expect(repo.unlinkRfegRecord()).rejects.toBe(fallo);
    await expect(repo.declareNotFederated()).rejects.toBe(fallo);
  });
});
