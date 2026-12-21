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
 *
 * Lo mismo para lo compartido por WhatsApp (`tipo: 'c'`, ADR-069 del backend): quien
 * pulsa «Iniciar sesión» o «Crear cuenta» en `/c/<ref>` vuelve allí, con su forma
 * de referencia y la misma caducidad. Sin tipo, un enlace de invitación (`'i'`).
 */
import { esUnTokenDeEnlace } from '../domain/value_objects/InviteLinkToken';
import { esUnTokenDeCompartido } from '../domain/value_objects/CompartidoToken';

const CLAVE = 'entrada_por_enlace';
const CADUCIDAD_DE_LA_ENTRADA_MS = 30 * 60 * 1000;
// La forma de cada tipo: `i`, un enlace de invitación; `c`, lo compartido
const FORMA_SEGUN_EL_TIPO = { i: esUnTokenDeEnlace, c: esUnTokenDeCompartido };
const vale = (token, tipo) =>
  Object.hasOwn(FORMA_SEGUN_EL_TIPO, tipo) && FORMA_SEGUN_EL_TIPO[tipo](token);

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
 * @param {{token: string, tipo?: 'i'|'c'}} entrada
 * @param {number} [ahora]
 */
export const guardaLaEntradaPorEnlace = (
  { token, tipo = 'i' },
  ahora = Date.now(),
) => {
  olvidaLaEntradaPorEnlace();
  if (!vale(token, tipo)) return;
  // La de un enlace, como siempre (solo el token); la de lo compartido, con su tipo
  const hasta = ahora + CADUCIDAD_DE_LA_ENTRADA_MS;
  try {
    globalThis.sessionStorage.setItem(
      CLAVE,
      JSON.stringify(tipo === 'i' ? { token, hasta } : { token, tipo, hasta }),
    );
  } catch {
    // Sin almacenamiento, se vuelve al panel como siempre
  }
};

/**
 * La apuntada, sin gastarla, o null (y se borra) si caducó o no vale.
 * @param {number} [ahora]
 * @returns {{token: string, tipo?: 'c'}|null}
 */
const miraLaEntradaPorEnlace = (ahora = Date.now()) => {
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
  const tipo = entrada?.tipo ?? 'i';
  const sirve =
    entrada !== null &&
    typeof entrada === 'object' &&
    vale(entrada.token, tipo) &&
    typeof entrada.hasta === 'number' &&
    ahora < entrada.hasta;
  if (!sirve) {
    olvidaLaEntradaPorEnlace();
    return null;
  }
  return tipo === 'i'
    ? { token: entrada.token }
    : { token: entrada.token, tipo };
};

/**
 * La de este token y tipo, gastándola; otra se queda donde está.
 * @param {string} token
 * @param {number} [ahora]
 * @param {'i'|'c'} [tipo]
 * @returns {{token: string, tipo?: 'c'}|null}
 */
export const tomaLaEntradaPorEnlace = (
  token,
  ahora = Date.now(),
  tipo = 'i',
) => {
  const entrada = miraLaEntradaPorEnlace(ahora);
  if (entrada === null || entrada.token !== token) return null;
  if ((entrada.tipo ?? 'i') !== tipo) return null;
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
  return entrada ? `/${entrada.tipo ?? 'i'}/${entrada.token}` : null;
};
