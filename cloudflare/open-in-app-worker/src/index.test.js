/* global Request */
import { readFileSync } from 'node:fs';
import { describe, it, expect, vi } from 'vitest';
import worker, {
  ENLACE_DE_LA_APP_STORE as APP_STORE_DEL_WORKER,
  FORMA_DEL_TOKEN as FORMA_DEL_TOKEN_DEL_WORKER,
  FORMA_DEL_TOKEN_DE_COMPARTIDO as FORMA_DEL_COMPARTIDO_DEL_WORKER,
} from './index.js';
import { FORMA_DEL_TOKEN } from '../../../src/domain/value_objects/InviteLinkToken.js';
import { FORMA_DEL_TOKEN_DE_COMPARTIDO } from '../../../src/domain/value_objects/CompartidoToken.js';
import { ENLACE_DE_LA_APP_STORE } from '../../../src/utils/tiendaDeApple.js';

/**
 * El Worker de `app.comebackgolf.com`: el host al que apunta «Abrir en la app» en el
 * iPhone (iOS no abre la app desde un enlace del mismo dominio que la página).
 * Con la app, iOS ni llega a pedir nada: abre la app (Universal Link). Si llega una
 * petición, es que no la tiene.
 *
 *   #    | petición                                        | qué hace
 *   -----|-------------------------------------------------|------------------------------
 *   O1   | GET /.well-known/apple-app-site-association     | JSON con applinks /c/* e /i/*,
 *        |                                                 | los mismos que el de www
 *   O2   | iPhone, iPad o iPod, cualquier ruta             | 302 a la App Store
 *   O4   | lo que NO es iOS (Android, Android en modo      | 302 a esa página en www, si es
 *        | escritorio, ordenador, sin agente), /c/ o /i/   | /c/<ref> o /i/<token> con su forma
 *   O5   | lo que no es iOS, otra ruta o token sin forma   | 302 a la portada de www
 *   O5b  | agente de iPhone, pero Sec-CH-UA-Platform dice  | no es iOS (solo Chrome y Edge
 *        | otra plataforma (iOS no manda esas pistas)      | las mandan): a www
 *   O6   | TODAS las respuestas                            | CSP default-src 'none' y
 *        |                                                 | frame-ancestors 'none', noindex,
 *        |                                                 | nosniff; las 302 además no-store
 *        |                                                 | y sin Referer
 *   O7   | POST, PUT…                                      | 405 (GET y HEAD sí)
 *   O8   | /robots.txt                                     | nada que rastrear
 *   O9   | la consulta de la petición                      | no pasa a la redirección
 *   O10  | las formas de token y la App Store              | las mismas que en la web
 *   O11  | wrangler.toml                                   | sin observabilidad (no guarda
 *        |                                                 | registros de las peticiones)
 */
const REF = 'AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';
const TOKEN = 'AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const APP_STORE = 'https://apps.apple.com/app/comeback-golf/id6842559469';
const WWW = 'https://www.comebackgolf.com';

const ANDROID_ESCRITORIO =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const IPAD =
  'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

const pide = (ruta, ua = IPHONE, metodo = 'GET', extra = {}) =>
  worker.fetch(
    new Request(`https://app.comebackgolf.com${ruta}`, {
      method: metodo,
      headers: { 'User-Agent': ua, ...extra },
    }),
  );

const vaA = async (ruta, ua, extra = {}) => {
  const r = await pide(ruta, ua, 'GET', extra);
  expect(r.status).toBe(302);
  return r.headers.get('Location');
};

