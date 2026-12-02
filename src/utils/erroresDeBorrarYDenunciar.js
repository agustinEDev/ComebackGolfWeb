/**
 * Qué se dice cuando falla eliminar la cuenta propia, pedir su código o
 * denunciar a un jugador (1 dic 2026): la clave del texto, por el `errorCode`
 * de la API y, si no lo trae, por el estado. Las claves sin espacio de nombres
 * son de `profile` (eliminar) o de `playerProfile` (denunciar).
 */

const SIN_CONEXION = 'common:sinConexion.mensaje';

const sinRed = (error) => error?.sinConexion === true;

/** @param {any} error */
export const claveDelErrorAlEliminar = (error) => {
  if (sinRed(error)) return SIN_CONEXION;
  const codigo = error?.errorCode;
  // El 401 que llega aquí es la contraseña: el de token se refresca, o cierra la
  // sesión, antes de volver (RUTAS_CON_CONTRASENA_ACTUAL)
  if (codigo === 'CURRENT_PASSWORD_INCORRECT' || error?.status === 401)
    return 'edit.linkedAccounts.wrongPassword';
  if (codigo === 'INVALID_DELETION_CODE')
    return 'deleteAccount.errors.invalidCode';
  if (codigo === 'ADMIN_CANNOT_DELETE_OWN_ACCOUNT')
    return 'deleteAccount.errors.admin';
  // La cuenta no confirma con lo que se ha mandado (contraseña o código): la
  // página cambia de método y dice el texto del que toca
  if (codigo === 'CONFIRMATION_METHOD_MISMATCH')
    return 'deleteAccount.errors.methodMismatch';
  if (error?.status === 429) return 'deleteAccount.errors.tooMany';
  return 'deleteAccount.errors.generic';
};

/** @param {any} error */
export const claveDelErrorAlPedirElCodigo = (error) => {
  if (sinRed(error)) return SIN_CONEXION;
  if (error?.errorCode === 'ACCOUNT_HAS_PASSWORD')
    return 'deleteAccount.errors.hasPassword';
  if (error?.errorCode === 'ADMIN_CANNOT_DELETE_OWN_ACCOUNT')
    return 'deleteAccount.errors.admin';
  if (error?.status === 429) return 'deleteAccount.errors.tooManyCodes';
  return 'deleteAccount.errors.codeNotSent';
};

/** @param {any} error */
export const claveDelErrorAlDenunciar = (error) => {
  if (sinRed(error)) return SIN_CONEXION;
  if (error?.errorCode === 'REPORT_LIMIT_REACHED') return 'report.errors.limit';
  // Otro 429 es el límite por minuto de las peticiones, no el de las denuncias del
  // día: «inténtalo mañana» sería falso (CodeRabbit)
  if (error?.status === 429) return 'common:demasiadasPeticiones';
  if (error?.errorCode === 'CANNOT_REPORT_YOURSELF')
    return 'report.errors.yourself';
  if (error?.status === 404) return 'report.errors.notFound';
  if (error?.status === 422) return 'report.errors.invalid';
  return 'report.errors.generic';
};
