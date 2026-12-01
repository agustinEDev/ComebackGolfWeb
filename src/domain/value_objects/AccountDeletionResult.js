/**
 * Qué pasó al eliminar la cuenta propia (1 dic 2026), según el backend:
 *
 * - `DELETED`: no tenía actividad de la que dependan otros, y se borró entera.
 * - `DEACTIVATED`: sí la tenía; queda desactivada al momento y el resto de sus
 *   datos personales se suprimen en el plazo de un mes.
 *
 * @readonly
 * @enum {string}
 */
export const AccountDeletionResult = Object.freeze({
  DELETED: 'deleted',
  DEACTIVATED: 'deactivated',
});

/** Los 6 números del código que llega por correo a una cuenta sin contraseña. */
export const CODIGO_DE_BORRADO = /^\d{6}$/;
