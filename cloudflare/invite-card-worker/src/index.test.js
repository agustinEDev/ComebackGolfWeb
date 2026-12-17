/* global Request, Response, DOMException, ReadableStream, Headers */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import worker, {
  FORMA_DEL_TOKEN as FORMA_DEL_TOKEN_DEL_WORKER,
  FORMA_DEL_TOKEN_DE_COMPARTIDO as FORMA_DEL_COMPARTIDO_DEL_WORKER,
  esUnRobotDeVistaPrevia,
  origenDeLaApi,
} from './index.js';
import { FORMA_DEL_TOKEN } from '../../../src/domain/value_objects/InviteLinkToken.js';
import { FORMA_DEL_TOKEN_DE_COMPARTIDO } from '../../../src/domain/value_objects/Compartido.js';

/**
 * El Worker de la tarjeta de WhatsApp (W11, ADR-066 del backend), en `www…/i/*`.
 *
 *   #   | petición                                       | qué hace
 *   ----|------------------------------------------------|-----------------------------------
 *   W1  | robot de vista previa, GET /i/<token>          | la tarjeta de la API, sin caché,
 *       |                                                | noindex y sin Referer
 *   W2  | una persona, GET /i/<token>                    | la petición tal cual al origen; la
 *       |                                                | API ni se toca
 *   W3  | robot, otra ruta o token sin forma             | al origen
 *   W4  | la API falla: 500, no HTML, lanza, se cuelga,  | al origen, nunca un error
 *       | demasiado grande                               |
 *   W5  | sin API_ORIGIN, o no https (salvo localhost),  | al origen, sin preguntar
 *       | o con ruta                                     |
 *   W6  | robot, pero no es GET                          | al origen
 *   W7  | los robots de la lista; los navegadores no     |
 *   W8  | /i/<token>/ (barra final) y con ?búsqueda      | la tarjeta
 *   W9  | navegadores dentro de apps (Viber, Instagram,  | personas: a la web
 *       | Telegram, LinkedIn, Slack, Discord, Facebook)  |
 *       | y Applebot (buscador, no vista previa)         |
 *   W10 | la API dice que manda más de 64 KB             | al origen sin leerla
 *   W11 | la API manda más de 64 KB sin decirlo          | deja de leer al pasarse y al origen
 *   W12 | la CSP                                         | la de la API, tal cual
 *   W13 | la IP de quien pide (CF-Connecting-IP de        | va como X-Real-IP: en la misma zona
 *       | Cloudflare, IPv4 o IPv6)                        | Cloudflare la pone en el
 *       |                                                | CF-Connecting-IP que ve la API
 *   W14 | sin esa cabecera, o con algo que no es una IP  | no se manda X-Real-IP
 *   W15 | la web en /i/* (personas, y cuando la API      | con `X-Robots-Tag: noindex`, y lo demás
 *       | falla)                                         | igual: estado, cuerpo, cabeceras
 *   W16 | fuera de /i/ (no debería llegar)               | tal cual, sin noindex
 *   W17 | si el Worker lanza                             | Cloudflare pasa la petición al origen
 *       |                                                | (`passThroughOnException`)
 *   W18 | el token que reconoce                          | la misma forma que el dominio de la web
 *   W19 | robot, GET /c/<ref> (32 caracteres, ADR-068)   | la tarjeta de lo compartido de la API
 *       |                                                | (/api/v1/shares/<ref>/card), igual que W1
 *   W20 | una persona en /c/<ref>                        | la web, con noindex, sin tocar la API
 *   W21 | /c/ con la forma de /i/, de 31 o 33, /c/<ref>/x | a la web, sin preguntar
 *   W22 | /c/: la API falla o tarda                      | a la web (con noindex), nunca un error
 *   W23 | /c/: la IP del robot                           | va como X-Real-IP
 *   W24 | la referencia que reconoce                     | la misma forma que el dominio de la web
 */
