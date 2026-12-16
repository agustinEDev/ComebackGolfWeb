import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../http/api.js', async () => ({
  segmento: (await vi.importActual('../http/rutaDeLaApi')).segmento,
  default: vi.fn(),
}));

const { default: apiRequest } = await import('../http/api.js');
const { default: ApiPendingQuickMatchRepository } =
  await import('./ApiPendingQuickMatchRepository');

/**
 * La partida que el asistente guarda sin empezar para invitar por WhatsApp
 * (ADR-067). Sus sitios, en `ApiReservedSlotRepository`.
 */
describe('ApiPendingQuickMatchRepository', () => {
  let repo;
  beforeEach(() => {
    vi.clearAllMocks();
    apiRequest.mockResolvedValue({});
    repo = new ApiPendingQuickMatchRepository();
  });

  const cuerpo = () => JSON.parse(apiRequest.mock.calls[0][1].body);

  it('guardar la partida: POST /quick-matches con su id, from_wizard y los ajustes', async () => {
    await repo.save({
      quickMatchId: 'q1',
      golfCourseId: 'c1',
      matchFormat: null,
      scoringFormat: 'STABLEFORD',
      name: 'Abama',
      allowancePercentage: 95,
      playMode: 'HANDICAP',
      creatorTeeColor: 'YELLOW',
      creatorTeeGender: 'MALE',
    });
    expect(apiRequest.mock.calls[0][0]).toBe('/api/v1/quick-matches');
    expect(apiRequest.mock.calls[0][1].method).toBe('POST');
    expect(cuerpo()).toEqual({
      quick_match_id: 'q1',
      from_wizard: true,
      golf_course_id: 'c1',
      match_format: null,
      scoring_format: 'STABLEFORD',
      name: 'Abama',
      allowance_percentage: 95,
      play_mode: 'HANDICAP',
      creator_tee_color: 'YELLOW',
      creator_tee_gender: 'MALE',
    });
  });

  it('borrar la partida: DELETE /quick-matches/{id}', async () => {
    await repo.delete('q1');
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/quick-matches/q1', {
      method: 'DELETE',
    });
  });

  it('los ids van como un segmento', async () => {
    await expect(repo.delete('../x')).rejects.toThrow();
    expect(apiRequest).not.toHaveBeenCalled();
  });
});
