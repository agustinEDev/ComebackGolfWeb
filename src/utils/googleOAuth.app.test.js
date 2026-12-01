/* global URL */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  buildGoogleOAuthUrl,
  verifyOAuthState,
  recogeElVerificadorDeGoogle,
  VUELTA_DE_LA_APP,
} from './googleOAuth';
import { esLaAppDeLasTiendas } from './standalone';

/**
 * Entrar con Google dentro de la app de las tiendas (ADR-014). Google se abre en
 * el navegador del sistema y la vuelta entra en la app por su App Link: el nonce
 * y el verifier tienen que seguir ahi aunque Android haya cerrado la app entre
 * medias, y la vuelta lleva una marca para poder devolverla a la app si acaba
 * en el navegador.
 *
 *   #   donde / que                                   | se espera
 *   ----|---------------------------------------------|------------------------------------------
 *   A1  navegador: ida                                | state `flow:hex`, en sessionStorage
 *   A2  app: ida                                      | state `flow:hex.app`, en localStorage
 *   A3  app: vuelta con lo guardado                   | valida, una sola vez, verifier devuelto
 *   A4  app: vuelta pasados 10 minutos                | no vale, y se borra
 *   A5  navegador: vuelta con la marca de la app      | no vale, `deLaApp`
 *   A6  vuelta sin la marca, o con una parecida       | `deLaApp` false
 *   A7  app: lo guardado esta roto                    | no vale, sin lanzar
 *   A8  app: sin almacenamiento                       | no vale, sin lanzar
 *   A9  la direccion de vuelta de la ida              | la de la app en la app; la de la web fuera
 *   A10 la de la app                                  | el origen de la configurada + su ruta
 *   A11 la app de iOS (misma marca, sin Android)      | como el navegador, de momento
 *   A12 la direccion configurada no es una URL        | lanza sin guardar nada
 *   A13 app: vuelta de OTRO intento, o ajena          | no gasta el que esta en marcha
 */
const NAVEGADOR =
  'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36';
const APP = `${NAVEGADOR.replace('Pixel 9)', 'Pixel 9; wv)')} ComebackGolfApp`;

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

