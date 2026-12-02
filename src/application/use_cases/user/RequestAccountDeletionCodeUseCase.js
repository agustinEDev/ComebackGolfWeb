/**
 * Pide el código para eliminar la cuenta propia (1 dic 2026). Solo para una
 * cuenta sin contraseña (entra con Google): el backend lo manda al correo de la
 * cuenta y responde 400 `ACCOUNT_HAS_PASSWORD` si la tiene.
 */
class RequestAccountDeletionCodeUseCase {
  /**
   * @param {Object} deps
   * @param {import('../../../domain/repositories/IUserRepository').default} deps.userRepository
   */
  constructor({ userRepository }) {
    if (!userRepository) {
      throw new Error('userRepository is required');
    }
    this.userRepository = userRepository;
  }

  /** @returns {Promise<void>} */
  async execute() {
    await this.userRepository.requestAccountDeletionCode();
  }
}

export default RequestAccountDeletionCodeUseCase;
