import IInviteLinkRepository from '../../domain/repositories/IInviteLinkRepository';
import { InviteLinkError } from '../../domain/value_objects/InviteLink';
import {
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
}

export default ApiInviteLinkRepository;
