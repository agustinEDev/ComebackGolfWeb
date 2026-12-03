/** @typedef {import('../value_objects/Email').default} Email */
/** @typedef {import('../value_objects/Password').default} Password */

class IAuthRepository {
  /**
   * Autentica a un usuario.
   * @param {Email} email - El email del usuario como Value Object.
   * @param {Password} password - La contraseña del usuario como Value Object. // <-- CAMBIO AQUÍ
   * @returns {Promise<{user: import('../entities/User').default, csrfToken: string}>} El usuario y el
   *   token CSRF. Los tokens de sesión van solo en cookies httpOnly (fase 3).
   */
  async login(email, password) {
    throw new Error('Method not implemented: login');
  }

  /**
   * Registra un nuevo usuario.
   * @param {Object} userData - Los datos del nuevo usuario (firstName, lastName, email, password).
   * @param {string} userData.firstName - El nombre del usuario.
   * @param {string} userData.lastName - El apellido del usuario.
   * @param {Email} userData.email - El email del usuario como Value Object.
   * @param {Password} userData.password - La contraseña del usuario como Value Object. // <-- CAMBIO AQUÍ
   * @param {?import('../value_objects/CountryCode').CountryCode} [userData.countryCode] - Opcional
   * @param {?string} [userData.gender] - MALE, FEMALE o null
   * @param {boolean} [userData.acceptTerms] - Solo vale `true`: sin él, el backend responde 422
   * @returns {Promise<import('../entities/User').default>} El objeto User recién creado.
   */
  async register(userData) {
    throw new Error('Method not implemented: register');
  }

  /**
   * Verifica el email de un usuario usando un token.
   * @param {string} token - El token de verificación.
   * @returns {Promise<{emailVerified: boolean}>} Verificar no abre sesión (BE #753).
   * @throws {Error} Con `errorCode` VERIFICATION_TOKEN_EXPIRED si el enlace caducó.
   */
  async verifyEmail(token) {
    throw new Error('Method not implemented: verifyEmail');
  }

  /**
   * Authenticate or register a user via Google OAuth.
   * @param {string} authorizationCode - The authorization code from Google.
   * @param {string} codeVerifier - El verifier de PKCE de la ida (fase 3).
   * @param {{desdeLaApp?: boolean}} [_opciones] - `desdeLaApp`: el código se pidió
   *   desde la app de las tiendas, con su dirección de vuelta (ADR-014).
   * @returns {Promise<{user: import('../entities/User').default, csrfToken: string, isNewUser: boolean}>}
   */
  async googleLogin(authorizationCode, codeVerifier, _opciones) {
    throw new Error('Method not implemented: googleLogin');
  }

  /**
   * Confirma que es el dueño antes de vincular o desvincular Google o Apple (BE #753,
   * ADR-061): con la contraseña actual o con el código del correo. Deja una marca de
   * 5 minutos en una cookie httpOnly.
   * @param {{password?: string, code?: string}} _credencial Una de las dos
   * @returns {Promise<{expiresIn: number}>}
   */
  async reauthenticate(_credencial) {
    throw new Error('Method not implemented: reauthenticate');
  }

  /**
   * Pide el código de 6 números para confirmar que es el dueño (ADR-061): solo una
   * cuenta sin contraseña. Va al correo de la cuenta y vale 10 minutos.
   * @returns {Promise<{expiresIn: number}>}
   */
  async requestReauthenticationCode() {
    throw new Error('Method not implemented: requestReauthenticationCode');
  }

  /**
   * Link a Google account to an existing authenticated user.
   * @param {string} authorizationCode - The authorization code from Google.
   * @param {string} codeVerifier - El verifier de PKCE de la ida (fase 3).
   * @param {{desdeLaApp?: boolean}} [_opciones] - `desdeLaApp`: el código se pidió
   *   desde la app de las tiendas, con su dirección de vuelta (ADR-014).
   * @returns {Promise<{message: string, provider: string, providerEmail: string}>}
   */
  async linkGoogleAccount(authorizationCode, codeVerifier, _opciones) {
    throw new Error('Method not implemented: linkGoogleAccount');
  }

