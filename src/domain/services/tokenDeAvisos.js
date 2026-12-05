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

/** El número más alto del icono de la app, el que da la API. */
export const MAXIMO_DEL_NUMERO_DEL_ICONO = 99;

// Como el PushToken de la API: el alfabeto de APNs y FCM (sin espacios ni
// saltos de línea), y en iOS solo hexadecimal de 64 a 200
const ALFABETO_DEL_TOKEN = /^[A-Za-z0-9:_.-]+$/;
const TOKEN_DE_APNS = /^[0-9A-Fa-f]{64,200}$/;

/**
 * Si la API aceptará este token para esa plataforma.
 * @param {unknown} token
 * @param {unknown} plataforma
 * @returns {boolean}
 */
export const esTokenDeAvisos = (token, plataforma) => {
  if (!esPlataformaDeAvisos(plataforma)) return false;
  if (
    typeof token !== 'string' ||
    token.length === 0 ||
    token.length > MAXIMO_DEL_TOKEN_DE_AVISOS ||
    !ALFABETO_DEL_TOKEN.test(token)
  )
    return false;
  return plataforma !== 'IOS' || TOKEN_DE_APNS.test(token);
};

/**
 * El entorno de APNs, que solo es de iOS; otro valor, o en Android, null.
 * @returns {'production'|'sandbox'|null}
 */
export const entornoQueVale = (plataforma, entorno) =>
  plataforma === 'IOS' && ENTORNOS_DE_APNS.includes(entorno) ? entorno : null;
