/* global URL */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  comoEntrarConApple,
  compruebaLaVueltaDeApple,
  construyeLaIdaAApple,
  entraConAppleNativo,
  MAXIMO_DEL_TOKEN_DE_IDENTIDAD,
  esCancelacionDeApple,
  generaElNonceDeApple,
  sha256Hex,
  VUELTA_DE_APPLE,
  VUELTA_DE_APPLE_EN_LA_APP,
} from './appleSignIn';

/**
 * Entrar con Apple (ADR-016): la ida, la vuelta y la hoja nativa de iOS.
 *
 *   #    donde / que                                  | se espera
 *   -----|----------------------------------------------|--------------------------------------------
 *   S1   nonce en crudo                               | 43 caracteres de `A-Z a-z 0-9 - _`, distinto cada vez
 *   S2   sha256Hex                                    | el SHA-256 en hexadecimal (vector de prueba)
 *   S3   navegador: ida login                         | state `login:<32 hex>`, en sessionStorage, con el nonce
 *   S4   la dirección de Apple                        | parámetros exactos, `scope=name%20email`, nonce = sha256(crudo)
 *   S5   la vuelta va a la API de este sitio          | `<API>/api/v1/auth/apple/callback`; sin API, el origen
 *   S6   app de Android: ida                          | `.app` en el state, en localStorage, `app-callback`
 *   S7   app de iOS: ida                              | como el navegador (sin `.app`)
 *   S8   sin Services ID                              | lanza sin guardar nada
 *   S9   vuelta con el state guardado                 | válida, flujo, nonce devuelto, todo gastado
 *   S10  vuelta con otro state                        | no válida, SIN nonce, y lo guardado gastado
 *   S10b mismo nonce, otro flujo (login → link)       | no válida: se guarda y compara el state entero
 *   S11  vuelta sin state o malformado                | no válida, lo guardado gastado
 *   S11b malformado pero igual a lo guardado          | no válida (la forma se exige siempre)
 *   S12  vuelta de la app en el navegador             | `deLaApp`
 *   S13  app de Android: vuelta de OTRO intento       | no gasta el que está en marcha
 *   S14  el nonce guardado no tiene la forma          | null
 *   S15  cómo entrar: sin Services ID                 | null por la web; en la app de iOS con el
 *                                                     | plugin, 'nativo' igual (va con el bundle id)
 *   S16  cómo entrar: navegador / Android             | 'web'
 *   S17  cómo entrar: app de iOS con / sin plugin     | 'nativo' / null
 *   S18  hoja nativa                                  | al plugin va sha256(crudo); vuelven código, crudo y nombre
 *   S18b nombres de más de 100 caracteres             | recortados a 100 (lo que acepta la API)
 *   S18c un emoji en la posición 100                  | entero (se cuenta por puntos de código);
 *                                                     | lo que queda se recorta de espacios
 *   S19  hoja nativa sin código                       | lanza
 *   S20  cancelaciones                                | 'cancelado', 1001, 'canceled'; otro código, no
 */
const NAVEGADOR =
  'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36';
const ANDROID = `${NAVEGADOR.replace('Pixel 9)', 'Pixel 9; wv)')} ComebackGolfApp`;
const IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ComebackGolfApp';
const SERVICES_ID = 'com.comebackgolf.signin';
const API = 'https://api.comebackgolf.com';

const conUserAgent = (valor) =>
  Object.defineProperty(navigator, 'userAgent', {
    value: valor,
    configurable: true,
  });

const almacenDePrueba = () => {
  let datos = {};
  return {
    getItem: (k) => (k in datos ? datos[k] : null),
    setItem: (k, v) => {
      datos[k] = String(v);
    },
    removeItem: (k) => {
      delete datos[k];
    },
    clear: () => {
      datos = {};
    },
    claves: () => Object.keys(datos),
  };
};

const parametros = (url) => new URL(url).searchParams;

