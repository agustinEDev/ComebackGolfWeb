/* global crypto */
import { esLaAppDeLasTiendas } from './standalone';

/**
 * Lo que comparten las idas a Google y a Apple: dónde se guardan sus secretos
 * mientras se está fuera y cómo se recogen a la vuelta (ADR-014, ADR-016).
 *
 * Dentro de la app de las tiendas (ADR-014), el proveedor se abre en el
 * navegador del sistema y la vuelta entra en la app por su App Link. Mientras,
 * Android puede cerrar la app: `sessionStorage` moriria con ella y la vuelta
 * fallaria siempre en los telefonos justos de memoria. Alli los secretos van en
 * `localStorage`, con diez minutos de vida y de un solo uso. En el navegador,
 * como siempre: en la pestaña. Lo caducado se borra al leerlo o al salir otra
 * vez, que lo pisa.
 */
const VIDA_EN_LA_APP_MS = 10 * 60 * 1000;

/**
 * La marca que lleva el nonce del state de una ida hecha desde la app: si su
 * vuelta acaba en el navegador, la pagina de vuelta la reconoce y la devuelve a
 * la app. No autoriza nada: el nonce sigue teniendo que ser el guardado
 */
export const MARCA_DE_LA_APP = '.app';

/** El nonce del state de una ida hecha desde la app: 32 hex y la marca. */
export const NONCE_DE_LA_APP = /^[a-f0-9]{32}\.app$/;

/**
 * Si la ida es la de la app de las tiendas: la de ANDROID, que es la que tiene
 * hoy el App Link y el boton de vuelta (`intent:`). La marca del userAgent la
 * lleva tambien la app de iOS; alli Google va como en el navegador (ADR-015) y
 * Apple, por su hoja nativa (ADR-016).
 */
export const idaPorLaApp = () =>
  esLaAppDeLasTiendas() && /android/i.test(navigator.userAgent);

/** Guarda un secreto de la ida. Lanza si no hay almacenamiento. */
export function guardaElSecreto(clave, valor) {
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
export function recogeElSecreto(clave, { soloSiEs } = {}) {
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
 * 16 bytes aleatorios en hexadecimal: el nonce del state.
 * @returns {string} 32 caracteres hexadecimales en minúsculas
 */
export function generaElNonceDelState() {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return Array.from(array, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Bytes en base64url sin relleno (RFC 4648 §5): todos sus caracteres son del
 * alfabeto `A-Z a-z 0-9 - _`.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export const enBase64Url = (bytes) =>
  btoa(String.fromCodePoint(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
