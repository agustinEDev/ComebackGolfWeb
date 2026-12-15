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
 *
 * Y las del creador:
 * - POST /api/v1/invite-links  {target_kind, target_id, personal_for?}
 * - POST /api/v1/invite-links/{id}/rotate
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

  // Con `personalFor`, el enlace personal de ese hueco o esa invitación
  // (ADR-067); sin él, el de grupo (solo torneos)
  async getMine(targetKind, targetId, personalFor = null) {
    return aEnlaceDelCreador(
      await this.#pide(() =>
        apiRequest('/api/v1/invite-links', {
          method: 'POST',
          body: JSON.stringify({
            target_kind: targetKind,
            target_id: targetId,
            ...(personalFor ? { personal_for: personalFor } : {}),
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