describe('Entrar con Apple (ADR-016)', () => {
  const uaOriginal = navigator.userAgent;
  let local;

  beforeEach(() => {
    vi.stubEnv('VITE_APPLE_SERVICES_ID', SERVICES_ID);
    sessionStorage.clear();
    local = almacenDePrueba();
    vi.stubGlobal('localStorage', local);
  });

  afterEach(() => {
    conUserAgent(uaOriginal);
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    sessionStorage.clear();
  });

  it('S1 el nonce en crudo: 43 caracteres del alfabeto que acepta la API', () => {
    const uno = generaElNonceDeApple();
    expect(uno).toMatch(/^[A-Za-z0-9\-_]{43}$/);
    expect(generaElNonceDeApple()).not.toBe(uno);
  });

  it('S2 sha256Hex', async () => {
    await expect(sha256Hex('abc')).resolves.toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('S3 navegador: guarda el state y el nonce en la pestaña', async () => {
    const url = await construyeLaIdaAApple('login', API);
    const state = parametros(url).get('state');
    expect(state).toMatch(/^login:[a-f0-9]{32}$/);
    // El state entero, con su flujo
    expect(sessionStorage.getItem('apple_oauth_state')).toBe(state);
    expect(sessionStorage.getItem('apple_oauth_nonce')).toMatch(
      /^[A-Za-z0-9\-_]{43}$/,
    );
    expect(local.claves()).toEqual([]);
  });

  it('S4 la dirección de Apple, con sus parámetros exactos', async () => {
    const url = await construyeLaIdaAApple('link', API);
    expect(url.startsWith('https://appleid.apple.com/auth/authorize?')).toBe(
      true,
    );
    expect(url).toContain('scope=name%20email');
    const p = parametros(url);
    expect([...p.keys()]).toEqual([
      'client_id',
      'redirect_uri',
      'response_type',
      'response_mode',
      'scope',
      'state',
      'nonce',
    ]);
    expect(p.get('client_id')).toBe(SERVICES_ID);
    expect(p.get('redirect_uri')).toBe(`${API}/api/v1/auth/apple/callback`);
    expect(p.get('response_type')).toBe('code');
    expect(p.get('response_mode')).toBe('form_post');
    expect(p.get('scope')).toBe('name email');
    expect(p.get('state')).toMatch(/^link:[a-f0-9]{32}$/);
    // Apple firma el SHA-256 del nonce en crudo, que no sale del navegador
    const crudo = sessionStorage.getItem('apple_oauth_nonce');
    expect(p.get('nonce')).toBe(await sha256Hex(crudo));
    expect(url).not.toContain(crudo);
  });

  it.each([
    ['la de este sitio', `${API}/`, `${API}/api/v1/auth/apple/callback`],
    [
      'sin API configurada (proxy de Vite): el origen de la página',
      '',
      `${globalThis.location.origin}/api/v1/auth/apple/callback`,
    ],
  ])('S5 la vuelta va a la API: %s', async (_caso, api, esperada) => {
    const url = await construyeLaIdaAApple('login', api);
    expect(parametros(url).get('redirect_uri')).toBe(esperada);
  });

  it('S6 app de Android: `.app`, en localStorage con caducidad, y app-callback', async () => {
    conUserAgent(ANDROID);
    const url = await construyeLaIdaAApple('login', API);
    const p = parametros(url);
    expect(p.get('state')).toMatch(/^login:[a-f0-9]{32}\.app$/);
    expect(p.get('redirect_uri')).toBe(`${API}/api/v1/auth/apple/app-callback`);
    expect(sessionStorage.getItem('apple_oauth_state')).toBeNull();
    const guardado = JSON.parse(local.getItem('apple_oauth_state'));
    expect(guardado.valor).toBe(p.get('state'));
    expect(guardado.hasta).toBeGreaterThan(Date.now());
    expect(JSON.parse(local.getItem('apple_oauth_nonce')).valor).toMatch(
      /^[A-Za-z0-9\-_]{43}$/,
    );
  });

  it('S7 app de iOS: como el navegador', async () => {
    conUserAgent(IOS);
    const url = await construyeLaIdaAApple('login', API);
    expect(parametros(url).get('state')).toMatch(/^login:[a-f0-9]{32}$/);
    expect(parametros(url).get('redirect_uri')).toBe(
      `${API}/api/v1/auth/apple/callback`,
    );
  });

  it('S8 sin Services ID lanza sin guardar nada', async () => {
    vi.stubEnv('VITE_APPLE_SERVICES_ID', '');
    await expect(construyeLaIdaAApple('login', API)).rejects.toThrow(
      /VITE_APPLE_SERVICES_ID/,
    );
    await expect(construyeLaIdaAApple('otro', API)).rejects.toThrow();
    expect(sessionStorage.length).toBe(0);
  });

  it('S9 vuelta con el state guardado: válida, con su nonce, y se gasta', async () => {
    const url = await construyeLaIdaAApple('link', API);
    const state = parametros(url).get('state');
    const crudo = sessionStorage.getItem('apple_oauth_nonce');

    expect(compruebaLaVueltaDeApple(state)).toEqual({
      flow: 'link',
      valid: true,
      deLaApp: false,
      nonce: crudo,
    });
    expect(sessionStorage.length).toBe(0);
    // Una segunda vez ya no vale
    expect(compruebaLaVueltaDeApple(state).valid).toBe(false);
  });

  it('S10 vuelta con otro state: no vale, no da el nonce y lo gasta', async () => {
    await construyeLaIdaAApple('login', API);
    const vuelta = compruebaLaVueltaDeApple(`login:${'a'.repeat(32)}`);
    expect(vuelta.valid).toBe(false);
    expect(vuelta.nonce).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it.each([
    [null],
    ['login'],
    ['login:XYZ'],
    [`otro:${'a'.repeat(32)}`],
    [`login:${'a'.repeat(32)}.apps`],
    [`login:${'A'.repeat(32)}`],
  ])('S11 state %s: no vale y lo guardado se gasta', async (state) => {
    await construyeLaIdaAApple('login', API);
    const vuelta = compruebaLaVueltaDeApple(state);
    expect(vuelta.valid).toBe(false);
    expect(vuelta.nonce).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it('S10b la vuelta con el mismo nonce pero otro flujo no vale', async () => {
    const url = await construyeLaIdaAApple('login', API);
    const nonceDelState = parametros(url).get('state').slice('login:'.length);
    const vuelta = compruebaLaVueltaDeApple(`link:${nonceDelState}`);
    expect(vuelta.valid).toBe(false);
    expect(vuelta.nonce).toBeNull();
  });

  it('S11b un state sin la forma no vale aunque coincida con lo guardado', () => {
    sessionStorage.setItem('apple_oauth_state', 'login:XYZ');
    sessionStorage.setItem('apple_oauth_nonce', 'n'.repeat(43));
    const vuelta = compruebaLaVueltaDeApple('login:XYZ');
    expect(vuelta.valid).toBe(false);
    expect(vuelta.nonce).toBeNull();
  });

  it('S12 la vuelta de una ida de la app, en el navegador: deLaApp', () => {
    const vuelta = compruebaLaVueltaDeApple(`login:${'b'.repeat(32)}.app`);
    expect(vuelta).toMatchObject({ valid: false, deLaApp: true });
    expect(compruebaLaVueltaDeApple(`login:${'b'.repeat(32)}`).deLaApp).toBe(
      false,
    );
  });

  it('S13 app de Android: la vuelta de otro intento no gasta el que está en marcha', async () => {
    conUserAgent(ANDROID);
    const url = await construyeLaIdaAApple('login', API);
    const state = parametros(url).get('state');

    expect(compruebaLaVueltaDeApple(`login:${'c'.repeat(32)}.app`)).toEqual({
      flow: 'login',
      valid: false,
      deLaApp: true,
      nonce: null,
    });
    expect(compruebaLaVueltaDeApple(null).valid).toBe(false);
    // El de verdad sigue sirviendo
    const buena = compruebaLaVueltaDeApple(state);
    expect(buena.valid).toBe(true);
    expect(buena.nonce).toMatch(/^[A-Za-z0-9\-_]{43}$/);
    expect(local.claves()).toEqual([]);
  });

  it('S13b app de Android: pasados 10 minutos ya no vale', async () => {
    conUserAgent(ANDROID);
    vi.useFakeTimers();
    const url = await construyeLaIdaAApple('login', API);
    vi.advanceTimersByTime(10 * 60 * 1000 + 1);
    expect(compruebaLaVueltaDeApple(parametros(url).get('state')).valid).toBe(
      false,
    );
  });

  it('S14 el nonce guardado sin la forma de la API no se devuelve', () => {
    const nonceDelState = 'd'.repeat(32);
    sessionStorage.setItem('apple_oauth_state', `login:${nonceDelState}`);
    sessionStorage.setItem('apple_oauth_nonce', 'corto');
    const vuelta = compruebaLaVueltaDeApple(`login:${nonceDelState}`);
    expect(vuelta.valid).toBe(true);
    expect(vuelta.nonce).toBeNull();
  });

  it('S15 sin Services ID: sin botón por la web; en iOS con el plugin, nativo', () => {
    vi.stubEnv('VITE_APPLE_SERVICES_ID', '');
    expect(comoEntrarConApple()).toBeNull();
    conUserAgent(ANDROID);
    expect(comoEntrarConApple()).toBeNull();
    conUserAgent(IOS);
    expect(comoEntrarConApple()).toBeNull();
    vi.stubGlobal('Capacitor', { Plugins: { EntrarConApple: {} } });
    expect(comoEntrarConApple()).toBe('nativo');
  });

  it('S18b los nombres largos se recortan a 100 caracteres', async () => {
    const entra = vi.fn().mockResolvedValue({
      authorizationCode: 'c',
      givenName: `  ${'a'.repeat(150)}`,
      familyName: 'b'.repeat(100),
    });
    vi.stubGlobal('Capacitor', { Plugins: { EntrarConApple: { entra } } });
    const credencial = await entraConAppleNativo();
    expect(credencial.givenName).toBe('a'.repeat(100));
    expect(credencial.familyName).toBe('b'.repeat(100));
  });

  it('S18c se cuenta por caracteres: un emoji en el 100 no se parte', async () => {
    const entra = vi.fn().mockResolvedValue({
      authorizationCode: 'c',
      givenName: `${'a'.repeat(99)}😀b`,
      familyName: `${'c'.repeat(99)} d`,
    });
    vi.stubGlobal('Capacitor', { Plugins: { EntrarConApple: { entra } } });
    const credencial = await entraConAppleNativo();
    expect(credencial.givenName).toBe(`${'a'.repeat(99)}😀`);
    expect(Array.from(credencial.givenName)).toHaveLength(100);
    // Cortado justo tras el espacio: se recorta otra vez
    expect(credencial.familyName).toBe('c'.repeat(99));
  });

  it.each([
    ['navegador', NAVEGADOR],
    ['app de Android', ANDROID],
  ])('S16 %s: por la web', (_caso, ua) => {
    conUserAgent(ua);
    expect(comoEntrarConApple()).toBe('web');
  });

  it('S17 app de iOS: nativo con el plugin; sin él, sin botón', () => {
    conUserAgent(IOS);
    expect(comoEntrarConApple()).toBeNull();
    vi.stubGlobal('Capacitor', { Plugins: {} });
    expect(comoEntrarConApple()).toBeNull();
    vi.stubGlobal('Capacitor', { Plugins: { EntrarConApple: {} } });
    expect(comoEntrarConApple()).toBe('nativo');
  });

  it('S18 la hoja nativa recibe el SHA-256 y devuelve el código con el crudo', async () => {
    const entra = vi.fn().mockResolvedValue({
      authorizationCode: 'codigo',
      identityToken: 'token',
      givenName: ' Ana ',
      familyName: '',
    });
    vi.stubGlobal('Capacitor', { Plugins: { EntrarConApple: { entra } } });

    const credencial = await entraConAppleNativo();

    expect(credencial.authorizationCode).toBe('codigo');
    expect(credencial.nonce).toMatch(/^[A-Za-z0-9\-_]{43}$/);
    expect(credencial.givenName).toBe('Ana');
    expect(credencial.familyName).toBeUndefined();
    expect(entra).toHaveBeenCalledWith({
      nonce: await sha256Hex(credencial.nonce),
    });
    // El token va a la API: comprueba en él el nonce si el canje no lo trae
    expect(credencial.identityToken).toBe('token');
  });

  it('S18e Dado un identityToken de más de 4096, Cuando abre la hoja, Entonces lo registra solo con su largo', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => {});
    const token = 'x'.repeat(5000);
    vi.stubGlobal('Capacitor', {
      Plugins: {
        EntrarConApple: {
          entra: vi.fn().mockResolvedValue({
            authorizationCode: 'c',
            identityToken: token,
          }),
        },
      },
    });

    await entraConAppleNativo();

    expect(consola).toHaveBeenCalledTimes(1);
    const dicho = consola.mock.calls[0].join(' ');
    expect(dicho).toContain('5000');
    expect(dicho).not.toContain('xxxx');
    // Y el largo, como número, para Sentry en producción
    expect(consola.mock.calls[0]).toContainEqual(
      expect.objectContaining({ valores: { largo: 5000 } }),
    );
    consola.mockRestore();
  });

  /**
   * S18d el `identityToken` de la hoja (ADR-060, API: 1-4096 caracteres)
   *   lo que da el plugin        | lo que se manda
   *   texto de 4096              | tal cual
   *   texto de 4097              | nada (cortado sería inválido; entero, 422)
   *   vacío, número, null, nada  | nada
   */
  it.each([
    ['un texto de 4096', 'a'.repeat(4096), 'a'.repeat(4096)],
    ['un texto de 4097', 'a'.repeat(4097), undefined],
    ['un texto vacío', '', undefined],
    ['un número', 42, undefined],
    ['null', null, undefined],
    ['nada', undefined, undefined],
  ])(
    'S18d Dado %s como identityToken, Cuando abre la hoja, Entonces la credencial lleva el que acepta la API',
    async (_caso, identityToken, esperado) => {
      const entra = vi
        .fn()
        .mockResolvedValue({ authorizationCode: 'c', identityToken });
      vi.stubGlobal('Capacitor', { Plugins: { EntrarConApple: { entra } } });

      const credencial = await entraConAppleNativo();

      expect(credencial.identityToken).toBe(esperado);
      expect(MAXIMO_DEL_TOKEN_DE_IDENTIDAD).toBe(4096);
    },
  );

  it('S19 la hoja nativa sin código, o sin plugin, lanza', async () => {
    await expect(entraConAppleNativo()).rejects.toThrow(/plugin/);
    vi.stubGlobal('Capacitor', {
      Plugins: { EntrarConApple: { entra: vi.fn().mockResolvedValue({}) } },
    });
    await expect(entraConAppleNativo()).rejects.toThrow(/authorization code/);
  });

  it.each([
    [{ code: 'cancelado' }, true],
    [{ code: 'CANCELED' }, true],
    [{ code: 1001 }, true],
    [{ code: '1001' }, true],
    [{ code: '1000' }, false],
    [new Error('cancel'), false],
    [null, false],
  ])('S20 ¿cancelación? %o → %s', (error, esperado) => {
    expect(esCancelacionDeApple(error)).toBe(esperado);
  });

  it('las dos páginas de vuelta', () => {
    expect(VUELTA_DE_APPLE).toBe('/auth/apple/callback');
    expect(VUELTA_DE_APPLE_EN_LA_APP).toBe('/auth/apple/app-callback');
  });
});
