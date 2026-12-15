import IPersonalInvitationRepository from '../../domain/repositories/IPersonalInvitationRepository';
import apiRequest from '../http/api.js';
import { segmento } from '../http/api';

/**
 * La invitación personal a un torneo, por `apiRequest`. Aparte de
 * `ApiInvitationRepository` para no pesar en el arranque (#374): lo usa solo
 * la composición de los enlaces. De la respuesta basta su id (el `personal_for`
 * de su enlace) y el nombre.
 *
 * - POST /api/v1/competitions/{id}/invitations/personal  {invitee_name}
 */
class ApiPersonalInvitationRepository extends IPersonalInvitationRepository {
  async send(competitionId, inviteeName) {
    const api = await apiRequest(
      `/api/v1/competitions/${segmento(competitionId)}/invitations/personal`,
      { method: 'POST', body: JSON.stringify({ invitee_name: inviteeName }) },
    );
    return { id: api?.id ?? null, inviteeName: api?.invitee_name ?? null };
  }
}

export default ApiPersonalInvitationRepository;
