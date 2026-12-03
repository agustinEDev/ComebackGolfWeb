/**
 * Qué se dice cuando falla confirmar que es el dueño antes de vincular o
 * desvincular Google o Apple (BE #753, ADR-061): al pedir el código del correo y al
 * comprobar la contraseña o el código. La clave del texto, del espacio `profile`
 * salvo las que llevan el suyo; por el `errorCode` de la API y, si no lo trae, por
 * el estado. Textos propios y traducidos: el `detail` de la API va en inglés.
 */

const SIN_CONEXION = 'common:sinConexion.mensaje';
const CUENTAS = 'edit.linkedAccounts';

/** La API dice que la cuenta tiene contraseña: se confirma con ella. */
export const CON_CONTRASENA = 'ACCOUNT_HAS_PASSWORD';
/** La API dice que la cuenta no tiene contraseña: se confirma con el código. */
export const SIN_CONTRASENA = 'ACCOUNT_WITHOUT_PASSWORD';

const AL_PEDIR = {
  [CON_CONTRASENA]: `${CUENTAS}.codeHasPassword`,
  REAUTHENTICATION_NEEDS_VERIFIED_EMAIL: `${CUENTAS}.codeNeedsVerifiedEmail`,
  REAUTHENTICATION_EMAIL_UNREACHABLE: `${CUENTAS}.codeEmailUnreachable`,
  REAUTHENTICATION_CODE_NOT_SENT: `${CUENTAS}.codeNotSent`,
};

/**
 * @param {any} error El fallo de `POST /auth/reauthenticate/code`
 * @returns {string}
 */
export const claveDelErrorAlPedirElCodigo = (error) => {
  if (error?.sinConexion === true) return SIN_CONEXION;
  const porCodigo = AL_PEDIR[error?.errorCode];
  if (porCodigo) return porCodigo;
  // 3 por hora: «espera un momento» sería falso
  if (error?.status === 429) return `${CUENTAS}.codeTooMany`;
  return `${CUENTAS}.codeNotSent`;
};

const AL_CONFIRMAR = {
  CURRENT_PASSWORD_INCORRECT: `${CUENTAS}.wrongPassword`,
  INVALID_REAUTHENTICATION_CODE: `${CUENTAS}.invalidCode`,
  [CON_CONTRASENA]: `${CUENTAS}.codeHasPassword`,
  [SIN_CONTRASENA]: `${CUENTAS}.passwordNotSet`,
  TOO_MANY_SECURITY_CHANGES: 'toasts.tooManySecurityChanges',
};

/**
 * @param {any} error El fallo de `POST /auth/reauthenticate`
 * @param {{conCodigo?: boolean}} [opciones] Si se confirmaba con el código
 * @returns {string}
 */
export const claveDelErrorAlConfirmar = (error, { conCodigo = false } = {}) => {
  if (error?.sinConexion === true) return SIN_CONEXION;
  const porCodigo = AL_CONFIRMAR[error?.errorCode];
  if (porCodigo) return porCodigo;
  if (error?.status === 429) return 'toasts.tooManySecurityChanges';
  return conCodigo
    ? `${CUENTAS}.codeCheckFailed`
    : `${CUENTAS}.passwordCheckFailed`;
};
