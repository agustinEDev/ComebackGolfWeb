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
 * Por qué no se ha podido ver, crear o descargar su imagen.
 * @readonly
 * @enum {string}
 */
export const ProblemaDelCompartido = Object.freeze({
  // No existe (o no se ve), o la referencia no tiene la forma de una: la genérica
  NOT_FOUND: 'NOT_FOUND',
  // Al crear: aún no ha empezado, no ha terminado o no hay golpes (409)
  NOT_AVAILABLE: 'NOT_AVAILABLE',
  // Al crear: ya compartió lo que cabe hoy (429 SHARE_LIMIT_REACHED)
  LIMIT_REACHED: 'LIMIT_REACHED',
  // Al crear: demasiado deprisa (el 429 por minuto): se espera y se vuelve a probar
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  // Al crear: no se puede compartir así (422: el tipo, o no cabe)
  NOT_SUPPORTED: 'NOT_SUPPORTED',
  // Sin red: no llegó a preguntar
  OFFLINE: 'OFFLINE',
  UNKNOWN: 'UNKNOWN',
});

/**
 * El tema de la imagen que se comparte (el de la API).
 * @readonly
 * @enum {string}
 */
export const TemaDeLaImagen = Object.freeze({
  LIGHT: 'light',
  DARK: 'dark',
});

/**
 * La ruta de la imagen de un compartido en la API, en un tema:
 * «/api/v1/shares/<ref>/image/v<n>/<tema>.png».
 */
export const RUTA_DE_LA_IMAGEN =
  /^(\/api\/v1\/shares\/[A-Za-z0-9_-]{32}\/image\/v\d+\/)(light|dark)\.png$/;

/**
 * Si un texto es la ruta de la imagen de un compartido.
 * @param {unknown} ruta
 * @returns {boolean}
 */
export const esRutaDeLaImagen = (ruta) =>
  typeof ruta === 'string' && RUTA_DE_LA_IMAGEN.test(ruta);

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
