/**
 * La vuelta a un enlace de invitación tras entrar o crear la cuenta (W7,
 * ADR-066 del backend): quien abre el enlace sin sesión y pulsa «Crear cuenta»
 * o «Iniciar sesión» (en la página o en la cabecera) deja apuntado el enlace, y
 * al terminar vuelve a `/i/<token>` (login, registro, Google, Apple y completar
 * el perfil). Allí NO entra solo: pulsa «Entrar» o «Pedir entrar» (Agustín,
 * 11 dic 2026); la página gasta lo apuntado al verla con sesión.
 *
 * - En `sessionStorage`: solo esa pestaña, y se pierde al cerrarla.
 * - Caduca a los 30 minutos, y cerrar sesión a propósito lo olvida: en un móvil
 *   compartido, quien entre después no acaba en un enlace ajeno.
 * - Solo un token con la forma de uno: la ruta de vuelta es siempre `/i/<token>`,
 *   propia, sin redirecciones abiertas.
 */
import { esUnTokenDeEnlace } from '../domain/value_objects/InviteLinkToken';

const CLAVE = 'entrada_por_enlace';
export const CADUCIDAD_DE_LA_ENTRADA_MS = 30 * 60 * 1000;

/** La olvida. */
export const olvidaLaEntradaPorEnlace = () => {
  try {
    globalThis.sessionStorage.removeItem(CLAVE);
  } catch {
    // Nada que borrar
  }
};

/**
 * La apunta, sustituyendo a la que hubiera; con un token sin forma, solo borra.
 * @param {{token: string}} entrada
 * @param {number} [ahora]
 */
export const guardaLaEntradaPorEnlace = ({ token }, ahora = Date.now()) => {
  olvidaLaEntradaPorEnlace();
  if (!esUnTokenDeEnlace(token)) return;
  try {
    globalThis.sessionStorage.setItem(
      CLAVE,
      JSON.stringify({ token, hasta: ahora + CADUCIDAD_DE_LA_ENTRADA_MS }),
    );
  } catch {
    // Sin almacenamiento, se vuelve al panel como siempre
  }
};

/**
 * La apuntada, sin gastarla, o null (y se borra) si caducó o no vale.
 * @param {number} [ahora]
 * @returns {{token: string}|null}
 */
export const miraLaEntradaPorEnlace = (ahora = Date.now()) => {
  let crudo;
  try {
    crudo = globalThis.sessionStorage.getItem(CLAVE);
  } catch {
    return null;
  }
  if (crudo === null) return null;
  let entrada = null;
  try {
    entrada = JSON.parse(crudo);
  } catch {
    // Rota: se borra abajo
  }
  const vale =
    entrada !== null &&
    typeof entrada === 'object' &&
    esUnTokenDeEnlace(entrada.token) &&
    typeof entrada.hasta === 'number' &&
    ahora < entrada.hasta;
  if (!vale) {
    olvidaLaEntradaPorEnlace();
    return null;
  }
  return { token: entrada.token };
};

/**
 * La de este token, gastándola; la de otro token se queda donde está.
 * @param {string} token
 * @param {number} [ahora]
 * @returns {{token: string}|null}
 */
export const tomaLaEntradaPorEnlace = (token, ahora = Date.now()) => {
  const entrada = miraLaEntradaPorEnlace(ahora);
  if (entrada === null || entrada.token !== token) return null;
  olvidaLaEntradaPorEnlace();
  return entrada;
};

/**
 * La página a la que volver tras entrar, o null.
 * @param {number} [ahora]
 * @returns {string|null}
 */
export const rutaDeLaEntradaPorEnlace = (ahora = Date.now()) => {
  const entrada = miraLaEntradaPorEnlace(ahora);
  return entrada ? `/i/${entrada.token}` : null;
};
