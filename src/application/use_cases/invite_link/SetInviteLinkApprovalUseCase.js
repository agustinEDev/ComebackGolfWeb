import { exigeElId, repositorioDe } from './enlaceDelCreador';

/**
 * Aprobar (o no) cada entrada por el enlace de un torneo privado. Al apagarlo,
 * la API deja entrar a las solicitudes de ese enlace que quepan y dice cuántas
 * (`approvedCount`).
 */
class SetInviteLinkApprovalUseCase {
  #inviteLinkRepository;

  constructor(dependencias) {
    this.#inviteLinkRepository = repositorioDe(
      'SetInviteLinkApprovalUseCase',
      dependencias,
    );
  }

  /**
   * @param {string} linkId
   * @param {boolean} requiresApproval
   * @throws {InviteLinkError}
   */
  async execute(linkId, requiresApproval) {
    exigeElId(linkId);
    if (typeof requiresApproval !== 'boolean') {
      throw new Error('requiresApproval must be a boolean');
    }
    return this.#inviteLinkRepository.setApproval(linkId, requiresApproval);
  }
}

export default SetInviteLinkApprovalUseCase;
