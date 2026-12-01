/* global crypto, TextEncoder */
import { esLaAppDeLasTiendas } from './standalone';

// deepcode ignore HardcodedNonCryptoSecret: This is a storage key name, not a secret value. The actual secret is the cryptographically random nonce generated via crypto.getRandomValues().
const OAUTH_STATE_KEY = 'google_oauth_state_token';

// Dentro de la app de las tiendas (ADR-014), Google se abre en el navegador del
// sistema y la vuelta entra en la app por su App Link. Mientras, Android puede
// cerrar la app: `sessionStorage` moriria con ella y la vuelta fallaria siempre
// en los telefonos justos de memoria. Alli el nonce y el verifier van en
// `localStorage`, con diez minutos de vida y de un solo uso. En el navegador,
// como siempre: en la pestaña. Lo caducado se borra al leerlo o al salir otra
// vez a Google, que lo pisa: una ida abandonada deja ahi un verifier que ya no
// vale y que sin su codigo no sirvio nunca.
const VIDA_EN_LA_APP_MS = 10 * 60 * 1000;

// La marca que lleva el nonce de una ida hecha desde la app: si su vuelta acaba
// en el navegador, la pagina de vuelta la reconoce y la devuelve a la app. No
// autoriza nada: el nonce sigue teniendo que ser el guardado
const MARCA_DE_LA_APP = '.app';

/**
 * La ruta de vuelta de Google de la app de las tiendas (ADR-014; backend ADR-058).
 * Es SOLO suya: la app la reclama con un App Link, y si reclamase la de la web
 * Android le daria tambien las vueltas de quien entra desde el navegador.
 */
export const VUELTA_DE_LA_APP = '/auth/google/app-callback';

/**
 * La direccion de vuelta de la app: el origen de la de la web, con su ruta. El
 * backend la calcula igual a partir de la suya, y Google compara las dos letra a
 * letra, asi que el origen va como lo escribe el navegador (`URL.origin`). Igual
 * para un host corriente (ASCII, o una IP escrita normal); con un dominio con
 * tildes o una IP en hexadecimal las dos diferirian.
 * @param {string} redirectUri La direccion de vuelta de la web
 * @returns {string}
 */
const vueltaDeLaApp = (redirectUri) =>
  `${new globalThis.URL(redirectUri).origin}${VUELTA_DE_LA_APP}`;
const NONCE_DE_LA_APP = /^[a-f0-9]{32}\.app$/;

/**
 * Si la ida a Google es la de la app de las tiendas: la de ANDROID, que es la que
 * tiene hoy el App Link y el boton de vuelta (`intent:`). La marca del userAgent
 * la llevara tambien la app de iOS; hasta que tenga sus Universal Links, alli la
 * ida es la del navegador, como antes.
 */
const idaPorLaApp = () =>
  esLaAppDeLasTiendas() && /android/i.test(navigator.userAgent);

/** Guarda un secreto de la ida a Google. Lanza si no hay almacenamiento. */
function guardaElSecreto(clave, valor) {
  if (!idaPorLaApp()) {
    sessionStorage.setItem(clave, valor);
    return;
  }
  globalThis.localStorage.setItem(
    clave,
    JSON.stringify({ valor, hasta: Date.now() + VIDA_EN_LA_APP_MS }),
  );
}

/**
 * El secreto guardado, una sola vez: se borra al leerlo, valga o no. Null si no
 * hay, si caduco, si esta roto o si no hay almacenamiento.
 *
 * Dentro de la app (`soloSiEs`): se borra solo si es ESE valor, o si ya no vale
 * (caducado, roto). Una vuelta que no cuadra deja intacto lo guardado: alli el
 * boton vuelve a servir tras cancelar, asi que puede haber un intento nuevo en
 * marcha cuando llega la vuelta de uno viejo, y cualquier enlace a la direccion
 * de la app llega a esta pagina. En el navegador, como siempre: se gasta.
 * @param {string} clave
 * @param {{soloSiEs?: string}} [opciones]
 * @returns {string|null}
 */
function recogeElSecreto(clave, { soloSiEs } = {}) {
  try {
    if (!idaPorLaApp()) {
      const valor = sessionStorage.getItem(clave);
      sessionStorage.removeItem(clave);
      return valor;
    }
    const crudo = globalThis.localStorage.getItem(clave);
    let valor = null;
    try {
      const guardado = JSON.parse(crudo);
      if (
        typeof guardado?.valor === 'string' &&
        typeof guardado.hasta === 'number' &&
        Date.now() <= guardado.hasta
      )
        valor = guardado.valor;
    } catch {
      // Roto: no vale, y se borra abajo
    }
    const esDeOtroIntento =
      valor !== null && soloSiEs !== undefined && valor !== soloSiEs;
    if (!esDeOtroIntento) globalThis.localStorage.removeItem(clave);
    return valor;
  } catch {
    return null;
  }
}