describe('Google dentro de la app de las tiendas', () => {
  const uaOriginal = navigator.userAgent;
  let local;

  beforeEach(() => {
    import.meta.env.VITE_GOOGLE_CLIENT_ID =
      'cliente.apps.googleusercontent.com';
    import.meta.env.VITE_GOOGLE_REDIRECT_URI =
      'https://www.comebackgolf.com/auth/google/callback';
    sessionStorage.clear();
    local = almacenDePrueba();
    vi.stubGlobal('localStorage', local);
  });

  afterEach(() => {
    conUserAgent(uaOriginal);
    vi.unstubAllGlobals();
    vi.useRealTimers();
    sessionStorage.clear();
  });

  const stateDe = async (flow) =>
    new URL(await buildGoogleOAuthUrl(flow)).searchParams.get('state');

  it('la marca de la app solo la da su userAgent', () => {
    conUserAgent(NAVEGADOR);
    expect(esLaAppDeLasTiendas()).toBe(false);
    conUserAgent(APP);
    expect(esLaAppDeLasTiendas()).toBe(true);
    conUserAgent(`${NAVEGADOR} NotComebackGolfApp`);
    expect(esLaAppDeLasTiendas()).toBe(false);
  });

  const redirectDe = async () =>
    new URL(await buildGoogleOAuthUrl('login')).searchParams.get(
      'redirect_uri',
    );

  it('A9: la app pide el codigo con SU direccion de vuelta; el navegador, con la de la web', async () => {
    // Si la app usara la de la web y la reclamase, Android le daria tambien las
    // vueltas de quien entra desde el navegador (ADR-014)
    conUserAgent(NAVEGADOR);
    expect(await redirectDe()).toBe(
      'https://www.comebackgolf.com/auth/google/callback',
    );

    conUserAgent(APP);
    expect(await redirectDe()).toBe(
      'https://www.comebackgolf.com/auth/google/app-callback',
    );
    expect(VUELTA_DE_LA_APP).toBe('/auth/google/app-callback');
  });

  it.each([
    [
      'http://localhost:5173/auth/google/callback',
      'http://localhost:5173/auth/google/app-callback',
    ],
    [
      'https://www.comebackgolf.com:443/auth/google/callback?x=1#y',
      'https://www.comebackgolf.com/auth/google/app-callback',
    ],
    [
      'HTTPS://WWW.ComebackGolf.COM/otra/ruta',
      'https://www.comebackgolf.com/auth/google/app-callback',
    ],
    [
      'http://[0:0:0:0:0:0:0:1]:5173/auth/google/callback',
      'http://[::1]:5173/auth/google/app-callback',
    ],
  ])(
    'A10: de %s queda su origen, como lo calcula el backend',
    async (configurada, esperada) => {
      // Google compara letra a letra la del codigo con la del canje, que
      // calcula el backend a partir de la suya (backend ADR-058)
      import.meta.env.VITE_GOOGLE_REDIRECT_URI = configurada;
      conUserAgent(APP);

      expect(await redirectDe()).toBe(esperada);
    },
  );

  it('A1: en el navegador nada cambia: sin marca y en sessionStorage', async () => {
    conUserAgent(NAVEGADOR);

    expect(await stateDe('login')).toMatch(/^login:[a-f0-9]{32}$/);
    expect(local.claves()).toEqual([]);
    expect(sessionStorage.getItem('google_oauth_state_token')).toMatch(
      /^[a-f0-9]{32}$/,
    );
    expect(sessionStorage.getItem('google_oauth_code_verifier')).toBeTruthy();
  });

  it('A2: en la app, el state lleva la marca y lo guardado sobrevive a la pestaña', async () => {
    conUserAgent(APP);

    expect(await stateDe('link')).toMatch(/^link:[a-f0-9]{32}\.app$/);
    expect(local.claves().sort()).toEqual([
      'google_oauth_code_verifier',
      'google_oauth_state_token',
    ]);
    // Nada en sessionStorage: se perderia si Android cierra la app
    expect(sessionStorage.length).toBe(0);
  });

  it('A3: en la app, la vuelta vale una sola vez y devuelve su verifier', async () => {
    conUserAgent(APP);
    const state = await stateDe('login');

    expect(verifyOAuthState(state)).toEqual({
      flow: 'login',
      valid: true,
      deLaApp: true,
      conservaLaIda: false,
    });
    expect(recogeElVerificadorDeGoogle()).toMatch(/^[A-Za-z0-9\-._~]{43,128}$/);
    // Gastados
    expect(local.claves()).toEqual([]);
    expect(verifyOAuthState(state).valid).toBe(false);
    expect(recogeElVerificadorDeGoogle()).toBeNull();
  });

  it('A4: en la app, pasados diez minutos lo guardado ya no vale, y se borra', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    conUserAgent(APP);
    const state = await stateDe('login');

    vi.setSystemTime(Date.now() + 10 * 60 * 1000 + 1);

    expect(verifyOAuthState(state).valid).toBe(false);
    expect(recogeElVerificadorDeGoogle()).toBeNull();
    expect(local.claves()).toEqual([]);
  });

  it('A4: justo a los diez minutos todavia vale', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    conUserAgent(APP);
    const state = await stateDe('login');

    vi.setSystemTime(Date.now() + 10 * 60 * 1000);

    expect(verifyOAuthState(state).valid).toBe(true);
    expect(recogeElVerificadorDeGoogle()).toBeTruthy();
  });

  it('A5: la vuelta de la app abierta en el navegador no vale, pero se reconoce', async () => {
    conUserAgent(APP);
    const state = await stateDe('login');

    // La misma vuelta, en Chrome: no ve lo que guardo la app
    conUserAgent(NAVEGADOR);

    expect(verifyOAuthState(state)).toEqual({
      flow: 'login',
      valid: false,
      deLaApp: true,
      conservaLaIda: false,
    });
    // Y no gasta lo de la app
    expect(local.claves()).toHaveLength(2);
  });

  it('A6: sin la marca, o con una que solo se le parece, no es de la app', () => {
    conUserAgent(NAVEGADOR);
    const hex = 'a'.repeat(32);
    for (const state of [
      `login:${hex}`,
      `login:${hex}.apps`,
      `login:${hex}xapp`,
      `login:.app`,
      `login:${hex}.app.app`,
      'login',
      '',
      null,
    ]) {
      expect(verifyOAuthState(state).deLaApp, String(state)).toBe(false);
    }
    expect(verifyOAuthState(`login:${hex}.app`).deLaApp).toBe(true);
  });

  it('A7: en la app, con lo guardado roto no vale y no lanza', async () => {
    conUserAgent(APP);
    const state = await stateDe('login');
    const nonce = state.split(':')[1];

    for (const roto of [
      'no es json',
      'null',
      '"texto"',
      JSON.stringify({ valor: nonce }),
      JSON.stringify({ valor: nonce, hasta: 'mañana' }),
      JSON.stringify({ valor: 7, hasta: Date.now() + 1000 }),
      // Una fecha en texto se compararia como numero y pasaria por buena
      JSON.stringify({ valor: nonce, hasta: String(Date.now() + 60000) }),
    ]) {
      local.setItem('google_oauth_state_token', roto);
      local.setItem('google_oauth_code_verifier', roto);
      expect(verifyOAuthState(state).valid, roto).toBe(false);
      expect(recogeElVerificadorDeGoogle(), roto).toBeNull();
    }
  });

  it('A8: en la app, sin almacenamiento la vuelta no vale y no lanza', () => {
    conUserAgent(APP);
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('sin almacenamiento');
      },
      removeItem: () => {
        throw new Error('sin almacenamiento');
      },
    });

    expect(verifyOAuthState(`login:${'a'.repeat(32)}.app`)).toEqual({
      flow: 'login',
      valid: false,
      deLaApp: true,
      conservaLaIda: false,
    });
    expect(recogeElVerificadorDeGoogle()).toBeNull();
  });

  it('A11: la app de iOS, de momento, va como el navegador', async () => {
    // Lleva la misma marca en el userAgent, pero aun no tiene sus Universal Links
    // ni un boton de vuelta que alli funcione (el de ahora es un `intent:`)
    conUserAgent(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ComebackGolfApp',
    );

    const url = new URL(await buildGoogleOAuthUrl('login'));

    expect(url.searchParams.get('state')).toMatch(/^login:[a-f0-9]{32}$/);
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://www.comebackgolf.com/auth/google/callback',
    );
    expect(local.claves()).toEqual([]);
    expect(sessionStorage.getItem('google_oauth_state_token')).toBeTruthy();
    // Y a la vuelta lee de donde guardo
    expect(verifyOAuthState(url.searchParams.get('state')).valid).toBe(true);
    expect(recogeElVerificadorDeGoogle()).toBeTruthy();
  });

  it.each(['/auth/google/callback', 'www.comebackgolf.com/cb', ''])(
    'A12: con una direccion configurada que no es una URL (%j) no guarda nada',
    async (configurada) => {
      // En la app la direccion se calcula a partir de ella: si lanza, que no
      // quede un verifier huerfano en localStorage
      import.meta.env.VITE_GOOGLE_REDIRECT_URI = configurada;
      conUserAgent(APP);

      await expect(buildGoogleOAuthUrl('login')).rejects.toThrow();

      expect(local.claves()).toEqual([]);
      expect(sessionStorage.length).toBe(0);
    },
  );

  it('A13: en la app, la vuelta de OTRO intento no gasta el que esta en marcha', async () => {
    // Alli el boton vuelve a servir tras cancelar: puede llegar la vuelta del
    // intento viejo con el nuevo ya guardado. Y cualquier enlace a la direccion
    // de la app llega a la pagina de vuelta
    conUserAgent(APP);
    const viejo = await stateDe('login');
    const nuevo = await stateDe('login');
    expect(viejo).not.toBe(nuevo);

    const deOtro = verifyOAuthState(viejo);
    expect(deOtro).toEqual({
      flow: 'login',
      valid: false,
      deLaApp: true,
      conservaLaIda: true,
    });
    expect(
      recogeElVerificadorDeGoogle({ conservar: deOtro.conservaLaIda }),
    ).toBeNull();
    // Los dos secretos del nuevo siguen ahi
    expect(local.claves()).toHaveLength(2);

    // Y el nuevo entra, una sola vez
    const elSuyo = verifyOAuthState(nuevo);
    expect(elSuyo).toMatchObject({ valid: true, conservaLaIda: false });
    expect(
      recogeElVerificadorDeGoogle({ conservar: elSuyo.conservaLaIda }),
    ).toMatch(/^[A-Za-z0-9\-._~]{43,128}$/);
    expect(local.claves()).toEqual([]);
  });

  it.each([
    ['un state sin nonce', 'login'],
    ['un state vacio', ''],
    ['un enlace trucado', `login:${'b'.repeat(32)}.app`],
    ['uno sin la marca', `login:${'b'.repeat(32)}`],
  ])(
    'A13: en la app, %s tampoco gasta el intento en marcha',
    async (_, ajeno) => {
      conUserAgent(APP);
      const state = await stateDe('login');

      const resultado = verifyOAuthState(ajeno);
      expect(resultado.valid).toBe(false);
      recogeElVerificadorDeGoogle({ conservar: resultado.conservaLaIda });

      // Sin nonce que comparar no se toca nada; con uno que no es, tampoco:
      // siguen el nonce Y el verifier, y la vuelta buena entra entera
      expect(resultado.conservaLaIda).toBe(true);
      expect(local.claves()).toHaveLength(2);
      const buena = verifyOAuthState(state);
      expect(buena.valid).toBe(true);
      expect(
        recogeElVerificadorDeGoogle({ conservar: buena.conservaLaIda }),
      ).toMatch(/^[A-Za-z0-9\-._~]{43,128}$/);
    },
  );

  it('A13: en la app, lo caducado o roto si se borra aunque la vuelta sea de otro', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    conUserAgent(APP);
    await stateDe('login');
    vi.setSystemTime(Date.now() + 10 * 60 * 1000 + 1);

    const resultado = verifyOAuthState(`login:${'b'.repeat(32)}.app`);

    // Ya no hay intento que conservar
    expect(resultado).toMatchObject({ valid: false, conservaLaIda: false });
    expect(local.getItem('google_oauth_state_token')).toBeNull();
    expect(
      recogeElVerificadorDeGoogle({ conservar: resultado.conservaLaIda }),
    ).toBeNull();
    expect(local.claves()).toEqual([]);
  });

  it('A13: en el navegador nada cambia: una vuelta que no cuadra lo gasta todo', async () => {
    conUserAgent(NAVEGADOR);
    const state = await stateDe('login');

    for (const ajeno of [`login:${'b'.repeat(32)}`, 'login', '', null]) {
      // Fuera de la app nunca se conserva: el verifier se recoge y se borra
      // pase lo que pase, como desde la fase 3
      expect(verifyOAuthState(ajeno).conservaLaIda, String(ajeno)).toBe(false);
    }
    expect(sessionStorage.getItem('google_oauth_state_token')).toBeNull();
    expect(verifyOAuthState(state).valid).toBe(false);
  });
});
