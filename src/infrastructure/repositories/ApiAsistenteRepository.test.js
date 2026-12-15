import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../http/api.js', async () => ({
  segmento: (await vi.importActual('../http/rutaDeLaApi')).segmento,
  default: vi.fn(),
}));

const { default: apiRequest } = await import('../http/api.js');
const { default: ApiAsistenteRepository } =
  await import('./ApiAsistenteRepository');

/**
 * Lo que el asistente de partida rápida guarda para invitar por WhatsApp
 * (ADR-067): la partida sin empezar y los sitios de cada invitado.
 */
describe('ApiAsistenteRepository', () => {
  let repo;
  beforeEach(() => {
    vi.clearAllMocks();
    apiRequest.mockResolvedValue({});
    repo = new ApiAsistenteRepository();
  });

  const cuerpo = () => JSON.parse(apiRequest.mock.calls[0][1].body);

  it('guardar la partida: POST /quick-matches con su id, from_wizard y los ajustes', async () => {
    await repo.guardaLaPartida({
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

  it('preparar un sitio: POST …/participants/slot con el id de la web', async () => {
    await repo.preparaUnSitio('q1', 'p1');
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/quick-matches/q1/participants/slot',
      { method: 'POST', body: JSON.stringify({ participant_id: 'p1' }) },
    );
  });

  it('confirmarlo: PATCH …/participants/{id}/slot con nombre, barra y equipo', async () => {
    await repo.confirmaElSitio('q1', 'p1', {
      firstName: 'Juan',
      lastName: null,
      teeColor: 'YELLOW',
      teeGender: 'MALE',
      team: 'A',
    });
    expect(apiRequest.mock.calls[0][0]).toBe(
      '/api/v1/quick-matches/q1/participants/p1/slot',
    );
    expect(apiRequest.mock.calls[0][1].method).toBe('PATCH');
    expect(cuerpo()).toEqual({
      first_name: 'Juan',
      last_name: null,
      tee_color: 'YELLOW',
      tee_gender: 'MALE',
      team: 'A',
    });
  });

  it('quitar un sitio: DELETE …/participants/{id}', async () => {
    await repo.quitaElSitio('q1', 'p1');
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/quick-matches/q1/participants/p1',
      { method: 'DELETE' },
    );
  });

  it('borrar la partida: DELETE /quick-matches/{id}', async () => {
    await repo.borraLaPartida('q1');
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/quick-matches/q1', {
      method: 'DELETE',
    });
  });

  it('los ids van como un segmento', async () => {
    await expect(repo.quitaElSitio('q1', '../x')).rejects.toThrow();
    expect(apiRequest).not.toHaveBeenCalled();
  });
});
