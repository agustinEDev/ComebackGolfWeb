import {
  InviteLinkError,
  InviteLinkProblem,
  esUnTokenDeEnlace,
} from '../../../domain/value_objects/InviteLink';

/**
 * Entrar con un enlace de invitación: en el torneo o la partida, o, con
 * `participantId`, ocupando ese hueco reservado de la partida.
 */
class JoinByInviteLinkUseCase {
  #inviteLinkRepository;

  constructor({ inviteLinkRepository }) {
    if (!inviteLinkRepository) {
      throw new Error('JoinByInviteLinkUseCase requires inviteLinkRepository');
    }
    this.#inviteLinkRepository = inviteLinkRepository;
  }

  /**
   * @param {string} token
   * @param {{participantId?: string|null}} [opciones]
   * @returns {Promise<{targetKind: string, targetId: string, alreadyIn: boolean, pendingApproval: boolean}>}
   * @throws {InviteLinkError}
   */
  async execute(token, { participantId = null } = {}) {
    if (!esUnTokenDeEnlace(token)) {
      throw new InviteLinkError(InviteLinkProblem.NOT_FOUND);
    }
    return participantId
      ? this.#inviteLinkRepository.claim(token, participantId)
      : this.#inviteLinkRepository.join(token);
  }
}

export default JoinByInviteLinkUseCase;
