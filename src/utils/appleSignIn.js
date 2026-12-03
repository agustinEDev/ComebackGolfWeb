/* global crypto, TextEncoder */
import { esLaAppDeLasTiendas } from './standalone';
import { conCifras, registraElFallo } from './registraElFallo';
import {
  MARCA_DE_LA_APP,
  NONCE_DE_LA_APP,
  enBase64Url,
  generaElNonceDelState,
  guardaElSecreto,
  idaPorLaApp,
  recogeElSecreto,
} from './idaDeOAuth';

/**
 * Entrar con Apple (ADR-016; backend ADR-060).
 *
 * Web, PWA y app de Android: el botón guarda el state (`login|link:<32 hex>`,
 * con `.app` solo dentro de la app de Android) y el nonce en crudo, y va a
 * Apple con el SHA-256 en hexadecimal de ese nonce. Apple devuelve el código
 * por `form_post` a la API, que lo sella en un ticket y vuelve a esta web con
 * `?ticket=…&state=…`. La página de vuelta comprueba el state y manda el
 * ticket con el nonce en crudo: el `id_token` solo vale para el navegador que
 * guardó ese nonce.
 *
 * App de iOS: la hoja nativa de Apple, por el plugin `EntrarConApple` de la
 * app. Sin el plugin, en iOS no hay botón: el WebView no navega nunca a
 * appleid.apple.com.
 */

// deepcode ignore HardcodedNonCryptoSecret: nombres de las claves, no secretos
const CLAVE_DEL_STATE = 'apple_oauth_state';
// deepcode ignore HardcodedNonCryptoSecret: nombre de la clave, no un secreto
const CLAVE_DEL_NONCE = 'apple_oauth_nonce';

/** La página de vuelta de la web y la de la app de Android (su App Link). */
export { VUELTA_DE_APPLE, VUELTA_DE_APPLE_EN_LA_APP } from './rutasDeApple';

const AUTORIZACION_DE_APPLE = 'https://appleid.apple.com/auth/authorize';

// El state que acepta la API, y la marca de la app solo al final
const FORMA_DEL_STATE = /^(login|link):([a-f0-9]{32}(?:\.app)?)$/;
// El nonce en crudo que acepta la API (16-128 de `A-Z a-z 0-9 - . _ ~`)
const FORMA_DEL_NONCE = /^[A-Za-z0-9\-._~]{16,128}$/;

/** El Services ID de Apple de este sitio; vacío si no está configurado. */
export const servicesIdDeApple = () =>
  import.meta.env.VITE_APPLE_SERVICES_ID || '';

/** El plugin nativo de la app de iOS, o null si no está. */
export const pluginDeApple = () =>
  globalThis.Capacitor?.Plugins?.EntrarConApple ?? null;

/**
 * La app de las tiendas en iOS: lleva la marca en el userAgent y no es Android.
 * Un iPad con «sitio de escritorio» tampoco dice Android, así que sigue siendo iOS.
 */
export const esLaAppDeIOS = () =>
  esLaAppDeLasTiendas() && !/android/i.test(navigator.userAgent);

/**
 * Cómo se entra con Apple aquí: `'nativo'` (app de iOS con el plugin), `'web'`
 * (navegador, PWA, app de Android, con Services ID) o null (sin él fuera de
 * iOS, o app de iOS sin el plugin: entonces no se pinta el botón).
 * @returns {'nativo'|'web'|null}
 */
export function comoEntrarConApple() {
  // La hoja nativa va con el bundle id de la app: el Services ID no hace falta
  if (esLaAppDeIOS()) return pluginDeApple() ? 'nativo' : null;
  return servicesIdDeApple() ? 'web' : null;
}

/**
 * 32 bytes aleatorios en base64url: 43 caracteres del alfabeto que acepta la API.
 * @returns {string}
 */
export function generaElNonceDeApple() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return enBase64Url(bytes);
}

/**
 * El SHA-256 en hexadecimal (minúsculas): lo que Apple firma en el `id_token`.
 * @param {string} texto
 * @returns {Promise<string>}
 */
export async function sha256Hex(texto) {
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(texto),
  );
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

/**
 * El origen de la API, al que vuelve Apple: el configurado para este sitio o,
 * sin él (el proxy de Vite en local), el de la propia página.
 * @param {string} [urlDeLaApi]
 * @returns {string}
 */
const origenDeLaApi = (urlDeLaApi) =>
  new globalThis.URL(urlDeLaApi || '/', globalThis.location.origin).origin;

/**
 * Prepara la ida a Apple y devuelve su dirección. Guarda el state y el nonce
 * (en la pestaña; dentro de la app de Android, en `localStorage`, como Google).
 * @param {'login'|'link'} flow
 * @param {string} [urlDeLaApi] La URL base de la API de este sitio
 * @returns {Promise<string>}
 */
