/* global Response, URL, AbortSignal, TextDecoder */
/**
 * La tarjeta de WhatsApp de los enlaces de invitación (W11, ADR-066 del backend)
 * y de lo compartido por WhatsApp (ADR-068).
 *
 * Va en las rutas `www…/i/*` y `www…/c/*`. Los robots que pintan la vista previa
 * de un enlace (WhatsApp, Telegram, iMessage…) no ejecutan la web: a ellos se les
 * da la tarjeta HTML que sirve la API (`GET /api/v1/invite-links/{token}/card` o
 * `GET /api/v1/shares/{ref}/card`), con sus etiquetas Open Graph. A las personas se les pasa la petición tal cual al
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

// Los robots de vista previa. Los navegadores dentro de una app (Viber,
// Instagram, Telegram, LinkedIn, Facebook) son personas y no entran; Applebot es
// el buscador de Apple (iMessage pide la vista previa como facebookexternalhit)
const ROBOTS =
  /whatsapp|facebookexternalhit|facebot|telegrambot|twitterbot|slackbot|discordbot|linkedinbot|skypeuripreview|pinterestbot|redditbot|embedly/i;

// El token: dos partes de 22 en base64url. La misma forma que en la web
// (`src/domain/value_objects/InviteLinkToken.js`; lo vigila un test)
export const FORMA_DEL_TOKEN = /^[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{22}$/;
const TOKEN = FORMA_DEL_TOKEN.source.slice(1, -1);
// `/i/` y un token (con o sin barra final)
const PAGINA_DEL_ENLACE = new RegExp(`^/i/(${TOKEN})/?$`);

// La referencia de lo compartido: `token_urlsafe(24)`, 32 caracteres base64url. La
// misma forma que en la web (`src/domain/value_objects/Compartido.js`; lo vigila un test)
export const FORMA_DEL_TOKEN_DE_COMPARTIDO = /^[A-Za-z0-9_-]{32}$/;
const REFERENCIA = FORMA_DEL_TOKEN_DE_COMPARTIDO.source.slice(1, -1);
// `/c/` y una referencia (con o sin barra final). Con la forma de `/i/`, no
const PAGINA_DEL_COMPARTIDO = new RegExp(`^/c/(${REFERENCIA})/?$`);

// Las páginas con tarjeta: noindex en la web
const CON_TARJETA = ['/i/', '/c/'];

/**
 * La ruta de la tarjeta en la API para esta página, o null si no tiene: la de un
 * enlace de invitación o la de un compartido.
 * @param {string} pathname
 * @returns {string|null}
 */
const rutaDeLaTarjeta = (pathname) => {
  const enlace = pathname.match(PAGINA_DEL_ENLACE)?.[1];
  if (enlace) return `/api/v1/invite-links/${enlace}/card`;
  const compartido = pathname.match(PAGINA_DEL_COMPARTIDO)?.[1];
  return compartido ? `/api/v1/shares/${compartido}/card` : null;
};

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

/**
 * El cuerpo como texto, o null si pasa de `TOPE_DE_BYTES`: deja de leer en cuanto
 * se pasa (y cancela el resto), sin fiarse de lo que diga la cabecera.
 */
const leeConTope = async (respuesta) => {
  const largo = Number(respuesta.headers.get('Content-Length'));
  if (largo > TOPE_DE_BYTES) return null;
  if (!respuesta.body) return '';
  const lector = respuesta.body.getReader();
  const decodificador = new TextDecoder();
  let bytes = 0;
  let texto = '';
  for (;;) {
    const { done, value } = await lector.read();
    if (done) return texto + decodificador.decode();
    bytes += value.byteLength;
    if (bytes > TOPE_DE_BYTES) {
      await lector.cancel();
      return null;
    }
    texto += decodificador.decode(value, { stream: true });
  }
};

// Una IPv4 o una IPv6, sin más: lo que no tenga esa forma no se reenvía
const FORMA_DE_IP = /^(?:\d{1,3}(?:\.\d{1,3}){3}|[0-9A-Fa-f:]{2,39})$/;

/**
 * La IP de quien pide la tarjeta (el robot), como la pone Cloudflare en
 * `CF-Connecting-IP` (no la puede escribir el cliente). Va en `X-Real-IP`: en una
 * petición del Worker a la MISMA zona, Cloudflare pone ese valor en el
 * `CF-Connecting-IP` que recibe la API, que con el secreto de origen la cree
 * (ADR-041) y cuenta su límite por la red del robot. Sin ella, todas las tarjetas
 * contarían como una sola red. A otra zona, Cloudflare pone su IP fija de Workers.
 * @param {Request} request
 * @returns {Record<string, string>}
 */
const ipDeQuienPide = (request) => {
  const ip = (request.headers.get('CF-Connecting-IP') ?? '').trim();
  return FORMA_DE_IP.test(ip) ? { 'X-Real-IP': ip } : {};
};

/** La tarjeta de la API, o null si no vale. */
const pideLaTarjeta = async (origen, ruta, request) => {
  let respuesta;
  try {
    respuesta = await fetch(`${origen}${ruta}`, {
      headers: { Accept: 'text/html', ...ipDeQuienPide(request) },
      redirect: 'manual',
      signal: AbortSignal.timeout(TOPE_MS),
    });
    if (respuesta.status !== 200) return null;
    const tipo = respuesta.headers.get('Content-Type') ?? '';
    if (!tipo.toLowerCase().startsWith('text/html')) return null;
    const cuerpo = await leeConTope(respuesta);
    if (cuerpo === null) return null;
    const cabeceras = {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    };
    // La de la API, tal cual (la suya no deja cargar nada)
    const csp = respuesta.headers.get('Content-Security-Policy');
    if (csp) cabeceras['Content-Security-Policy'] = csp;
    return new Response(cuerpo, { status: 200, headers: cabeceras });
  } catch {
    return null;
  }
};

/**
 * La respuesta del origen (la web). En `/i/*` y `/c/*`, con `X-Robots-Tag: noindex`: la
 * página del enlace (o de lo compartido) no se indexa (robots.txt la deja rastrear para que los robots de vista
 * previa pidan la tarjeta). Copiada sin leerla: el cuerpo sigue en streaming y el
 * resto de cabeceras, igual.
 * @param {Request} request
 */
const alOrigen = async (request) => {
  const respuesta = await fetch(request);
  const { pathname } = new URL(request.url);
  if (!CON_TARJETA.some((p) => pathname.startsWith(p))) return respuesta;
  const conNoindex = new Response(respuesta.body, respuesta);
  conNoindex.headers.set('X-Robots-Tag', 'noindex');
  return conNoindex;
};

export default {
  /**
   * @param {Request} request
   * @param {{API_ORIGIN?: string}} env
   * @param {{passThroughOnException?: () => void}} [ctx]
   */
  async fetch(request, env, ctx) {
    // Si algo de aquí lanza, Cloudflare pasa la petición al origen: nunca un error
    ctx?.passThroughOnException?.();
    const web = () => alOrigen(request);
    if (request.method !== 'GET') return web();
    if (!esUnRobotDeVistaPrevia(request.headers.get('User-Agent')))
      return web();
    // La ruta de la tarjeta, con el token o la referencia: nunca a un log
    const ruta = rutaDeLaTarjeta(new URL(request.url).pathname);
    const origen = origenDeLaApi(env);
    if (!ruta || !origen) return web();
    return (await pideLaTarjeta(origen, ruta, request)) ?? web();
  },
};
