// Como la API: 1 a 100 caracteres
const LARGO_MAXIMO = 100;

/**
 * Invitar a alguien a un torneo por WhatsApp (ADR-067; R11): una invitación
 * personal, solo con su nombre. Su enlace personal se pide después con su id.
 * Solo el creador del torneo (lo comprueba la API).
 */
class SendPersonalInvitationUseCase {
  #personalInvitationRepository;

  /** @param {{personalInvitationRepository?: Object}} [dependencias] */
  constructor({ personalInvitationRepository } = {}) {
    if (!personalInvitationRepository) {
      throw new Error(
        'SendPersonalInvitationUseCase requires personalInvitationRepository',
      );
    }
    this.#personalInvitationRepository = personalInvitationRepository;
  }

  /**
   * @param {string} competitionId
   * @param {string} inviteeName
   * @returns {Promise<{id: string, inviteeName: string|null}>}
   */
  async execute(competitionId, inviteeName) {
    if (!competitionId || typeof competitionId !== 'string') {
      throw new Error('competitionId is required');
    }
    const nombre = typeof inviteeName === 'string' ? inviteeName.trim() : '';
    if (!nombre || nombre.length > LARGO_MAXIMO) {
      throw new Error('inviteeName must be 1 to 100 characters');
    }
    return this.#personalInvitationRepository.send(competitionId, nombre);
  }
}

export default SendPersonalInvitationUseCase;
