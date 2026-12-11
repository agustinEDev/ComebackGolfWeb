/* global Response, URL, AbortSignal */
/**
 * La tarjeta de WhatsApp de los enlaces de invitación (W11, ADR-066 del backend).
 *
 * Va en la ruta `www…/i/*`. Los robots que pintan la vista previa de un enlace
 * (WhatsApp, Telegram, iMessage…) no ejecutan la web: a ellos se les da la
 * tarjeta HTML que sirve la API (`GET /api/v1/invite-links/{token}/card`), con
 * sus etiquetas Open Graph. A las personas se les pasa la petición tal cual al
 * origen (la web estática), sin tocarla.
 *
 * Si la API falla (no contesta a tiempo, no da un 200 en HTML, contesta algo
 * demasiado grande) o no está configurada, también se pasa al origen: un robot
 * ve entonces la tarjeta genérica de la web, nunca un error. El token no se
 * escribe en ningún log.
 */

// Lo que tarda como mucho la API: un robot espera poco, y la web es la salida
const TOPE_MS = 3000;
// La tarjeta ocupa ~1 KB: lo que pase de aquí no es una tarjeta
const TOPE_DE_BYTES = 64 * 1024;

// Los robots de vista previa. Los navegadores dentro de una app (Facebook,
// Instagram: «FBAN») son personas y no entran
const ROBOTS =
  /whatsapp|facebookexternalhit|facebot|telegrambot|twitterbot|slackbot|discordbot|linkedinbot|applebot|skypeuripreview|pinterestbot|redditbot|embedly|viber/i;

// `/i/` y un token: dos partes de 22 en base64url (con o sin barra final)
const PAGINA_DEL_ENLACE = /^\/i\/([A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{22})\/?$/;

// Sin script ni nada de fuera salvo la imagen: si la API no manda la suya
const CSP_POR_DEFECTO =
  "default-src 'none'; img-src https:; style-src 'unsafe-inline'";

/**
 * @param {string|null|undefined} userAgent
 * @returns {boolean}
 */
export const esUnRobotDeVistaPrevia = (userAgent) =>
  typeof userAgent === 'string' && ROBOTS.test(userAgent);

/**
 * El origen de la API, de la variable `API_ORIGIN`: https, sin ruta, sin
 * credenciales (en local, también `http://localhost`). Si no, null.
 * @param {{API_ORIGIN?: string}} env
 * @returns {string|null}
 */
export const origenDeLaApi = (env) => {
  let url;
  try {
    url = new URL(env?.API_ORIGIN ?? '');
  } catch {
    return null;
  }
  const local =
    url.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(url.hostname);
  const valida =
    (url.protocol === 'https:' || local) &&
    url.pathname === '/' &&
    !url.search &&
    !url.hash &&
    !url.username &&
    !url.password;
  return valida ? url.origin : null;
};

/** La tarjeta de la API, o null si no vale. */
const pideLaTarjeta = async (origen, token) => {
  let respuesta;
  try {
    respuesta = await fetch(`${origen}/api/v1/invite-links/${token}/card`, {
      headers: { Accept: 'text/html' },
      redirect: 'manual',
      signal: AbortSignal.timeout(TOPE_MS),
    });
    if (respuesta.status !== 200) return null;
    const tipo = respuesta.headers.get('Content-Type') ?? '';
    if (!tipo.toLowerCase().startsWith('text/html')) return null;
    const cuerpo = await respuesta.text();
    if (cuerpo.length > TOPE_DE_BYTES) return null;
    return new Response(cuerpo, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy':
          respuesta.headers.get('Content-Security-Policy') ?? CSP_POR_DEFECTO,
      },
    });
  } catch {
    return null;
  }
};

export default {
  /**
   * @param {Request} request
   * @param {{API_ORIGIN?: string}} env
   */
  async fetch(request, env) {
    const alOrigen = () => fetch(request);
    if (request.method !== 'GET') return alOrigen();
    if (!esUnRobotDeVistaPrevia(request.headers.get('User-Agent')))
      return alOrigen();
    const token = new URL(request.url).pathname.match(PAGINA_DEL_ENLACE)?.[1];
    const origen = origenDeLaApi(env);
    if (!token || !origen) return alOrigen();
    return (await pideLaTarjeta(origen, token)) ?? alOrigen();
  },
};