/**
 * Generate a cryptographically secure random nonce.
 * @returns {string} A 32-character hex string.
 */
function generateNonce() {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return Array.from(array, (b) => b.toString(16).padStart(2, '0')).join('');
}

// La página a la que volver tras entrar con Google (BE #753): sin esto, el
// enlace de confirmar el cambio de correo abierto sin sesión se perdía, porque la vuelta
// de Google va al panel. Solo esas páginas: cualquier otra ruta sería una redirección
// abierta guardada a la espera
const VUELTA_KEY = 'google_oauth_vuelta';
// La cuenta de la página de la que venía (FE #1064, R7): si entra otra, a su panel
const VUELTA_CUENTA_KEY = 'google_oauth_vuelta_cuenta';
const VUELTAS_PERMITIDAS = ['/confirm-email-change'];

const esVueltaPermitida = (ruta) =>
  typeof ruta === 'string' &&
  VUELTAS_PERMITIDAS.some(
    (base) => ruta === base || ruta.startsWith(`${base}?`),
  );

/**
 * Guarda a dónde volver tras Google, si es una página permitida. Va en sessionStorage:
 * dura lo que la ida y vuelta, en esa pestaña.
 * @param {{pathname?: string, search?: string}|undefined} from La ruta de la que vino
 */
export function guardaLaVueltaDeGoogle(from) {
  const ruta = from?.pathname ? `${from.pathname}${from.search || ''}` : null;
  try {
    // Guardar sustituye: ni la ruta ni la cuenta de antes se quedan
    sessionStorage.removeItem(VUELTA_CUENTA_KEY);
    if (!esVueltaPermitida(ruta)) {
      sessionStorage.removeItem(VUELTA_KEY);
      return;
    }
    sessionStorage.removeItem(VUELTA_KEY);
    // La cuenta antes que la ruta: si escribirla falla, no queda una ruta sin su cuenta
    // que valdría para cualquiera (revisión, FE #1064)
    if (from?.cuenta != null)
      sessionStorage.setItem(VUELTA_CUENTA_KEY, String(from.cuenta));
    sessionStorage.setItem(VUELTA_KEY, ruta);
  } catch {
    // Sin almacenamiento, se vuelve al panel como siempre
  }
}

/**
 * La vuelta guardada y la cuenta que la apuntó (o `null` si no apuntó ninguna), una sola
 * vez: se borran al leerlas. Null si no hay vuelta o no vale (FE #1064, R7).
 * @returns {{ruta: string, cuenta: string|null}|null}
 */
export function recogeLaVueltaDeGoogleConSuCuenta() {
  let cuenta;
  try {
    cuenta = sessionStorage.getItem(VUELTA_CUENTA_KEY);
    sessionStorage.removeItem(VUELTA_CUENTA_KEY);
  } catch {
    // Sin saber de quién era, la vuelta no vale para nadie: se descarta (revisión)
    recogeLaVueltaDeGoogle();
    return null;
  }
  const ruta = recogeLaVueltaDeGoogle();
  return ruta ? { ruta, cuenta } : null;
}

/**
 * La vuelta guardada, una sola vez: se borra al leerla. Null si no hay o no vale.
 * @returns {string|null}
 */

export function recogeLaVueltaDeGoogle() {
  let ruta;
  try {
    ruta = sessionStorage.getItem(VUELTA_KEY);
    sessionStorage.removeItem(VUELTA_KEY);
  } catch {
    return null;
  }
  return esVueltaPermitida(ruta) ? ruta : null;
}

// PKCE (RFC 7636, fase 3): el código que devuelve Google solo lo canjea quien guarda
// este verifier, que nunca sale de este navegador (la pestaña, o la app de las
// tiendas) salvo en el canje. Un código robado (en
// el historial, en un Referer, en un log) no sirve sin él
// deepcode ignore HardcodedNonCryptoSecret: nombre de la clave, no un secreto
const VERIFIER_KEY = 'google_oauth_code_verifier';
const FORMA_DEL_VERIFIER = /^[A-Za-z0-9\-._~]{43,128}$/;