describe('el Worker de app.comebackgolf.com', () => {
  it('O1: su AASA abre en la app lo compartido y las invitaciones, como el de www', async () => {
    const r = await pide('/.well-known/apple-app-site-association');
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toBe('application/json');
    expect(r.headers.get('X-Content-Type-Options')).toBe('nosniff');
    const datos = await r.json();
    expect(datos).toEqual({
      applinks: {
        details: [
          {
            appIDs: ['K3ZB78KK3A.com.comebackgolf.app'],
            components: [
              expect.objectContaining({ '/': '/c/*' }),
              expect.objectContaining({ '/': '/i/*' }),
            ],
          },
        ],
      },
    });
    // Las mismas rutas que el de www: una app, un contrato
    const deWww = JSON.parse(
      readFileSync(
        `${process.cwd()}/public/.well-known/apple-app-site-association`,
        'utf8',
      ),
    );
    expect(datos.applinks).toEqual(deWww.applinks);
  });

  it('O1: también por HEAD (y sin cuerpo que importe)', async () => {
    const r = await pide(
      '/.well-known/apple-app-site-association',
      IPHONE,
      'HEAD',
    );
    expect(r.status).toBe(200);
  });

  it('O2: desde iOS (sin la app), cualquier ruta lleva a la App Store', async () => {
    for (const ua of [IPHONE, IPAD])
      for (const ruta of [`/c/${REF}`, `/i/${TOKEN}`, '/', '/dashboard'])
        expect(await vaA(ruta, ua)).toBe(APP_STORE);
  });

  it('O4: lo que no es iOS va a esa misma página en www', async () => {
    for (const [ua, extra] of [
      [
        ANDROID,
        { 'Sec-CH-UA-Platform': '"Android"', 'Sec-CH-UA-Mobile': '?1' },
      ],
      [
        ANDROID_ESCRITORIO,
        { 'Sec-CH-UA-Platform': '"Android"', 'Sec-CH-UA-Mobile': '?0' },
      ],
      [MAC, {}],
      [WINDOWS, { 'Sec-CH-UA-Platform': '"Windows"' }],
      ['', {}],
    ]) {
      expect(await vaA(`/c/${REF}`, ua, extra)).toBe(`${WWW}/c/${REF}`);
      expect(await vaA(`/i/${TOKEN}`, ua, extra)).toBe(`${WWW}/i/${TOKEN}`);
    }
  });

  it('O5: lo que no es iOS y no es una de esas páginas va a la portada de www', async () => {
    for (const ruta of [
      '/',
      '/dashboard',
      `/c/${TOKEN}`,
      `/i/${REF}`,
      `/c/${REF}/`,
      `/c/${REF}x`,
      `/i/${TOKEN}/x`,
      '//evil.example/c/x',
      `/C/${REF}`,
    ]) {
      expect(await vaA(ruta, ANDROID)).toBe(`${WWW}/`);
      expect(await vaA(ruta, MAC)).toBe(`${WWW}/`);
    }
  });

  it('O5b: un agente de iPhone con pistas de otra plataforma no es iOS', async () => {
    expect(
      await vaA(`/c/${REF}`, IPHONE, { 'Sec-CH-UA-Platform': '"Android"' }),
    ).toBe(`${WWW}/c/${REF}`);
    // Sin pistas, o diciendo iOS, sí
    expect(
      await vaA(`/c/${REF}`, IPHONE, { 'Sec-CH-UA-Platform': '"iOS"' }),
    ).toBe(APP_STORE);
  });

  it('O6: todas las respuestas: sin cargar nada, sin marcos, sin indexar', async () => {
    const respuestas = [
      await pide('/.well-known/apple-app-site-association'),
      await pide('/robots.txt'),
      await pide(`/c/${REF}`, IPHONE),
      await pide(`/c/${REF}`, ANDROID),
      await pide('/x', MAC),
      await pide(`/c/${REF}`, IPHONE, 'POST'),
    ];
    for (const r of respuestas) {
      expect(r.headers.get('Content-Security-Policy')).toBe(
        "default-src 'none'; frame-ancestors 'none'",
      );
      expect(r.headers.get('X-Robots-Tag')).toBe('noindex');
      expect(r.headers.get('X-Content-Type-Options')).toBe('nosniff');
    }
  });

  it('O6: las redirecciones no se guardan y no mandan Referer', async () => {
    for (const ua of [IPHONE, ANDROID]) {
      const r = await pide(`/c/${REF}`, ua);
      expect(r.headers.get('Cache-Control')).toBe('no-store');
      expect(r.headers.get('Referrer-Policy')).toBe('no-referrer');
    }
  });

  it('O7: solo GET y HEAD', async () => {
    for (const metodo of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      const r = await pide(`/c/${REF}`, IPHONE, metodo);
      expect(r.status).toBe(405);
      expect(r.headers.get('Allow')).toBe('GET, HEAD');
    }
    expect((await pide(`/c/${REF}`, IPHONE, 'HEAD')).status).toBe(302);
  });

  it('O8: robots.txt no deja rastrear nada', async () => {
    const r = await pide('/robots.txt');
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
    expect(await r.text()).toBe('User-agent: *\nDisallow: /\n');
  });

  it('O9: la consulta y el fragmento no pasan a la redirección', async () => {
    expect(await vaA(`/c/${REF}?x=https://evil.example`, ANDROID)).toBe(
      `${WWW}/c/${REF}`,
    );
    expect(await vaA(`/c/${REF}?x=1`, IPHONE)).toBe(APP_STORE);
  });

  it('O10: las formas de los tokens y la App Store son las de la web', () => {
    expect(FORMA_DEL_TOKEN_DEL_WORKER.source).toBe(FORMA_DEL_TOKEN.source);
    expect(FORMA_DEL_COMPARTIDO_DEL_WORKER.source).toBe(
      FORMA_DEL_TOKEN_DE_COMPARTIDO.source,
    );
    expect(APP_STORE_DEL_WORKER).toBe(ENLACE_DE_LA_APP_STORE);
  });

  it('O11: wrangler.toml sin observabilidad', () => {
    const toml = readFileSync(
      `${process.cwd()}/cloudflare/open-in-app-worker/wrangler.toml`,
      'utf8',
    );
    expect(toml).toMatch(/^\[observability\]\nenabled = false$/m);
  });

  it('no pide nada a nadie: no hay origen detrás', async () => {
    const espia = vi.fn();
    vi.stubGlobal('fetch', espia);
    try {
      await pide(`/c/${REF}`, ANDROID);
      await pide('/.well-known/apple-app-site-association');
      expect(espia).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
