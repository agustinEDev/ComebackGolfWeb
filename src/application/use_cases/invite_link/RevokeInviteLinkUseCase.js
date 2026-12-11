import { exigeElId, repositorioDe } from './enlaceDelCreador';

/** Anular el enlace: deja de valer y no enseña nada. Solo su creador. */
class RevokeInviteLinkUseCase {
  #inviteLinkRepository;

  constructor(dependencias) {
    this.#inviteLinkRepository = repositorioDe(
      'RevokeInviteLinkUseCase',
      dependencias,
    );
  }

  /** @param {string} linkId @throws {InviteLinkError} */
  async execute(linkId) {
    exigeElId(linkId);
    await this.#inviteLinkRepository.revoke(linkId);
  }
}

export default RevokeInviteLinkUseCase;
