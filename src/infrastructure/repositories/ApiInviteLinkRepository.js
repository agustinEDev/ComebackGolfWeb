import IInviteLinkRepository from '../../domain/repositories/IInviteLinkRepository';
import { InviteLinkError } from '../../domain/value_objects/InviteLink';
import {
  aEnlaceDelCreador,
  aResultadoDeEntrada,
  aVistaPrevia,
  problemaDelError,
} from '../mappers/InviteLinkMapper';
import apiRequest from '../http/api.js';
import { segmento } from '../http/api';

/**
 * Los enlaces de invitación, por `apiRequest`: con la sesión si la hay (la vista
 * previa la admite opcional), el refresco ante un 401 y el CSRF al entrar.
 *
 * - GET  /api/v1/invite-links/{token}
 * - POST /api/v1/invite-links/{token}/join
 * - POST /api/v1/invite-links/{token}/claim  {participant_id}
 *
 * Y las del creador:
 * - POST /api/v1/invite-links  {target_kind, target_id}
 * - POST /api/v1/invite-links/{id}/rotate | /revoke
 * - POST /api/v1/invite-links/{id}/approval  {requires_approval}
 */
class ApiInviteLinkRepository extends IInviteLinkRepository {
  async #pide(llamada) {
    try {
      return await llamada();
    } catch (error) {
      throw new InviteLinkError(problemaDelError(error), { cause: error });
    }
  }

  async preview(token) {
    return aVistaPrevia(
      await this.#pide(() =>
        apiRequest(`/api/v1/invite-links/${segmento(token)}`),
      ),
    );
  }

  async join(token) {
    return aResultadoDeEntrada(
      await this.#pide(() =>
        apiRequest(`/api/v1/invite-links/${segmento(token)}/join`, {
          method: 'POST',
        }),
      ),
    );
  }

  async claim(token, participantId) {
    return aResultadoDeEntrada(
      await this.#pide(() =>
        apiRequest(`/api/v1/invite-links/${segmento(token)}/claim`, {
          method: 'POST',
          body: JSON.stringify({ participant_id: participantId }),
        }),
      ),
    );
  }

  async getMine(targetKind, targetId) {
    return aEnlaceDelCreador(
      await this.#pide(() =>
        apiRequest('/api/v1/invite-links', {
          method: 'POST',
          body: JSON.stringify({
            target_kind: targetKind,
            target_id: targetId,
          }),
        }),
      ),
    );
  }

  async rotate(linkId) {
    return aEnlaceDelCreador(
      await this.#pide(() =>
        apiRequest(`/api/v1/invite-links/${segmento(linkId)}/rotate`, {
          method: 'POST',
        }),
      ),
    );
  }

  async revoke(linkId) {
    await this.#pide(() =>
      apiRequest(`/api/v1/invite-links/${segmento(linkId)}/revoke`, {
        method: 'POST',
      }),
    );
  }

  async setApproval(linkId, requiresApproval) {
    return aEnlaceDelCreador(
      await this.#pide(() =>
        apiRequest(`/api/v1/invite-links/${segmento(linkId)}/approval`, {
          method: 'POST',
          body: JSON.stringify({ requires_approval: requiresApproval }),
        }),
      ),
    );
  }
}

export default ApiInviteLinkRepository;
