import IReservedSlotRepository from '../../domain/repositories/IReservedSlotRepository';
import apiRequest from '../http/api.js';
import { segmento } from '../http/api';

/**
 * Los sitios de los jugadores de una partida rápida, por `apiRequest`. Aparte
 * de `ApiQuickMatchRepository` para no pesar en el arranque (#374): lo usa
 * solo la composición de los enlaces. La pantalla relee la partida después.
 *
 * - POST   /api/v1/quick-matches/{id}/participants/slot  {participant_id}
 * - PATCH  /api/v1/quick-matches/{id}/participants/{pid}/slot
 * - DELETE /api/v1/quick-matches/{id}/participants/{pid}
 * - POST   /api/v1/quick-matches/{id}/participants/{pid}/release
 * - PUT    /api/v1/quick-matches/{id}/participants/{pid}/team  {team}
 */
class ApiReservedSlotRepository extends IReservedSlotRepository {
  async reserve(quickMatchId, participantId, team = null) {
    await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/participants/slot`,
      {
        method: 'POST',
        body: JSON.stringify({
          participant_id: participantId,
          ...(team ? { team } : {}),
        }),
      },
    );
  }

  async confirm(quickMatchId, participantId, data) {
    await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/participants/${segmento(participantId)}/slot`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          first_name: data.firstName,
          last_name: data.lastName ?? null,
          tee_color: data.teeColor,
          tee_gender: data.teeGender ?? null,
          team: data.team ?? null,
        }),
      },
    );
  }

  async remove(quickMatchId, participantId) {
    await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/participants/${segmento(participantId)}`,
      {
        method: 'DELETE',
      },
    );
  }

  async release(quickMatchId, participantId) {
    await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/participants/${segmento(participantId)}/release`,
      {
        method: 'POST',
      },
    );
  }

  async setTeam(quickMatchId, participantId, team) {
    await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/participants/${segmento(participantId)}/team`,
      {
        method: 'PUT',
        body: JSON.stringify({ team }),
      },
    );
  }
}

export default ApiReservedSlotRepository;
