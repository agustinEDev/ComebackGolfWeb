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
 *   O2   | iPhone, /c/<ref> o /i/<token>                   | 302 a la App Store
 *   O3   | iPhone u ordenador, cualquier otra ruta         | 302 a la App Store
 *   O4   | Android, /c/<ref> o /i/<token> con su forma     | 302 a esa página en www (sin
 *        |                                                 | Google Play aún)
 *   O5   | Android, otra ruta o token sin forma            | 302 a la portada de www
 *   O6   | las redirecciones                               | no-store, noindex, sin Referer
 *   O7   | POST, PUT…                                      | 405 (GET y HEAD sí)
 *   O8   | /robots.txt                                     | nada que rastrear
 *   O9   | la consulta de la petición                      | no pasa a la redirección
 *   O10  | las formas de token y la App Store              | las mismas que en la web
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

const pide = (ruta, ua = IPHONE, metodo = 'GET') =>
  worker.fetch(
    new Request(`https://app.comebackgolf.com${ruta}`, {
      method: metodo,
      headers: { 'User-Agent': ua },
    }),
  );

const vaA = async (ruta, ua) => {
  const r = await pide(ruta, ua);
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

  it('O2: en el iPhone, sin la app, lo compartido y la invitación llevan a la App Store', async () => {
    expect(await vaA(`/c/${REF}`, IPHONE)).toBe(APP_STORE);
    expect(await vaA(`/i/${TOKEN}`, IPHONE)).toBe(APP_STORE);
  });

  it('O3: cualquier otra ruta, y desde el ordenador, también a la App Store', async () => {
    for (const ruta of ['/', '/dashboard', `/c/${TOKEN}`, '/x/y', `/c/${REF}/`])
      expect(await vaA(ruta, IPHONE)).toBe(APP_STORE);
    expect(await vaA(`/c/${REF}`, MAC)).toBe(APP_STORE);
    expect(await vaA(`/c/${REF}`, '')).toBe(APP_STORE);
  });

  it('O4: en Android, a esa misma página en www (aún sin Google Play)', async () => {
    expect(await vaA(`/c/${REF}`, ANDROID)).toBe(`${WWW}/c/${REF}`);
    expect(await vaA(`/i/${TOKEN}`, ANDROID)).toBe(`${WWW}/i/${TOKEN}`);
  });

  it('O5: en Android, lo que no es una de esas páginas va a la portada de www', async () => {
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
    ])
      expect(await vaA(ruta, ANDROID)).toBe(`${WWW}/`);
  });

  it('O6: las redirecciones no se guardan, no se indexan y no mandan Referer', async () => {
    for (const ua of [IPHONE, ANDROID]) {
      const r = await pide(`/c/${REF}`, ua);
      expect(r.headers.get('Cache-Control')).toBe('no-store');
      expect(r.headers.get('X-Robots-Tag')).toBe('noindex');
      expect(r.headers.get('Referrer-Policy')).toBe('no-referrer');
      expect(r.headers.get('X-Content-Type-Options')).toBe('nosniff');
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