const TOKEN = 'AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_';
const REF = 'AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';
const ENV = { API_ORIGIN: 'https://api.ejemplo.test' };
const WHATSAPP = 'WhatsApp/2.23.20.0 A';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const TARJETA =
  '<!doctype html><html><head><title>Ana te invita</title></head></html>';

const peticion = (ruta, ua, metodo = 'GET', extra = {}) =>
  new Request(`https://www.ejemplo.test${ruta}`, {
    method: metodo,
    headers: { 'User-Agent': ua, ...extra },
  });

const html = (cuerpo = TARJETA, extra = {}) =>
  new Response(cuerpo, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', ...extra },
  });

let llamadas;
let respuestaDeLaApi;
// Lo que devuelve el origen (la web): uno nuevo cada vez, con su marca
const delOrigen = () =>
  new Response('la web', {
    status: 200,
    headers: {
      'Content-Type': 'text/html',
      'X-Origen': 'web',
      'Cache-Control': 'max-age=60',
    },
  });
const esLaWeb = (r) => expect(r.headers.get('X-Origen')).toBe('web');

beforeEach(() => {
  llamadas = [];
  respuestaDeLaApi = () => Promise.resolve(html());
  vi.stubGlobal('fetch', (entrada, opciones) => {
    llamadas.push({ entrada, opciones });
    if (entrada instanceof Request) return Promise.resolve(delOrigen());
    return respuestaDeLaApi();
  });
});
afterEach(() => vi.unstubAllGlobals());

const llamadasALaApi = () =>
  llamadas.filter(({ entrada }) => typeof entrada === 'string');

