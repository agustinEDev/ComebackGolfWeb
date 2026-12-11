/* global Request, Response, DOMException */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import worker, { esUnRobotDeVistaPrevia, origenDeLaApi } from './index.js';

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
 */
const TOKEN = 'AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_';
const ENV = { API_ORIGIN: 'https://api.ejemplo.test' };
const WHATSAPP = 'WhatsApp/2.23.20.0 A';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const TARJETA =
  '<!doctype html><html><head><title>Ana te invita</title></head></html>';

const peticion = (ruta, ua, metodo = 'GET') =>
  new Request(`https://www.ejemplo.test${ruta}`, {
    method: metodo,
    headers: { 'User-Agent': ua },
  });

const html = (cuerpo = TARJETA, extra = {}) =>
  new Response(cuerpo, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', ...extra },
  });

let llamadas;
let respuestaDeLaApi;
const DEL_ORIGEN = new Response('la web', { status: 200 });

beforeEach(() => {
  llamadas = [];
  respuestaDeLaApi = () => Promise.resolve(html());
  vi.stubGlobal('fetch', (entrada, opciones) => {
    llamadas.push({ entrada, opciones });
    if (entrada instanceof Request) return Promise.resolve(DEL_ORIGEN);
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
    expect(r.headers.get('Content-Security-Policy')).toMatch(
      /default-src 'none'/,
    );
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

  it('W2: a una persona, la web, sin tocar la API', async () => {
    const p = peticion(`/i/${TOKEN}`, IPHONE);
    const r = await worker.fetch(p, ENV);
    expect(r).toBe(DEL_ORIGEN);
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
    expect(r).toBe(DEL_ORIGEN);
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
    expect(r).toBe(DEL_ORIGEN);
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
    expect(r).toBe(DEL_ORIGEN);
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
    expect(r).toBe(DEL_ORIGEN);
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
    [
      'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15 (Applebot/0.1)',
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
    [''],
    [null],
  ])('W7: %s no lo es', (ua) => {
    expect(esUnRobotDeVistaPrevia(ua)).toBe(false);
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
