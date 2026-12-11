/**
 * La forma del token de un enlace de invitación (ADR-066 del backend):
 * `b64url(id)` y `b64url(mac)`, 16 bytes cada uno sin relleno: 22 caracteres.
 * Aparte de `InviteLink.js` porque la usa la vuelta tras entrar, que va en el
 * arranque, y el resto solo la página del enlace.
 */
export const FORMA_DEL_TOKEN = /^[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{22}$/;

/**
 * Si un texto tiene la forma de un token de enlace. Lo que no la tiene no se le
 * pregunta a la API: no hay enlace que pueda valer.
 * @param {unknown} token
 * @returns {boolean}
 */
export const esUnTokenDeEnlace = (token) =>
  typeof token === 'string' && FORMA_DEL_TOKEN.test(token);