describe('el Worker de la tarjeta', () => {
  it('W1: a un robot, la tarjeta de la API', async () => {
    const r = await worker.fetch(peticion(`/i/${TOKEN}`, WHATSAPP), ENV);
    expect(llamadasALaApi()).toHaveLength(1);
    const [{ entrada, opciones }] = llamadasALaApi();
    expect(entrada).toBe(
      `https://api.ejemplo.test/api/v1/invite-links/${TOKEN}/card`,
    );
    expect(opciones.redirect).toBe('manual');
    expect(opciones.signal).toBeDefined();
    expect(r.status).toBe(200);
    expect(await r.text()).toBe(TARJETA);
    expect(r.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect(r.headers.get('X-Robots-Tag')).toBe('noindex');
    expect(r.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(r.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });

  it('W1: conserva la CSP de la API si la trae', async () => {
    respuestaDeLaApi = () =>
      Promise.resolve(
        html(TARJETA, {
          'Content-Security-Policy': "default-src 'none'; img-src https:",
        }),
      );
    const r = await worker.fetch(peticion(`/i/${TOKEN}`, WHATSAPP), ENV);
    expect(r.headers.get('Content-Security-Policy')).toBe(
      "default-src 'none'; img-src https:",
    );
  });

  it.each([['203.0.113.7'], ['2001:db8::1']])(
    'W13: la IP del robot (%s) va como X-Real-IP',
    async (ip) => {
      await worker.fetch(
        peticion(`/i/${TOKEN}`, WHATSAPP, 'GET', { 'CF-Connecting-IP': ip }),
        ENV,
      );
      const [{ opciones }] = llamadasALaApi();
      expect(new Headers(opciones.headers).get('X-Real-IP')).toBe(ip);
    },
  );

  it.each([
    [{}],
    [{ 'CF-Connecting-IP': 'no es una ip' }],
    [{ 'CF-Connecting-IP': '1.2.3.4, 5.6.7.8' }],
  ])('W14: sin una IP de Cloudflare (%o), sin X-Real-IP', async (extra) => {
    await worker.fetch(peticion(`/i/${TOKEN}`, WHATSAPP, 'GET', extra), ENV);
    const [{ opciones }] = llamadasALaApi();
    expect(new Headers(opciones.headers).get('X-Real-IP')).toBeNull();
  });

  it('W15: la web en /i/* lleva noindex y lo demás igual', async () => {
    const r = await worker.fetch(peticion(`/i/${TOKEN}`, IPHONE), ENV);
    expect(r.headers.get('X-Robots-Tag')).toBe('noindex');
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBe('max-age=60');
    expect(r.headers.get('Content-Type')).toBe('text/html');
    expect(await r.text()).toBe('la web');
  });

  it('W15: también cuando la API falla y el robot recibe la web', async () => {
    respuestaDeLaApi = () => Promise.reject(new TypeError('red'));
    const r = await worker.fetch(peticion(`/i/${TOKEN}`, WHATSAPP), ENV);
    esLaWeb(r);
    expect(r.headers.get('X-Robots-Tag')).toBe('noindex');
  });

  it('W16: fuera de /i/, tal cual', async () => {
    const r = await worker.fetch(peticion('/', IPHONE), ENV);
    esLaWeb(r);
    expect(r.headers.get('X-Robots-Tag')).toBeNull();
  });

  it('W17: pide a Cloudflare que pase al origen si el Worker lanza', async () => {
    const ctx = { passThroughOnException: vi.fn() };
    await worker.fetch(peticion(`/i/${TOKEN}`, IPHONE), ENV, ctx);
    expect(ctx.passThroughOnException).toHaveBeenCalledTimes(1);
  });

  it('W18: el token tiene la misma forma que en la web', () => {
    expect(FORMA_DEL_TOKEN_DEL_WORKER.source).toBe(FORMA_DEL_TOKEN.source);
  });

  it('W2: a una persona, la web, sin tocar la API', async () => {
    const p = peticion(`/i/${TOKEN}`, IPHONE);
    const r = await worker.fetch(p, ENV);
    esLaWeb(r);
    expect(llamadas).toEqual([{ entrada: p, opciones: undefined }]);
  });

  it.each([
    ['/'],
    ['/i/'],
    ['/i/malo'],
    [`/i/${TOKEN}/otra`],
    [`/x/i/${TOKEN}`],
  ])('W3: un robot en %s va al origen', async (ruta) => {
    const r = await worker.fetch(peticion(ruta, WHATSAPP), ENV);
    esLaWeb(r);
    expect(llamadasALaApi()).toHaveLength(0);
  });

  it.each([
    ['un 500', () => Promise.resolve(new Response('x', { status: 500 }))],
    [
      'un 404',
      () =>
        Promise.resolve(
          new Response('x', {
            status: 404,
            headers: { 'Content-Type': 'text/html' },
          }),
        ),
    ],
    [
      'una redirección',
      () =>
        Promise.resolve(
          new Response(null, {
            status: 302,
            headers: { Location: 'https://evil.test' },
          }),
        ),
    ],
    [
      'algo que no es HTML',
      () =>
        Promise.resolve(
          new Response('{}', {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        ),
    ],
    ['un fallo de red', () => Promise.reject(new TypeError('red'))],
    [
      'un corte por tiempo',
      () => Promise.reject(new DOMException('tarde', 'TimeoutError')),
    ],
    ['una tarjeta enorme', () => Promise.resolve(html('x'.repeat(70_000)))],
  ])('W4: con %s, al origen', async (_, api) => {
    respuestaDeLaApi = api;
    const r = await worker.fetch(peticion(`/i/${TOKEN}`, WHATSAPP), ENV);
    esLaWeb(r);
  });

  it.each([
    [{}],
    [{ API_ORIGIN: '' }],
    [{ API_ORIGIN: 'no es una url' }],
    [{ API_ORIGIN: 'http://api.ejemplo.test' }],
    [{ API_ORIGIN: 'https://api.ejemplo.test/otra' }],
    [{ API_ORIGIN: 'https://usuario:clave@api.ejemplo.test' }],
  ])('W5: con %o, al origen sin preguntar', async (env) => {
    const r = await worker.fetch(peticion(`/i/${TOKEN}`, WHATSAPP), env);
    esLaWeb(r);
    expect(llamadasALaApi()).toHaveLength(0);
  });

  it('W5: en local, http://localhost vale', () => {
    expect(origenDeLaApi({ API_ORIGIN: 'http://localhost:8000' })).toBe(
      'http://localhost:8000',
    );
    expect(origenDeLaApi({ API_ORIGIN: 'https://api.ejemplo.test/' })).toBe(
      'https://api.ejemplo.test',
    );
  });

  it.each(['POST', 'HEAD'])('W6: un %s va al origen', async (metodo) => {
    const r = await worker.fetch(
      peticion(`/i/${TOKEN}`, WHATSAPP, metodo),
      ENV,
    );
    esLaWeb(r);
    expect(llamadasALaApi()).toHaveLength(0);
  });

  it.each([
    [WHATSAPP],
    [
      'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    ],
    ['facebookexternalhit/1.1 Facebot Twitterbot/1.0'],
    ['TelegramBot (like TwitterBot)'],
    ['Twitterbot/1.0'],
    ['Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)'],
    ['Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)'],
    [
      'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)',
    ],
    ['Mozilla/5.0 (Windows NT 6.1; WOW64) SkypeUriPreview Preview/0.5'],
  ])('W7: %s es un robot de vista previa', (ua) => {
    expect(esUnRobotDeVistaPrevia(ua)).toBe(true);
  });

  it.each([
    [IPHONE],
    [
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
    ],
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [FBAN/FBIOS;FBAV/490.0]',
    ],
    [
      'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15 (Applebot/0.1)',
    ],
    [''],
    [null],
  ])('W7: %s no lo es', (ua) => {
    expect(esUnRobotDeVistaPrevia(ua)).toBe(false);
  });

  it.each([
    [
      'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 Viber/22.4.1.0',
    ],
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 357.0.0.25.101 (iPhone15,2; iOS 18_1)',
    ],
    [
      'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 Telegram-Android/11.4.2 (Google Pixel 8; Android 14; SDK 34; HIGH)',
    ],
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [LinkedInApp]/9.30.2',
    ],
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Slack/4.41.105 Chrome/130.0 Electron/33.2.0 Safari/537.36 Sonic Slack_SSB/4.41.105',
    ],
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) discord/1.0.9171 Chrome/128.0 Electron/32.2.7 Safari/537.36',
    ],
    [
      'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/489.0.0.66.81;]',
    ],
    [
      'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15 (Applebot/0.1)',
    ],
  ])(
    'W9: una persona en el navegador de una app va a la web (%s)',
    async (ua) => {
      const r = await worker.fetch(peticion(`/i/${TOKEN}`, ua), ENV);
      esLaWeb(r);
      expect(llamadasALaApi()).toHaveLength(0);
    },
  );

  it('W10: si la API dice que manda más de 64 KB, ni se lee', async () => {
    let leida = false;
    respuestaDeLaApi = () => {
      const r = html(TARJETA, { 'Content-Length': String(70_000) });
      const text = r.text.bind(r);
      r.text = () => {
        leida = true;
        return text();
      };
      return Promise.resolve(r);
    };
    const res = await worker.fetch(peticion(`/i/${TOKEN}`, WHATSAPP), ENV);
    esLaWeb(res);
    expect(leida).toBe(false);
  });

  it('W11: si manda más de 64 KB sin decirlo, deja de leer y va a la web', async () => {
    let trozosLeidos = 0;
    let cancelado = false;
    const trozo = new Uint8Array(16 * 1024).fill(120);
    respuestaDeLaApi = () =>
      Promise.resolve(
        new Response(
          new ReadableStream({
            pull(controlador) {
              trozosLeidos += 1;
              // Un cuerpo sin fin: solo para si quien lee corta
              controlador.enqueue(trozo);
            },
            cancel() {
              cancelado = true;
            },
          }),
          { status: 200, headers: { 'Content-Type': 'text/html' } },
        ),
      );
    const res = await worker.fetch(peticion(`/i/${TOKEN}`, WHATSAPP), ENV);
    esLaWeb(res);
    expect(cancelado).toBe(true);
    expect(trozosLeidos).toBeLessThan(10);
  });

  it('W12: sin CSP de la API, no se inventa una', async () => {
    const r = await worker.fetch(peticion(`/i/${TOKEN}`, WHATSAPP), ENV);
    expect(r.headers.get('Content-Security-Policy')).toBeNull();
  });

  it.each([[`/i/${TOKEN}/`], [`/i/${TOKEN}?utm=wa`]])(
    'W8: %s da la tarjeta',
    async (ruta) => {
      await worker.fetch(peticion(ruta, WHATSAPP), ENV);
      expect(llamadasALaApi()).toHaveLength(1);
      expect(llamadasALaApi()[0].entrada).toBe(
        `https://api.ejemplo.test/api/v1/invite-links/${TOKEN}/card`,
      );
    },
  );
});

