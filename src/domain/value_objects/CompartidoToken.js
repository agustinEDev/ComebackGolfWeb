/**
 * La forma de la referencia de lo compartido por WhatsApp (ADR-069 del backend):
 * `secrets.token_urlsafe(24)`, 32 caracteres base64url. La misma que en el Worker
 * de la tarjeta (lo vigila un test). Aparte de `Compartido.js` porque la usa la
 * vuelta tras entrar, que va en el arranque, y el resto solo lo compartido (como
 * `InviteLinkToken.js`).
 */
export const FORMA_DEL_TOKEN_DE_COMPARTIDO = /^[A-Za-z0-9_-]{32}$/;

/**
 * Si un texto tiene la forma de la referencia de un compartido: lo que no la
 * tiene no se le pregunta a la API.
 * @param {unknown} token
 * @returns {boolean}
 */
export const esUnTokenDeCompartido = (token) =>
  typeof token === 'string' && FORMA_DEL_TOKEN_DE_COMPARTIDO.test(token);
