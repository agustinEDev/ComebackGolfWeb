import IAuthRepository from '../../domain/repositories/IAuthRepository.js';
import User from '../../domain/entities/User.js';
import { normalizaIdioma } from '../../domain/services/preferenciasDeLaCuenta.js';
import apiRequest, {
  apuntaElCierrePendiente,
  mandaElCierrePendiente,
} from '../http/api.js';

/**
 * El cuerpo de las rutas nativas de Apple: el nombre solo si lo dio Apple (la
 * primera vez), y sin campos vacíos.
 * @param {{authorizationCode: string, nonce: string, identityToken?: string, givenName?: string, familyName?: string}} credencial
 */
const cuerpoNativoDeApple = ({
  authorizationCode,
  nonce,
  identityToken,
  givenName,
  familyName,
}) => ({
  authorization_code: authorizationCode,
  nonce,
  // El `identityToken` de la hoja: la API comprueba en él el nonce si el canje
  // del código no lo trae (ADR-060)
  ...(identityToken ? { identity_token: identityToken } : {}),
  ...(givenName ? { given_name: givenName } : {}),
  ...(familyName ? { family_name: familyName } : {}),
});

/**
 * Un rechazo esperado del login: su código (el texto lo pone la pantalla) y su
 * estado, para que `registraElFallo` no lo mande a Sentry (FRONTEND-3E).
 *
 * @returns {Error & {code: string, status: number}}
 */
const rechazoDelLogin = (code, status) =>
  Object.assign(new Error(code), { code, status });

class ApiAuthRepository extends IAuthRepository {
  /** @type {() => unknown} */
  #idiomaDeLaInterfaz;

  /**
   * @param {{idiomaDeLaInterfaz?: () => unknown}} [deps] El idioma en que se ve
   *   la web: va con el alta (API ADR-064) para que la cuenta nazca con él. Lo
   *   da la composition root (la infraestructura no conoce i18next)
   */
  constructor({ idiomaDeLaInterfaz = () => null } = {}) {
    super();
    this.#idiomaDeLaInterfaz = idiomaDeLaInterfaz;
  }

  /**
   * El cuerpo de un alta con el idioma de la web, si es uno de la cuenta. La
   * API lo guarda solo si la petición crea la cuenta; entrar en una que ya
   * existe no lo toca. Un fallo al leerlo no puede costar el alta.
   */
  #conIdioma(cuerpo) {
    let idioma;
    try {
      idioma = normalizaIdioma(this.#idiomaDeLaInterfaz());
    } catch {
      idioma = null;
    }
    return idioma ? { ...cuerpo, language: idioma } : cuerpo;
  }

