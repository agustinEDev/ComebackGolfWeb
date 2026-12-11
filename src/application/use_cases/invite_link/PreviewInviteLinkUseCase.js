import {
  InviteLinkError,
  InviteLinkProblem,
  esUnTokenDeEnlace,
} from '../../../domain/value_objects/InviteLink';

/**
 * La vista previa de un enlace de invitación. Un token sin la forma de uno no
 * se le pregunta a la API: no hay enlace que pueda valer.
 */
class PreviewInviteLinkUseCase {
  #inviteLinkRepository;

  constructor({ inviteLinkRepository }) {
    if (!inviteLinkRepository) {
      throw new Error('PreviewInviteLinkUseCase requires inviteLinkRepository');
    }
    this.#inviteLinkRepository = inviteLinkRepository;
  }

  /**
   * @param {string} token
   * @returns {Promise<Object>}
   * @throws {InviteLinkError}
   */
  async execute(token) {
    if (!esUnTokenDeEnlace(token)) {
      throw new InviteLinkError(InviteLinkProblem.NOT_FOUND);
    }
    return this.#inviteLinkRepository.preview(token);
  }
}

export default PreviewInviteLinkUseCase;
