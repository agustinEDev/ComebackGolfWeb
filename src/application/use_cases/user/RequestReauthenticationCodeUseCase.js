/**
 * Pide el código de 6 números para confirmar que es el dueño (ADR-061): solo para
 * una cuenta sin contraseña y con el correo verificado. La API lo manda al correo de
 * la cuenta, vale 10 minutos y pedir otro anula el anterior.
 */
class RequestReauthenticationCodeUseCase {
  /**
   * @param {Object} dependencies
   * @param {import('../../../domain/repositories/IAuthRepository').default} dependencies.authRepository
   */
  constructor({ authRepository }) {
    if (!authRepository) {
      throw new Error(
        'RequestReauthenticationCodeUseCase requires authRepository',
      );
    }
    this.authRepository = authRepository;
  }

  /** @returns {Promise<{expiresIn: number}>} */
  async execute() {
    return await this.authRepository.requestReauthenticationCode();
  }
}

export default RequestReauthenticationCodeUseCase;