  /**
   * @override
   */
  async login(email, password) {
    // 'email' y 'password' ahora son Value Objects
    try {
      const data = await apiRequest('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: email.getValue(),
          password: password.getValue(),
        }),
      });

      // Los tokens de sesión van solo en cookies httpOnly (fase 3): del cuerpo solo se
      // lee el csrf_token, que hace falta para POST/PUT/PATCH/DELETE
      return {
        user: new User(data.user),
        csrfToken: data.csrf_token,
      };
    } catch (error) {
      // HTTP 423: demasiados fallos desde esta red para esta cuenta (BE #732). Con su
      // código: el texto, traducido, lo pone la pantalla. Y con su estado: es un
      // rechazo esperado, que `registraElFallo` no manda a Sentry (FRONTEND-3E)
      if (error.status === 423 || error.statusCode === 423)
        throw rechazoDelLogin('LOGIN_LOCKED', 423);

      // HTTP 401: correo o contraseña mal. Con su código: el texto, traducido, lo pone
      // la pantalla (antes salía este mensaje, en inglés, en cualquier idioma)
      if (error.status === 401 || error.statusCode === 401)
        throw rechazoDelLogin('INVALID_CREDENTIALS', 401);
      throw error;
    }
  }

  /**
   * @override
   */
  async register(userData) {
    // Construir el payload con todos los campos
    // Backend acepta country_code como opcional (puede ser null)
    const payload = {
      first_name: userData.firstName,
      last_name: userData.lastName,
      email: userData.email.getValue(),
      password: userData.password.getValue(),
      country_code: userData.countryCode ? userData.countryCode.value() : null,
      gender: userData.gender || null,
      // Obligatorio y solo `true`: sin él, el backend responde 422 (F1)
      accept_terms: userData.acceptTerms === true,
    };

    const data = await apiRequest('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(this.#conIdioma(payload)),
    });

    return new User(data);
  }

  /**
   * @override
   */
  async verifyEmail(token) {
    const data = await apiRequest('/api/v1/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });

    // Verificar no abre sesión (BE #753): solo { message, email_verified }. Ni
    // tokens ni usuario del cuerpo, aunque vinieran (fase 3)
    return { emailVerified: data?.email_verified !== false };
  }

  /**
   * @override
   */
  async resendVerificationLink(token) {
    // Sin sesión y exenta de CSRF: la pantalla del enlace caducado (fase 3)
    await apiRequest('/api/v1/auth/resend-verification-link', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  }

  /**
   * Request password reset email
   * @param {string} email - User email address
   * @returns {Promise<{message: string}>} Success message (always generic for anti-enumeration)
   * @override
   */
  async requestPasswordReset(email) {
    const data = await apiRequest('/api/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });

    // Backend always returns 200 OK with generic message (anti-enumeration)
    return {
      message: data.message,
    };
  }

  /**
   * Validate password reset token
   * @param {string} token - Reset token from email
   * @returns {Promise<{valid: boolean, message: string}>} Token validation result.
   *   An invalid or expired token is a 200 with valid:false, not an error (FE #775)
   * @throws {Error} On network or HTTP errors (e.g. 429 from the rate limit)
   * @override
   */
  async validateResetToken(token) {
    // POST con el token en el cuerpo (fase 3): en la URL acababa en los logs de acceso
    // y del proxy. El GET de antes desaparece en el backend 2.58.0
    const data = await apiRequest('/api/v1/auth/validate-reset-token', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });

    // 200 always: `valid` says whether the token is usable
    return {
      valid: data.valid,
      message: data.message,
    };
  }

  /**
   * Reset user password with token
   * @param {string} token - Reset token from email
   * @param {string} newPassword - New password (already validated by Use Case)
   * @returns {Promise<{message: string}>} Success message
   * @throws {Error} If token is invalid/expired or password doesn't meet requirements
   * @override
   */
  async resetPassword(token, newPassword) {
    const data = await apiRequest('/api/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({
        token,
        new_password: newPassword,
      }),
    });

    // Backend invalidates all refresh tokens (logout on all devices)
    return {
      message: data.message,
    };
  }
  /**
   * @override
   */
  async googleLogin(
    authorizationCode,
    codeVerifier,
    { desdeLaApp = false } = {},
  ) {
    // Sin 423 que traducir: el bloqueo por fallos de contraseña no frena a Google (BE #732)
    // Con el verifier de PKCE: sin él, un código robado se podría canjear (fase 3)
    const data = await apiRequest('/api/v1/auth/google', {
      method: 'POST',
      body: JSON.stringify(
        this.#conIdioma({
          authorization_code: authorizationCode,
          code_verifier: codeVerifier,
          // Solo cuando es verdad: sin el campo, el canje es el de siempre
          ...(desdeLaApp === true ? { from_app: true } : {}),
        }),
      ),
    });

    return {
      user: new User(data.user),
      csrfToken: data.csrf_token,
      isNewUser: data.is_new_user || false,
    };
  }

  /**
   * @override
   * @param {{password?: string, code?: string}} credencial
   */
  async reauthenticate({ password, code }) {
    // Solo la que trae: con las dos, la API responde 422
    const data = await apiRequest('/api/v1/auth/reauthenticate', {
      method: 'POST',
      body: JSON.stringify(code === undefined ? { password } : { code }),
    });
    return { expiresIn: data.expires_in };
  }

  /**
   * @override
   */
  async requestReauthenticationCode() {
    const data = await apiRequest('/api/v1/auth/reauthenticate/code', {
      method: 'POST',
    });
    return { expiresIn: data?.expires_in };
  }

  /**
   * @override
   */
  async linkGoogleAccount(
    authorizationCode,
    codeVerifier,
    { desdeLaApp = false } = {},
  ) {
    const data = await apiRequest('/api/v1/auth/google/link', {
      method: 'POST',
      body: JSON.stringify({
        authorization_code: authorizationCode,
        code_verifier: codeVerifier,
        // Solo cuando es verdad: sin el campo, el canje es el de siempre
        ...(desdeLaApp === true ? { from_app: true } : {}),
      }),
    });

    return {
      message: data.message,
      provider: data.provider,
      providerEmail: data.provider_email,
    };
  }

  /**
   * @override
   */
  async unlinkGoogleAccount() {
    const data = await apiRequest('/api/v1/auth/google/unlink', {
      method: 'DELETE',
    });

    return {
      message: data.message,
      provider: data.provider,
    };
  }

  /**
   * La sesión que abre Apple: como la de Google, más `name_missing` (ADR-060).
   */
  #sesionDeApple(data) {
    return {
      user: new User(data.user),
      csrfToken: data.csrf_token,
      isNewUser: data.is_new_user === true,
      nameMissing: data.name_missing === true,
    };
  }

  /**
   * @override
   */
  async appleLogin(ticket, nonce) {
    const data = await apiRequest('/api/v1/auth/apple', {
      method: 'POST',
      body: JSON.stringify(this.#conIdioma({ ticket, nonce })),
    });
    return this.#sesionDeApple(data);
  }

  /**
   * @override
   */
  async appleNativeLogin({
    authorizationCode,
    nonce,
    identityToken,
    givenName,
    familyName,
  }) {
    const data = await apiRequest('/api/v1/auth/apple/native', {
      method: 'POST',
      body: JSON.stringify(
        this.#conIdioma(
          cuerpoNativoDeApple({
            authorizationCode,
            nonce,
            identityToken,
            givenName,
            familyName,
          }),
        ),
      ),
    });
    return this.#sesionDeApple(data);
  }

  /**
   * @override
   */
  async linkAppleAccount(ticket, nonce) {
    const data = await apiRequest('/api/v1/auth/apple/link', {
      method: 'POST',
      body: JSON.stringify({ ticket, nonce }),
    });
    return {
      message: data.message,
      provider: data.provider,
      providerEmail: data.provider_email,
    };
  }

  /**
   * @override
   */
  async linkAppleNativeAccount({ authorizationCode, nonce, identityToken }) {
    const data = await apiRequest('/api/v1/auth/apple/native/link', {
      method: 'POST',
      body: JSON.stringify(
        cuerpoNativoDeApple({ authorizationCode, nonce, identityToken }),
      ),
    });
    return {
      message: data.message,
      provider: data.provider,
      providerEmail: data.provider_email,
    };
  }

  /**
   * @override
   */
  async unlinkAppleAccount() {
    const data = await apiRequest('/api/v1/auth/apple/unlink', {
      method: 'DELETE',
    });
    return { message: data.message, provider: data.provider };
  }

  /**
   * @override
   */
  async logout() {
    // Pendiente hasta que el servidor lo confirme: sin cobertura, o si la recarga de
    // la salida corta la petición, la sesión seguiría viva y quien abra la app
    // después entraría. Con la marca, el cierre va antes que cualquier otra
    // petición; y es el mismo envío, con su candado entre pestañas (F-01)
    apuntaElCierrePendiente();
    await mandaElCierrePendiente();
    return { success: true };
  }

  /**
   * @override
   */
  async resendVerificationEmail(email) {
    const data = await apiRequest('/api/v1/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    return { message: data.message || 'Verification email sent' };
  }
}

export default ApiAuthRepository;
