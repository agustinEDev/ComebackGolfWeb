/**
 * Redaccion de parametros sensibles en URLs (FE #385).
 *
 * Vive suelto y sin dependencias a proposito: lo usa el arranque de Sentry en
 * `main.jsx`, que es codigo del primer chunk y no puede arrastrar consigo el
 * SDK ni los ayudantes.
 */

/**
 * Parametros de query que no pueden salir hacia Sentry.
 *
 * `lat`/`lon` son la posicion de quien busca campos cerca: se redondean en
 * origen (ver `utils/geo.js`), pero "este barrio" repetido en varias sesiones
 * grabadas sigue siendo un dato que Sentry no necesita.
 */
const SENSITIVE_QUERY_PARAMS = [
  'token',
  'access_token',
  'refresh_token',
  'lat',
  'lon',
  // La vuelta de Google: el codigo de autorizacion y el nonce anti-CSRF
  'code',
  'state',
  // La vuelta de Apple: el ticket sellado por la API con su codigo (ADR-016)
  'ticket',
  // Lo que se teclea al buscar (FS-02): nombres de personas y correos. Los que
  // manda la aplicacion —jugadores (`query`), usuarios en Admin (`search`),
  // torneos por nombre y por creador, campos por nombre— y los habituales
  'query',
  'search',
  'search_name',
  'search_creator',
  'name',
  'q',
  'email',
];

/**
 * Rutas que llevan el secreto en el propio camino, no en la query: el enlace
 * del correo de restablecimiento es `/reset-password/<token>` (App.jsx), y la
 * pagina lo valida con `/api/v1/auth/validate-reset-token/<token>`.
 */
export const ADDRESS_BAR_PATH_PREFIXES = [
  '/reset-password/',
  '/auth/validate-reset-token/',
];

/**
 * El enlace de invitación por WhatsApp (ADR-066): `/i/<token>` en la barra y,
 * en la API, las rutas de los enlaces (`invite-links`) con el token detrás. Su
 * página necesita el token en la barra (con él se entra), así que no se quita
 * de ahí: solo se tapa hacia Sentry, y Replay espera a que se salga de la
 * página (`stripSecretsFromAddressBar`).
 */
// `/I/`, `/%69/` y `/%49/` son la misma página para el router (las mayúsculas ya
// las cubre la `i` de las expresiones)
export const KEPT_IN_ADDRESS_BAR_PATH_PREFIXES = ['/i/', '/%69/', '/%49/'];

export const SENSITIVE_PATH_PREFIXES = [
  ...ADDRESS_BAR_PATH_PREFIXES,
  ...KEPT_IN_ADDRESS_BAR_PATH_PREFIXES,
  '/invite-links/',
  // Lo compartido por WhatsApp (ADR-069), en la API: su ficha y su imagen
  '/shares/',
];

// Y su página, `/c/<ref>` (también `/%63/` y `/%43/`), solo con la forma de su
// referencia: 32 elementos, cada uno un carácter base64url o un escape `%XX` (la
// referencia codificada también se tapa). Un `/c/` de otro sitio no se tapa
const PAGINA_DE_UN_COMPARTIDO =
  /(\/(?:c|%63|%43)\/)(?:[A-Za-z0-9_-]|%[0-9A-Fa-f]{2}){32}(?=[/?#]|$)/gi;

// Compiladas una vez: esto se pasa por todo el texto de cada evento.
// El parametro puede ir tras `?`, `&` o `#`, o abrir el texto: `url.query`
// llega sin el `?` delante
const QUERY_PATTERNS = SENSITIVE_QUERY_PARAMS.map(
  (param) => new RegExp(`(^|[?&#])(${param}=)[^&#]*`, 'gi'),
);
const PATH_PATTERNS = SENSITIVE_PATH_PREFIXES.map(
  (prefix) => new RegExp(`(${prefix})[^/?#]+`, 'gi'),
);

/**
 * Redacta parametros sensibles de una URL, dejandola legible para depurar.
 *
 * Trabaja sobre el texto y no sobre `URL`, porque aqui llegan tanto URLs
 * absolutas como rutas relativas, y `new URL('/api/...')` lanza.
 *
 * @param {string} url
 * @returns {string} La URL con los valores sensibles como [REDACTED]
 *
 * @example
 * scrubUrl('/api/v1/golf-courses?lat=40.417&lon=-3.704')
 * // '/api/v1/golf-courses?lat=[REDACTED]&lon=[REDACTED]'
 */
export const scrubUrl = (url) => {
  if (typeof url !== 'string' || url === '') return url;

  const sinQuery = QUERY_PATTERNS.reduce(
    (scrubbed, pattern) => scrubbed.replace(pattern, '$1$2[REDACTED]'),
    url,
  );

  return PATH_PATTERNS.reduce(
    (scrubbed, pattern) => scrubbed.replace(pattern, '$1[REDACTED]'),
    sinQuery,
  ).replace(PAGINA_DE_UN_COMPARTIDO, '$1[REDACTED]');
};