  /**
   * Unlink a Google account from an authenticated user.
   * @returns {Promise<{message: string, provider: string}>}
   */
  async unlinkGoogleAccount() {
    throw new Error('Method not implemented: unlinkGoogleAccount');
  }

  /**
   * Entra o se registra con Apple con el ticket de la vuelta (ADR-016).
   * @param {string} ticket - El ticket sellado por la API en la vuelta de Apple.
   * @param {string} nonce - El nonce en crudo guardado al salir a Apple.
   * @returns {Promise<{user: import('../entities/User').default, csrfToken: string, isNewUser: boolean, nameMissing: boolean}>}
   */
  async appleLogin(ticket, nonce) {
    throw new Error('Method not implemented: appleLogin');
  }

  /**
   * Entra o se registra con Apple desde la hoja nativa de la app de iOS.
   * @param {{authorizationCode: string, nonce: string, identityToken?: string, givenName?: string, familyName?: string}} _credencial
   * @returns {Promise<{user: import('../entities/User').default, csrfToken: string, isNewUser: boolean, nameMissing: boolean}>}
   */
  async appleNativeLogin(_credencial) {
    throw new Error('Method not implemented: appleNativeLogin');
  }

  /**
   * Vincula Apple a la cuenta con sesión, con el ticket de la vuelta.
   * @param {string} ticket
   * @param {string} nonce
   * @returns {Promise<{message: string, provider: string, providerEmail: string}>}
   */
  async linkAppleAccount(ticket, nonce) {
    throw new Error('Method not implemented: linkAppleAccount');
  }

  /**
   * Vincula Apple a la cuenta con sesión desde la hoja nativa de la app de iOS.
   * @param {{authorizationCode: string, nonce: string, identityToken?: string}} _credencial
   * @returns {Promise<{message: string, provider: string, providerEmail: string}>}
   */
  async linkAppleNativeAccount(_credencial) {
    throw new Error('Method not implemented: linkAppleNativeAccount');
  }

  /**
   * Desvincula Apple de la cuenta con sesión (la API revoca su token).
   * @returns {Promise<{message: string, provider: string}>}
   */
  async unlinkAppleAccount() {
    throw new Error('Method not implemented: unlinkAppleAccount');
  }

  /**
   * Logout the current user (invalidate session/cookies).
   * @returns {Promise<{success: boolean}>}
   */
  async logout() {
    throw new Error('Method not implemented: logout');
  }

  /**
   * Resend email verification to the user.
   * @param {string} email - The user's email address.
   * @returns {Promise<{message: string}>}
   */
  async resendVerificationEmail(email) {
    throw new Error('Method not implemented: resendVerificationEmail');
  }

  /**
   * Pide otro enlace de verificación con el caducado, sin sesión (fase 3). La respuesta
   * no dice si se envió.
   * @param {string} token - El token del enlace caducado.
   * @returns {Promise<void>}
   */
  async resendVerificationLink(token) {
    throw new Error('Method not implemented: resendVerificationLink');
  }

  /**
   * Pide el correo de recuperación de contraseña. La respuesta es siempre genérica,
   * exista o no la cuenta (anti-enumeración).
   * @param {string} email
   * @returns {Promise<{message: string}>}
   */
  async requestPasswordReset(email) {
    throw new Error('Method not implemented: requestPasswordReset');
  }

  /**
   * Comprueba un token de recuperación antes de pedir la contraseña nueva. Un token
   * inválido o caducado es `valid: false`, no un error.
   * @param {string} token
   * @returns {Promise<{valid: boolean, message: string}>}
   */
  async validateResetToken(token) {
    throw new Error('Method not implemented: validateResetToken');
  }

  /**
   * Cambia la contraseña con el token de recuperación.
   * @param {string} token
   * @param {string} newPassword
   * @returns {Promise<{message: string}>}
   */
  async resetPassword(token, newPassword) {
    throw new Error('Method not implemented: resetPassword');
  }
}

export default IAuthRepository;
