/** Los 6 números del código del correo (ASCII: la API no acepta otros dígitos). */
const FORMA_DEL_CODIGO = /^[0-9]{6}$/;

/**
 * Confirma que es el dueño antes de vincular o desvincular Google o Apple (BE #753,
 * ADR-061): con la contraseña actual o, si la cuenta no tiene, con el código de 6
 * números que se le manda al correo. Las dos dejan la misma marca de 5 minutos.
 */
class ReauthenticateUseCase {
  /**
   * @param {Object} dependencies
   * @param {import('../../../domain/repositories/IAuthRepository').default} dependencies.authRepository
   */
  constructor({ authRepository }) {
    if (!authRepository) {
      throw new Error('ReauthenticateUseCase requires authRepository');
    }
    this.authRepository = authRepository;
  }

  /**
   * @param {{password?: string, code?: string}} credencial Una de las dos, no las dos
   * @returns {Promise<{expiresIn: number}>}
   */
  async execute(credencial) {
    const { password, code } = credencial ?? {};
    const conContrasena = typeof password === 'string' && password !== '';
    const conCodigo = code !== undefined && code !== null && code !== '';
    // Exactamente una: con las dos la API responde 422
    if (conContrasena === conCodigo) {
      throw new Error('Either the current password or the code is required');
    }
    if (conContrasena)
      return await this.authRepository.reauthenticate({ password });
    if (typeof code !== 'string' || !FORMA_DEL_CODIGO.test(code)) {
      throw new Error('The code must be 6 digits');
    }
    return await this.authRepository.reauthenticate({ code });
  }
}

export default ReauthenticateUseCase;
