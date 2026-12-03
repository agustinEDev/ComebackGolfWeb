/**
 * Vincula Apple a la cuenta con sesión (ADR-016): con el ticket de la vuelta o
 * con el código de la hoja nativa de la app de iOS, y el nonce en crudo.
 */
class LinkAppleAccountUseCase {
  /**
   * @param {Object} dependencies
   * @param {import('../../../domain/repositories/IAuthRepository').default} dependencies.authRepository
   */
  constructor({ authRepository }) {
    if (!authRepository) {
      throw new Error('LinkAppleAccountUseCase requires authRepository');
    }
    this.authRepository = authRepository;
  }

  /**
   * @param {{ticket?: string, authorizationCode?: string, nonce: string, identityToken?: string}} credencial
   * @returns {Promise<{message: string, provider: string, providerEmail: string}>}
   */
  async execute(credencial) {
    const { ticket, authorizationCode, nonce, identityToken } =
      credencial ?? {};
    if (!nonce || typeof nonce !== 'string') {
      throw new Error('Nonce is required');
    }
    if (typeof authorizationCode === 'string' && authorizationCode.trim()) {
      return await this.authRepository.linkAppleNativeAccount({
        authorizationCode: authorizationCode.trim(),
        nonce,
        identityToken,
      });
    }
    if (typeof ticket === 'string' && ticket.trim()) {
      return await this.authRepository.linkAppleAccount(ticket.trim(), nonce);
    }
    throw new Error('Ticket or authorization code is required');
  }
}

export default LinkAppleAccountUseCase;
