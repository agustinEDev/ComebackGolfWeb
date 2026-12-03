/**
 * El texto (clave del espacio `auth`) de cada fallo al entrar, vincular o
 * desvincular Apple (backend ADR-060). Textos propios y traducidos: el
 * `detail` del backend va siempre en inglés.
 */
const POR_CODIGO = {
  APPLE_AUTH_FAILED: 'apple.authFailed',
  APPLE_EMAIL_MISSING: 'apple.emailMissing',
  APPLE_EMAIL_NOT_VERIFIED: 'apple.emailNotVerified',
  ACCOUNT_DEACTIVATED: 'apple.accountDeactivated',
  APPLE_ACCOUNT_LINKED_TO_ANOTHER_APPLE: 'apple.linkedToAnotherApple',
  APPLE_LINK_NEEDS_VERIFIED_EMAIL: 'apple.linkNeedsVerifiedEmail',
  APPLE_ALREADY_LINKED: 'apple.alreadyLinked',
  APPLE_ALREADY_LINKED_TO_ANOTHER_ACCOUNT:
    'apple.alreadyLinkedToAnotherAccount',
  APPLE_NOT_LINKED: 'apple.notLinked',
  APPLE_ONLY_SIGN_IN_METHOD: 'apple.onlySignInMethod',
  REAUTHENTICATION_REQUIRED: 'apple.reauthRequired',
};

/**
 * @param {{errorCode?: string, status?: number}|null|undefined} error
 * @param {'login'|'link'|'unlink'} flow
 * @returns {string} La clave del texto, en el espacio `auth`
 */
export function claveDelErrorDeApple(error, flow) {
  const porCodigo = POR_CODIGO[error?.errorCode];
  if (porCodigo) return porCodigo;
  // Entrar: 30 por minuto (un momento). Vincular y desvincular: 10 por hora cada
  // ruta, por usuario: «un momento» sería falso
  if (error?.status === 429)
    return flow === 'link' || flow === 'unlink'
      ? 'apple.tooManyLinkChanges'
      : 'apple.rateLimited';
  if (flow === 'unlink') return 'apple.unlinkError';
  return flow === 'link' ? 'apple.linkError' : 'apple.genericError';
}

/**
 * Si el fallo se arregla entrando con correo y contraseña (la cuenta ya tiene
 * otro Apple vinculado): la pantalla ofrece ese botón. El caso de Google lo
 * trata su propia vuelta (`GoogleCallback`).
 * @param {{errorCode?: string}|null|undefined} error
 * @returns {boolean}
 */
export const seArreglaEntrandoConCorreo = (error) =>
  error?.errorCode === 'APPLE_ACCOUNT_LINKED_TO_ANOTHER_APPLE';
