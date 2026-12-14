import { exigeElId, repositorioDe } from './enlaceDelCreador';

/** Sacar otro enlace: el de antes deja de valer. Solo su creador. */
class RotateInviteLinkUseCase {
  #inviteLinkRepository;

  constructor(dependencias) {
    this.#inviteLinkRepository = repositorioDe(
      'RotateInviteLinkUseCase',
      dependencias,
    );
  }

  /** @param {string} linkId @throws {InviteLinkError} */
  async execute(linkId) {
    exigeElId(linkId);
    return this.#inviteLinkRepository.rotate(linkId);
  }
}

export default RotateInviteLinkUseCase;
