import { describe, it, expect, vi, beforeEach } from 'vitest';
import ReopenQuickMatchUseCase from './ReopenQuickMatchUseCase';
import ApiQuickMatchRepository from '../../../infrastructure/repositories/ApiQuickMatchRepository';
import QuickMatchMapper from '../../../infrastructure/mappers/QuickMatchMapper';
import QuickMatchAssembler from '../../assemblers/QuickMatchAssembler';

/**
 * Reabrir una partida rápida terminada (web #146; API ADR-065): la cadena
 * entera, de la petición al DTO que pinta la pantalla.
 *
 *   caso                                                | qué pasa
 *   ----------------------------------------------------|---------------------------------------------
 *   D1 reabrir                                          | POST /api/v1/quick-matches/{id}/reopen
 *   D2 la respuesta trae los campos de reabrir          | finishedAt, reopenedAt, reopenUntil, canReopen,
 *                                                      | reopensLeft, canCancel en el DTO (fechas en ISO)
 *   D3 un backend sin esos campos (o la copia guardada) | canReopen false, canCancel null, el resto null:
 *                                                      | no se ofrece reabrir y cancelar sigue como hoy
 *   D4 el caso de uso                                   | pide al repositorio y devuelve el DTO
 *   D5 sin id                                           | no pide nada
 */
vi.mock('../../../infrastructure/http/api.js', async () => ({
  segmento: (await vi.importActual('../../../infrastructure/http/rutaDeLaApi'))
    .segmento,
  default: vi.fn(),
}));

import apiRequest from '../../../infrastructure/http/api.js';

const deLaApi = (extra = {}) => ({
  id: 'qm-1',
  creator_id: 'user-1',
  golf_course_id: 'course-1',
  scoring_format: 'STABLEFORD',
  status: 'IN_PROGRESS',
  participants: [],
  scorer_ids: [],
  created_at: '2026-12-01T09:00:00Z',
  updated_at: '2026-12-08T10:00:00Z',
  ...extra,
});

describe('Reabrir una partida rápida · los datos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('D1: POSTea a /quick-matches/{id}/reopen', async () => {
    apiRequest.mockResolvedValue(deLaApi());

    await new ApiQuickMatchRepository().reopen('qm-1');

    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/quick-matches/qm-1/reopen',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('D2: los campos de reabrir llegan al DTO, con las fechas en ISO', () => {
    const dto = QuickMatchAssembler.toSimpleDTO(
      QuickMatchMapper.toDomain(
        deLaApi({
          status: 'COMPLETED',
          finished_at: '2026-12-08T10:00:00Z',
          reopened_at: '2026-12-07T09:00:00Z',
          reopen_until: '2026-12-15T10:00:00Z',
          can_reopen: true,
          reopens_left: 2,
          can_cancel: false,
        }),
      ),
    );

    expect(dto).toMatchObject({
      finishedAt: '2026-12-08T10:00:00.000Z',
      reopenedAt: '2026-12-07T09:00:00.000Z',
      reopenUntil: '2026-12-15T10:00:00.000Z',
      canReopen: true,
      reopensLeft: 2,
      canCancel: false,
    });
    // Y sobreviven a guardarse como JSON (la copia para verla sin conexión)
    expect(JSON.parse(JSON.stringify(dto)).reopenUntil).toBe(
      '2026-12-15T10:00:00.000Z',
    );
  });

  it('D3: sin los campos (backend viejo o copia guardada), no se ofrece reabrir y cancelar sigue como hoy', () => {
    const dto = QuickMatchAssembler.toSimpleDTO(
      QuickMatchMapper.toDomain(deLaApi()),
    );

    expect(dto).toMatchObject({
      finishedAt: null,
      reopenedAt: null,
      reopenUntil: null,
      canReopen: false,
      reopensLeft: null,
      canCancel: null,
    });
  });

  // El plazo de ocupar o liberar un hueco de la terminada es propio (48 h,
  // API #164), ya no el de reabrir
  it('D2b: el plazo de los huecos llega aparte, en ISO, y nulo si no hay', () => {
    const dto = QuickMatchAssembler.toSimpleDTO(
      QuickMatchMapper.toDomain(
        deLaApi({
          status: 'COMPLETED',
          finished_at: '2026-12-08T10:00:00Z',
          reopen_until: '2026-12-15T10:00:00Z',
          slots_claimable_until: '2026-12-10T10:00:00Z',
        }),
      ),
    );
    expect(dto.slotsClaimableUntil).toBe('2026-12-10T10:00:00.000Z');
    expect(dto.reopenUntil).toBe('2026-12-15T10:00:00.000Z');
    expect(JSON.parse(JSON.stringify(dto)).slotsClaimableUntil).toBe(
      '2026-12-10T10:00:00.000Z',
    );

    const sinHuecos = QuickMatchAssembler.toSimpleDTO(
      QuickMatchMapper.toDomain(
        deLaApi({ status: 'COMPLETED', slots_claimable_until: null }),
      ),
    );
    expect(sinHuecos.slotsClaimableUntil).toBeNull();

    // Una API sin el campo: undefined, no null, para que la ventana caiga al
    // plazo de reabrir como antes (null es «sin huecos»: cerrado)
    const deUnaApiVieja = QuickMatchAssembler.toSimpleDTO(
      QuickMatchMapper.toDomain(deLaApi({ status: 'COMPLETED' })),
    );
    expect(deUnaApiVieja.slotsClaimableUntil).toBeUndefined();
    expect(
      'slotsClaimableUntil' in JSON.parse(JSON.stringify(deUnaApiVieja)),
    ).toBe(false);
    expect(
      QuickMatchAssembler.toSimpleDTO(
        QuickMatchMapper.toDomain(
          deLaApi({ slots_claimable_until: 'no es una fecha' }),
        ),
      ).slotsClaimableUntil,
    ).toBeNull();
  });

  it('D3b: un valor que no es de verdad no abre la puerta', () => {
    const dto = QuickMatchAssembler.toSimpleDTO(
      QuickMatchMapper.toDomain(
        deLaApi({
          can_reopen: 'true',
          reopens_left: 'tres',
          reopen_until: 'no es una fecha',
          can_cancel: 'no',
        }),
      ),
    );

    expect(dto.canReopen).toBe(false);
    expect(dto.reopensLeft).toBeNull();
    expect(dto.reopenUntil).toBeNull();
    expect(dto.canCancel).toBeNull();
  });

  it('D4: el caso de uso pide al repositorio y devuelve el DTO', async () => {
    const quickMatchRepository = {
      reopen: vi
        .fn()
        .mockResolvedValue(
          QuickMatchMapper.toDomain(
            deLaApi({ reopened_at: '2026-12-08T11:00:00Z', can_cancel: false }),
          ),
        ),
    };

    const dto = await new ReopenQuickMatchUseCase({
      quickMatchRepository,
    }).execute('qm-1');

    expect(quickMatchRepository.reopen).toHaveBeenCalledWith('qm-1');
    expect(dto).toMatchObject({
      id: 'qm-1',
      status: 'IN_PROGRESS',
      isInProgress: true,
      isCompleted: false,
      reopenedAt: '2026-12-08T11:00:00.000Z',
      canCancel: false,
    });
  });

  it('D5: sin id no pide nada; sin repositorio no se construye', async () => {
    const quickMatchRepository = { reopen: vi.fn() };
    await expect(
      new ReopenQuickMatchUseCase({ quickMatchRepository }).execute(''),
    ).rejects.toThrow();
    expect(quickMatchRepository.reopen).not.toHaveBeenCalled();
    expect(() => new ReopenQuickMatchUseCase({})).toThrow();
  });
});
