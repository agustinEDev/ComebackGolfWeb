/* global Response, URL */
/**
 * `app.comebackgolf.com`: el host al que apunta «Abrir en la app» en el iPhone
 * (ADR-020 de la web).
 *
 * iOS no abre la app desde un enlace del MISMO dominio que la página en que se
 * está: un enlace de www a www se queda en Safari. Este host es otro dominio y
 * declara su propio AASA con las mismas rutas que www (`/c/*`, `/i/*`), así que,
 * con la app instalada, iOS abre la app sin pedir nada aquí. Si llega una
 * petición, es que no la tiene (o tiene los Universal Links apagados): desde iOS,
 * la App Store; desde cualquier otra cosa (Android, también en modo escritorio, u
 * ordenador), esa misma página en www, o su portada.
 *
 * Sin origen detrás: no pide nada a nadie, no lee cookies y no escribe logs (ni
 * observabilidad en wrangler.toml). Las redirecciones van a direcciones fijas,
 * con el token solo si tiene su forma.
 */

// La ficha de la app (la misma que la insignia de la web: lo vigila un test)
export const ENLACE_DE_LA_APP_STORE =
  'https://apps.apple.com/app/comeback-golf/id6842559469';
const WEB = 'https://www.comebackgolf.com';
const APP_ID = 'K3ZB78KK3A.com.comebackgolf.app';

// Las formas de los tokens de la web (lo vigila un test)
export const FORMA_DEL_TOKEN = /^[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{22}$/;
export const FORMA_DEL_TOKEN_DE_COMPARTIDO = /^[A-Za-z0-9_-]{32}$/;
const FORMAS = { i: FORMA_DEL_TOKEN, c: FORMA_DEL_TOKEN_DE_COMPARTIDO };

// Las mismas rutas que el AASA de www (lo vigila un test)
const AASA = JSON.stringify({
  applinks: {
    details: [
      {
        appIDs: [APP_ID],
        components: [
          {
            '/': '/c/*',
            comment: 'Shared standings, scorecards and stats (API ADR-068)',
          },
          { '/': '/i/*', comment: 'Invite links (API ADR-066)' },
        ],
      },
    ],
  },
});

// En todas las respuestas: nada que cargar ni enmarcar, nada que indexar
const COMUNES = {
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex',
};

/**
 * Si la petición viene de iOS: su agente dice iPhone, iPad o iPod y no hay
 * pistas de cliente de otra plataforma (iOS no las manda; Chrome y Edge sí, y no
 * se pueden falsear desde una página). El iPad que se declara Mac no se
 * distingue aquí: va a la página de www, que ofrece la App Store.
 * @param {Request} request
 */
const esIOS = (request) => {
  const plataforma = request.headers.get('Sec-CH-UA-Platform');
  if (plataforma && plataforma.replaceAll('"', '').toLowerCase() !== 'ios')
    return false;
  return /iphone|ipad|ipod/i.test(request.headers.get('User-Agent') ?? '');
};

/**
 * La página de www de esta ruta, solo si es `/c/<ref>` o `/i/<token>` con su
 * forma exacta; si no, null.
 * @param {string} pathname
 * @returns {string|null}
 */
const paginaDeWww = (pathname) => {
  const [, tipo, token] = /^\/([ci])\/([^/]+)$/.exec(pathname) ?? [];
  return tipo && FORMAS[tipo].test(token) ? `${WEB}/${tipo}/${token}` : null;
};

const redirige = (destino) =>
  new Response(null, {
    status: 302,
    headers: {
      ...COMUNES,
      Location: destino,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    },
  });

export default {
  /** @param {Request} request */
  async fetch(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return new Response(null, {
        status: 405,
        headers: { ...COMUNES, Allow: 'GET, HEAD' },
      });
    const { pathname } = new URL(request.url);
    if (pathname === '/.well-known/apple-app-site-association')
      return new Response(AASA, {
        headers: {
          ...COMUNES,
          'Content-Type': 'application/json',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    if (pathname === '/robots.txt')
      return new Response('User-agent: *\nDisallow: /\n', {
        headers: {
          ...COMUNES,
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    if (esIOS(request)) return redirige(ENLACE_DE_LA_APP_STORE);
    return redirige(paginaDeWww(pathname) ?? `${WEB}/`);
  },
};
