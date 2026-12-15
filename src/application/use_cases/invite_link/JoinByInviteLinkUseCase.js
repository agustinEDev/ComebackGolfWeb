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
   * Entrar con el enlace: el de grupo de un torneo o el personal (ADR-067), que
   * lleva a su sitio sin elegir nada.
   * @param {string} token
   * @returns {Promise<{targetKind: string, targetId: string, alreadyIn: boolean, pendingApproval: boolean}>}
   * @throws {InviteLinkError}
   */
  async execute(token) {
    if (!esUnTokenDeEnlace(token)) {
      throw new InviteLinkError(InviteLinkProblem.NOT_FOUND);
    }
    return this.#inviteLinkRepository.join(token);
  }
}

export default JoinByInviteLinkUseCase;
