/**
 * Un error de dominio: su código (el texto, traducido, lo pone la pantalla), el
 * estado HTTP de la respuesta y el error original como `cause`, que no se manda a
 * Sentry. Con su estado, `registraElFallo` no avisa de un rechazo esperado (un
 * 4xx) y sí de un fallo de verdad (FRONTEND-3E).
 *
 * @param {string} code
 * @param {number|undefined} status - El de la respuesta (sin respuesta, ninguno)
 * @param {unknown} cause - El error original
 * @param {string} [message] - Por defecto, el propio código
 * @returns {Error & {code: string, status?: number}}
 */
export const errorDeDominio = (code, status, cause, message = code) =>
  Object.assign(new Error(message, { cause }), { code, status });
