/**
 * Qué pasó al eliminar la cuenta propia (1 dic 2026), según el backend.
 *
 * Desde el 2 dic 2026 solo hay uno, `DELETED`: la cuenta se anonimiza al momento
 * («Jugador eliminado»: se borran sus datos personales y lo que necesitan los
 * demás se queda). Ya no existe «desactivada»; si la cuenta está en algo que no
 * ha terminado, la API responde 409 y no se elimina.
 *
 * @readonly
 * @enum {string}
 */
export const AccountDeletionResult = Object.freeze({
  DELETED: 'deleted',
});

/** Los 6 números del código que llega por correo a una cuenta sin contraseña. */
export const CODIGO_DE_BORRADO = /^\d{6}$/;
