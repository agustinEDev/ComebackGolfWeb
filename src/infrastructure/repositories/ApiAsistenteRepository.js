import IAsistenteRepository from '../../domain/repositories/IAsistenteRepository';
import apiRequest from '../http/api.js';
import { segmento } from '../http/api';
import { PlayModeType } from '../../domain/value_objects/HandicapSettings';

/**
 * Lo del asistente para invitar por WhatsApp, por `apiRequest`. Aparte de
 * `ApiQuickMatchRepository` para no pesar en el arranque (#374).
 *
 * - POST   /api/v1/quick-matches  {quick_match_id, from_wizard: true, …}
 * - POST   /api/v1/quick-matches/{id}/participants/slot  {participant_id}
 * - PATCH  /api/v1/quick-matches/{id}/participants/{pid}/slot
 * - DELETE /api/v1/quick-matches/{id}/participants/{pid}
 * - DELETE /api/v1/quick-matches/{id}
 */
class ApiAsistenteRepository extends IAsistenteRepository {
  async guardaLaPartida(a) {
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

  async preparaUnSitio(quickMatchId, participantId) {
    await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/participants/slot`,
      {
        method: 'POST',
        body: JSON.stringify({ participant_id: participantId }),
      },
    );
  }

  async confirmaElSitio(quickMatchId, participantId, datos) {
    await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/participants/${segmento(participantId)}/slot`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          first_name: datos.firstName,
          last_name: datos.lastName ?? null,
          tee_color: datos.teeColor,
          tee_gender: datos.teeGender ?? null,
          team: datos.team ?? null,
        }),
      },
    );
  }

  async quitaElSitio(quickMatchId, participantId) {
    await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/participants/${segmento(participantId)}`,
      { method: 'DELETE' },
    );
  }

  async borraLaPartida(quickMatchId) {
    await apiRequest(`/api/v1/quick-matches/${segmento(quickMatchId)}`, {
      method: 'DELETE',
    });
  }
}

export default ApiAsistenteRepository;
