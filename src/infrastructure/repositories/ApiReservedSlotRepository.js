import IReservedSlotRepository from '../../domain/repositories/IReservedSlotRepository';
import apiRequest from '../http/api.js';
import { segmento } from '../http/api';

/**
 * Los huecos y los equipos de quien entra por el enlace, por `apiRequest`.
 * Aparte de `ApiQuickMatchRepository` para no pesar en el arranque (#374): lo
 * usa solo la composición de los enlaces. La pantalla relee la partida después.
 *
 * - POST /api/v1/quick-matches/{id}/participants/{pid}/release
 * - PUT  /api/v1/quick-matches/{id}/participants/{pid}/team  {team}
 */
class ApiReservedSlotRepository extends IReservedSlotRepository {
  async release(quickMatchId, participantId) {
    await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/participants/${segmento(participantId)}/release`,
      { method: 'POST' },
    );
  }

  async setTeam(quickMatchId, participantId, team) {
    await apiRequest(
      `/api/v1/quick-matches/${segmento(quickMatchId)}/participants/${segmento(participantId)}/team`,
      { method: 'PUT', body: JSON.stringify({ team }) },
    );
  }
}

export default ApiReservedSlotRepository;
