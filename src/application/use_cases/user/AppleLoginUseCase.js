/**
 * Entra o se registra con Apple (ADR-016): con el ticket de la vuelta (web, PWA,
 * app de Android) o con el código de la hoja nativa (app de iOS). En los dos
 * casos va el nonce en crudo guardado al empezar: sin él la API no da por bueno
 * el `id_token`, así que ni se pregunta.
 */
class AppleLoginUseCase {
  /**
   * @param {Object} dependencies
   * @param {import('../../../domain/repositories/IAuthRepository').default} dependencies.authRepository
   */
  constructor({ authRepository }) {
    if (!authRepository) {
      throw new Error('AppleLoginUseCase requires authRepository');
    }
    this.authRepository = authRepository;
  }

  /**
   * @param {{ticket?: string, authorizationCode?: string, nonce: string, identityToken?: string, givenName?: string, familyName?: string}} credencial
   * @returns {Promise<{user: import('../../../domain/entities/User').default, csrfToken: string, isNewUser: boolean, nameMissing: boolean}>}
   */
  async execute(credencial) {
    const {
      ticket,
      authorizationCode,
      nonce,
      identityToken,
      givenName,
      familyName,
    } = credencial ?? {};
    if (!nonce || typeof nonce !== 'string') {
      throw new Error('Nonce is required');
    }
    if (typeof authorizationCode === 'string' && authorizationCode.trim()) {
      return await this.authRepository.appleNativeLogin({
        authorizationCode: authorizationCode.trim(),
        nonce,
        identityToken,
        givenName,
        familyName,
      });
    }
    if (typeof ticket === 'string' && ticket.trim()) {
      return await this.authRepository.appleLogin(ticket.trim(), nonce);
    }
    throw new Error('Ticket or authorization code is required');
  }
}

export default AppleLoginUseCase;
