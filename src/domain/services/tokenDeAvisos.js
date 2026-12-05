/**
 * Lo que acepta la API de un token de avisos del móvil (API ADR-063; web
 * ADR-018), en un solo sitio: lo comprueban el puente con el plugin y el caso
 * de uso que lo guarda.
 */

export const PLATAFORMAS_DE_AVISOS = Object.freeze(['IOS', 'ANDROID']);
export const ENTORNOS_DE_APNS = Object.freeze(['production', 'sandbox']);
/** El largo máximo del token (APNs en hexadecimal o FCM). */
export const MAXIMO_DEL_TOKEN_DE_AVISOS = 1024;

/** @returns {boolean} */
export const esPlataformaDeAvisos = (plataforma) =>
  PLATAFORMAS_DE_AVISOS.includes(plataforma);

/** @returns {boolean} */
export const esTokenDeAvisos = (token) =>
  typeof token === 'string' &&
  token.length > 0 &&
  token.length <= MAXIMO_DEL_TOKEN_DE_AVISOS;

/**
 * El entorno de APNs, que solo es de iOS; otro valor, o en Android, null.
 * @returns {'production'|'sandbox'|null}
 */
export const entornoQueVale = (plataforma, entorno) =>
  plataforma === 'IOS' && ENTORNOS_DE_APNS.includes(entorno) ? entorno : null;
