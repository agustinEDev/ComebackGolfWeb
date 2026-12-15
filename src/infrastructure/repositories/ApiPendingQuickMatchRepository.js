import IPendingQuickMatchRepository from '../../domain/repositories/IPendingQuickMatchRepository';
import apiRequest from '../http/api.js';
import { segmento } from '../http/api';
import { PlayModeType } from '../../domain/value_objects/HandicapSettings';

/**
 * La partida que el asistente guarda sin empezar para invitar por WhatsApp
 * (ADR-067), por `apiRequest`. Aparte de `ApiQuickMatchRepository` para no
 * pesar en el arranque (#374).
 *
 * - POST   /api/v1/quick-matches  {quick_match_id, from_wizard: true, …}
 * - DELETE /api/v1/quick-matches/{id}
 */
class ApiPendingQuickMatchRepository extends IPendingQuickMatchRepository {
  async save(a) {
    await apiRequest('/api/v1/quick-matches', {
      method: 'POST',
      body: JSON.stringify({
        quick_match_id: a.quickMatchId,
        from_wizard: true,
        golf_course_id: a.golfCourseId,
        match_format: a.matchFormat ?? null,
        scoring_format: a.scoringFormat ?? null,
        name: a.name ?? null,
        allowance_percentage: a.allowancePercentage ?? null,
        play_mode: a.playMode ?? PlayModeType.HANDICAP,
        creator_tee_color: a.creatorTeeColor ?? null,
        creator_tee_gender: a.creatorTeeGender ?? null,
      }),
    });
  }

  async delete(quickMatchId) {
    await apiRequest(`/api/v1/quick-matches/${segmento(quickMatchId)}`, {
      method: 'DELETE',
    });
  }
}

export default ApiPendingQuickMatchRepository;