describe('el Worker en /c/ (lo compartido, ADR-068)', () => {
  it('W19: a un robot, la tarjeta de lo compartido', async () => {
    const r = await worker.fetch(peticion(`/c/${REF}`, WHATSAPP), ENV);
    const [{ entrada, opciones }] = llamadasALaApi();
    expect(entrada).toBe(`https://api.ejemplo.test/api/v1/shares/${REF}/card`);
    expect(opciones.redirect).toBe('manual');
    expect(r.status).toBe(200);
    expect(await r.text()).toBe(TARJETA);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect(r.headers.get('X-Robots-Tag')).toBe('noindex');
    expect(r.headers.get('Referrer-Policy')).toBe('no-referrer');
  });

  it.each([[`/c/${REF}/`], [`/c/${REF}?utm=wa`]])(
    'W19: también %s',
    async (ruta) => {
      await worker.fetch(peticion(ruta, WHATSAPP), ENV);
      expect(llamadasALaApi()).toHaveLength(1);
    },
  );

  it('W20: a una persona, la web con noindex, sin tocar la API', async () => {
    const r = await worker.fetch(peticion(`/c/${REF}`, IPHONE), ENV);
    esLaWeb(r);
    expect(r.headers.get('X-Robots-Tag')).toBe('noindex');
    expect(llamadasALaApi()).toHaveLength(0);
  });

  it.each([
    [`/c/${TOKEN}`],
    [`/c/${REF.slice(1)}`],
    [`/c/${REF}a`],
    [`/c/${REF}/x`],
    ['/c/'],
    [`/i/${REF}`],
  ])('W21: un robot en %s va a la web sin preguntar', async (ruta) => {
    const r = await worker.fetch(peticion(ruta, WHATSAPP), ENV);
    esLaWeb(r);
    expect(llamadasALaApi()).toHaveLength(0);
  });

  it.each([
    ['un 500', () => Promise.resolve(new Response('x', { status: 500 }))],
    [
      'un corte por tiempo',
      () => Promise.reject(new DOMException('tarde', 'TimeoutError')),
    ],
    ['un fallo de red', () => Promise.reject(new TypeError('red'))],
  ])('W22: con %s, a la web con noindex', async (_, api) => {
    respuestaDeLaApi = api;
    const r = await worker.fetch(peticion(`/c/${REF}`, WHATSAPP), ENV);
    esLaWeb(r);
    expect(r.headers.get('X-Robots-Tag')).toBe('noindex');
  });

  it('W23: la IP del robot va como X-Real-IP', async () => {
    await worker.fetch(
      peticion(`/c/${REF}`, WHATSAPP, 'GET', {
        'CF-Connecting-IP': '203.0.113.7',
      }),
      ENV,
    );
    const [{ opciones }] = llamadasALaApi();
    expect(new Headers(opciones.headers).get('X-Real-IP')).toBe('203.0.113.7');
  });

  it('W24: la referencia tiene la misma forma que en la web', () => {
    expect(FORMA_DEL_COMPARTIDO_DEL_WORKER.source).toBe(
      FORMA_DEL_TOKEN_DE_COMPARTIDO.source,
    );
  });
});