export async function construyeLaIdaAApple(flow, urlDeLaApi) {
  const clientId = servicesIdDeApple();
  if (!clientId) {
    throw new Error('VITE_APPLE_SERVICES_ID is not configured');
  }
  if (flow !== 'login' && flow !== 'link') {
    throw new Error(`Unknown Apple flow: ${flow}`);
  }
  const enLaApp = idaPorLaApp();
  // Antes de guardar nada: si la URL de la API no vale, esto lanza y no queda
  // un nonce huérfano
  const vuelta = `${origenDeLaApi(urlDeLaApi)}/api/v1/auth/apple/${
    enLaApp ? 'app-callback' : 'callback'
  }`;
  const nonceDelState = enLaApp
    ? `${generaElNonceDelState()}${MARCA_DE_LA_APP}`
    : generaElNonceDelState();
  const state = `${flow}:${nonceDelState}`;
  const nonce = generaElNonceDeApple();
  const nonceFirmado = await sha256Hex(nonce);
  // El state entero, con su flujo: una vuelta de «vincular» no vale por una de
  // «entrar» aunque el nonce sea el mismo
  guardaElSecreto(CLAVE_DEL_STATE, state);
  guardaElSecreto(CLAVE_DEL_NONCE, nonce);

  // A mano y no con URLSearchParams: Apple documenta `scope=name%20email`, y
  // URLSearchParams escribiría el espacio como `+`
  const parametros = {
    client_id: clientId,
    redirect_uri: vuelta,
    response_type: 'code',
    response_mode: 'form_post',
    scope: 'name email',
    state,
    nonce: nonceFirmado,
  };
  const query = Object.entries(parametros)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  return `${AUTORIZACION_DE_APPLE}?${query}`;
}

/**
 * Comprueba el state de la vuelta y recoge el nonce en crudo. Lo guardado se
 * gasta siempre (en el navegador), valga o no la vuelta; dentro de la app de
 * Android, una vuelta que no es la del intento en marcha no lo gasta.
 * @param {string|null} state
 * @returns {{flow: 'login'|'link', valid: boolean, deLaApp: boolean, nonce: string|null}}
 */
export function compruebaLaVueltaDeApple(state) {
  const forma = typeof state === 'string' ? FORMA_DEL_STATE.exec(state) : null;
  const flow = forma?.[1] === 'link' ? 'link' : 'login';
  const nonceDelState = forma?.[2];

  // Sin un state con forma no hay nada con que comparar: en el navegador se
  // gasta lo guardado; en la app, se deja para la vuelta que sí sea la suya
  if (!nonceDelState) {
    if (!idaPorLaApp()) {
      recogeElSecreto(CLAVE_DEL_STATE);
      recogeElSecreto(CLAVE_DEL_NONCE);
    }
    return { flow, valid: false, deLaApp: false, nonce: null };
  }

  const guardado = recogeElSecreto(CLAVE_DEL_STATE, { soloSiEs: state });
  const valid = guardado !== null && guardado === state;
  const deOtroIntento = idaPorLaApp() && guardado !== null && !valid;
  const nonce = deOtroIntento ? null : recogeElSecreto(CLAVE_DEL_NONCE);
  return {
    flow,
    valid,
    deLaApp: NONCE_DE_LA_APP.test(nonceDelState),
    nonce:
      valid && typeof nonce === 'string' && FORMA_DEL_NONCE.test(nonce)
        ? nonce
        : null,
  };
}

/** El largo máximo de cada nombre que acepta la API en las rutas nativas. */
const MAXIMO_DEL_NOMBRE = 100;

/** El largo máximo del `identity_token` que acepta la API en las rutas nativas. */
export const MAXIMO_DEL_TOKEN_DE_IDENTIDAD = 4096;

/** Los códigos con que el plugin dice que se canceló la hoja (1001 es el de iOS). */
const CANCELACIONES = new Set(['cancelado', 'canceled', 'cancelled', '1001']);

/**
 * Si el fallo del plugin es que la persona cerró la hoja: entonces no se avisa.
 * @param {unknown} error
 * @returns {boolean}
 */
export const esCancelacionDeApple = (error) =>
  CANCELACIONES.has(String(error?.code ?? '').toLowerCase());

/**
 * Abre la hoja nativa de Apple (app de iOS). El nonce en crudo no sale de aquí
 * más que hacia la API; al plugin va su SHA-256.
 * @returns {Promise<{authorizationCode: string, nonce: string, identityToken?: string, givenName?: string, familyName?: string}>}
 */
export async function entraConAppleNativo() {
  const plugin = pluginDeApple();
  if (!plugin) throw new Error('EntrarConApple plugin is not available');
  const nonce = generaElNonceDeApple();
  const respuesta = await plugin.entra({ nonce: await sha256Hex(nonce) });
  if (typeof respuesta?.authorizationCode !== 'string') {
    throw new Error('EntrarConApple returned no authorization code');
  }
  // Como mucho 100 caracteres, lo que acepta la API (si no, 422 y sin entrar)
  // Por caracteres (puntos de código, como cuenta la API) y no por unidades de
  // UTF-16: un emoji en el límite no se parte por la mitad
  const nombre = (valor) => {
    if (typeof valor !== 'string') return undefined;
    const cortado = Array.from(valor.trim())
      .slice(0, MAXIMO_DEL_NOMBRE)
      .join('')
      .trim();
    return cortado || undefined;
  };
  // El `identityToken` de la hoja, si lo da: la API comprueba en él el nonce cuando
  // el canje del código no lo trae. Uno vacío o más largo de lo que acepta la API
  // no va (cortarlo lo rompería, y con él la API respondería 422)
  const token = respuesta.identityToken;
  const largoDeMas =
    typeof token === 'string' && token.length > MAXIMO_DEL_TOKEN_DE_IDENTIDAD;
  // Uno más largo es raro: que se sepa, con su largo y nunca el token
  if (largoDeMas)
    registraElFallo(
      'appleSignIn.identity-token-too-long',
      `Apple identityToken too long: ${token.length} characters`,
      conCifras({ largo: token.length }),
    );
  const identityToken =
    typeof token === 'string' && token !== '' && !largoDeMas
      ? token
      : undefined;
  return {
    authorizationCode: respuesta.authorizationCode,
    nonce,
    identityToken,
    givenName: nombre(respuesta.givenName),
    familyName: nombre(respuesta.familyName),
  };
}