const enBase64Url = (bytes) =>
  btoa(String.fromCodePoint(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');

/**
 * 48 bytes aleatorios en base64url: 64 caracteres, todos del alfabeto del RFC 7636.
 * @returns {string}
 */
function generaElVerificador() {
  const bytes = new Uint8Array(48);
  crypto.getRandomValues(bytes);
  return enBase64Url(bytes);
}

/**
 * El reto S256: base64url(SHA-256(verifier)), sin relleno.
 * @param {string} verifier
 * @returns {Promise<string>}
 */
async function retoDelVerificador(verifier) {
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier),
  );
  return enBase64Url(new Uint8Array(hash));
}

/**
 * El verifier de la ida a Google, una sola vez: se borra al leerlo, valga o no
 * (salvo `conservar`: la vuelta era de otro intento, dentro de la app).
 * Null si no hay (la vuelta llegó a otra pestaña, o se vació el almacenamiento) o si
 * no tiene la forma del RFC 7636.
 * @returns {string|null}
 */
export function recogeElVerificadorDeGoogle({ conservar = false } = {}) {
  // La vuelta no era la del intento guardado (solo pasa dentro de la app): su
  // verifier se queda para la vuelta que si lo sea
  if (conservar) return null;
  const verifier = recogeElSecreto(VERIFIER_KEY);
  return typeof verifier === 'string' && FORMA_DEL_VERIFIER.test(verifier)
    ? verifier
    : null;
}

/**
 * Build Google OAuth 2.0 authorization URL with CSRF-safe state and PKCE (S256).
 * @param {'login'|'link'} flow - The OAuth flow type. 'login' for sign-in/register, 'link' for account linking.
 * @returns {Promise<string>} The full Google OAuth authorization URL.
 */
export async function buildGoogleOAuthUrl(flow = 'login') {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const redirectUri = import.meta.env.VITE_GOOGLE_REDIRECT_URI;

  if (!clientId) {
    throw new Error(
      'VITE_GOOGLE_CLIENT_ID environment variable is not configured',
    );
  }
  if (!redirectUri) {
    throw new Error(
      'VITE_GOOGLE_REDIRECT_URI environment variable is not configured',
    );
  }

  const verifier = generaElVerificador();
  const codeChallenge = await retoDelVerificador(verifier);
  const enLaApp = idaPorLaApp();
  const nonce = enLaApp
    ? `${generateNonce()}${MARCA_DE_LA_APP}`
    : generateNonce();
  // Antes de guardar nada: si la direccion configurada no es una URL, esto lanza
  // y no queda un verifier huerfano
  const vuelta = enLaApp ? vueltaDeLaApp(redirectUri) : redirectUri;
  guardaElSecreto(OAUTH_STATE_KEY, nonce);
  guardaElSecreto(VERIFIER_KEY, verifier);

  const state = `${flow}:${nonce}`;

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: vuelta,
    response_type: 'code',
    scope: 'openid email profile',
    // Sin `access_type: 'offline'`: el backend no usa el refresh token de Google. Y
    // elegir cuenta en vez de forzar el consentimiento cada vez
    prompt: 'select_account',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

/**
 * Parse and verify the OAuth state parameter against stored nonce.
 * @param {string} state - The state parameter from the OAuth callback.
 * @returns {{ flow: string, valid: boolean, deLaApp: boolean, conservaLaIda?: boolean }}
 *   The parsed flow, whether the nonce is valid, whether the trip started in the
 *   store app (ADR-014; its return may land in the browser, which holds no
 *   nonce), and whether another attempt is still stored (inside the app only).
 */
export function verifyOAuthState(state) {
  // Dentro de la app, una vuelta sin state que comparar tampoco gasta el intento
  // que haya en marcha
  if (!state) {
    return {
      flow: 'login',
      valid: false,
      deLaApp: false,
      conservaLaIda: idaPorLaApp(),
    };
  }

  const separatorIndex = state.indexOf(':');
  if (separatorIndex === -1) {
    // Legacy state without nonce (just flow name) — treat as invalid
    return {
      flow: state,
      valid: false,
      deLaApp: false,
      conservaLaIda: idaPorLaApp(),
    };
  }

  const flow = state.substring(0, separatorIndex);
  const nonce = state.substring(separatorIndex + 1);

  const storedNonce = recogeElSecreto(OAUTH_STATE_KEY, { soloSiEs: nonce });
  const valid = Boolean(storedNonce && storedNonce === nonce);

  return {
    flow,
    valid,
    deLaApp: NONCE_DE_LA_APP.test(nonce),
    // Dentro de la app, otro intento sigue guardado: que no se gaste su verifier
    // (solo alli: en el navegador lo guardado ya se gasto al leerlo)
    conservaLaIda: idaPorLaApp() && Boolean(storedNonce) && !valid,
  };
}
