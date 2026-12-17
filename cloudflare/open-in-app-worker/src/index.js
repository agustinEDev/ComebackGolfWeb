/* global Response, URL */
/**
 * `app.comebackgolf.com`: el host al que apunta «Abrir en la app» en el iPhone.
 *
 * iOS no abre la app desde un enlace del MISMO dominio que la página en que se
 * está: un enlace de www a www se queda en Safari. Este host es otro dominio y
 * declara su propio AASA con las mismas rutas que www (`/c/*`, `/i/*`), así que,
 * con la app instalada, iOS abre la app sin pedir nada aquí. Si llega una
 * petición, es que no la tiene (o tiene los Universal Links apagados): en el
 * iPhone y en el ordenador, la App Store; en Android (la app aún no está en
 * Google Play), esa misma página en www, o su portada.
 *
 * Sin origen detrás: no pide nada a nadie, no lee cookies y no escribe logs. Las
 * redirecciones van a direcciones fijas, con el token solo si tiene su forma.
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

const COMUNES = { 'X-Content-Type-Options': 'nosniff' };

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
      'X-Robots-Tag': 'noindex',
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
    const android = /android/i.test(request.headers.get('User-Agent') ?? '');
    if (!android) return redirige(ENLACE_DE_LA_APP_STORE);
    return redirige(paginaDeWww(pathname) ?? `${WEB}/`);
  },
};
