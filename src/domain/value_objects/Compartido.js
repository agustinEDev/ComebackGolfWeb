/**
 * Lo compartido por WhatsApp (ADR-068 del backend): una instantánea con su
 * imagen, que se abre en `/c/<token>`.
 */

/**
 * La forma de su referencia: `secrets.token_urlsafe(24)`, 32 caracteres
 * base64url. La misma que en el Worker de la tarjeta (lo vigila un test).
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

/**
 * El estado de un compartido: `OK` enseña su imagen; `GONE` (su destino ya no
 * existe, o quien lo compartió borró su cuenta), la página genérica.
 * @readonly
 * @enum {string}
 */
export const EstadoDelCompartido = Object.freeze({
  OK: 'OK',
  GONE: 'GONE',
});

/**
 * Por qué no se ha podido ver.
 * @readonly
 * @enum {string}
 */
export const ProblemaDelCompartido = Object.freeze({
  // No existe, o la referencia no tiene la forma de una: la genérica
  NOT_FOUND: 'NOT_FOUND',
  // Sin red: no llegó a preguntar
  OFFLINE: 'OFFLINE',
  UNKNOWN: 'UNKNOWN',
});

/** Un error al ver un compartido, con su problema. */
export class CompartidoError extends Error {
  /**
   * @param {string} problem - Un valor de `ProblemaDelCompartido`
   * @param {{cause?: unknown}} [opciones]
   */
  constructor(problem, opciones) {
    super(problem, opciones);
    this.name = 'CompartidoError';
    this.problem = problem;
  }
}
