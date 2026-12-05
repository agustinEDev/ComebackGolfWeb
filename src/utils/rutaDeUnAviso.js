import { esRutaDesconocida } from './rutasDeLaAplicacion';

/**
 * A dónde lleva tocar un aviso del móvil (web ADR-018; API ADR-063).
 *
 * La ruta llega del aviso (`route` en iOS, `data.route` en Android) y la app
 * se la pasa a la web en el evento `avisoTocado`. Solo se sigue si es una ruta
 * de ESTA web: empieza por una sola `/`, sin esquema, sin `\`, sin caracteres
 * de control, y el router la reconoce. Fuera quedan las páginas de entrar y
 * las de un solo uso (sus enlaces gastan un token): un aviso no lleva ahí.
 */

/** Lo más largo que se acepta: las rutas de la API son mucho más cortas. */
const MAXIMO = 512;

// Las de entrar, volver de un proveedor o gastar un enlace del correo
// Sin distinguir mayúsculas, como el router
const NO_SE_LLEGA_POR_UN_AVISO =
  /^\/(auth|reset-password|verify-email|confirm-email-change|delete-account|accept-terms)(\/|$)/i;

// Un origen que no puede ser ninguno de verdad: con él se ve si la ruta, leída
// como dirección, se sale de la web
const ORIGEN = 'https://aviso.invalid';

/**
 * @param {unknown} ruta
 * @returns {string|null} la ruta normalizada, o null si no se sigue
 */
export const rutaInternaDelAviso = (ruta) => {
  if (typeof ruta !== 'string' || ruta.length === 0 || ruta.length > MAXIMO)
    return null;
  if (!ruta.startsWith('/') || ruta.startsWith('//')) return null;
  // Barras invertidas y caracteres de control: el navegador los arregla a su
  // manera (`/\host` es otro origen)
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(ruta)) return null;
  let url;
  try {
    url = new globalThis.URL(ruta, ORIGEN);
  } catch {
    return null;
  }
  if (url.origin !== ORIGEN) return null;
  // Lo que el router verá: con los %xx decodificados. Uno mal formado no se sigue
  let camino;
  try {
    camino = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  if (NO_SE_LLEGA_POR_UN_AVISO.test(camino)) return null;
  if (esRutaDesconocida(url.pathname)) return null;
  // La ruta ya normalizada (sin `..` ni `.`), no la que llegó
  return `${url.pathname}${url.search}${url.hash}`;
};
