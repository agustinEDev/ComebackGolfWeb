class UnlinkAppleAccountUseCase {
  /**
   * @param {Object} dependencies
   * @param {import('../../../domain/repositories/IAuthRepository').default} dependencies.authRepository
   */
  constructor({ authRepository }) {
    if (!authRepository) {
      throw new Error('UnlinkAppleAccountUseCase requires authRepository');
    }
    this.authRepository = authRepository;
  }

  /**
   * Desvincula Apple de la cuenta con sesión; la API revoca su token.
   * @returns {Promise<{message: string, provider: string}>}
   */
  async execute() {
    return await this.authRepository.unlinkAppleAccount();
  }
}

export default UnlinkAppleAccountUseCase;
