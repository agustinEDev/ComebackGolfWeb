/**
 * La entrada por un enlace de invitación que quedó a medias (W7, ADR-066 del
 * backend): quien abre el enlace sin sesión y pulsa «Crear cuenta», «Iniciar
 * sesión» o elige su hueco lo deja apuntado, y al volver con sesión la página
 * del enlace completa la entrada sola.
 *
 * - En `sessionStorage`: solo esa pestaña, y se pierde al cerrarla.
 * - Caduca a los 30 minutos: en un móvil compartido, quien entre mucho después
 *   en esa pestaña no acaba dentro de un torneo ajeno.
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
 * @param {{token: string, participantId?: string|null}} entrada
 * @param {number} [ahora]
 */
export const guardaLaEntradaPorEnlace = (
  { token, participantId = null },
  ahora = Date.now(),
) => {
  olvidaLaEntradaPorEnlace();
  if (!esUnTokenDeEnlace(token)) return;
  try {
    globalThis.sessionStorage.setItem(
      CLAVE,
      JSON.stringify({
        token,
        participantId:
          typeof participantId === 'string' && participantId
            ? participantId
            : null,
        hasta: ahora + CADUCIDAD_DE_LA_ENTRADA_MS,
      }),
    );
  } catch {
    // Sin almacenamiento, quien vuelva pulsa «Entrar» a mano
  }
};

/**
 * La apuntada, sin gastarla, o null (y se borra) si caducó o no vale.
 * @param {number} [ahora]
 * @returns {{token: string, participantId: string|null}|null}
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
    (entrada.participantId === null ||
      typeof entrada.participantId === 'string') &&
    typeof entrada.hasta === 'number' &&
    ahora < entrada.hasta;
  if (!vale) {
    olvidaLaEntradaPorEnlace();
    return null;
  }
  return { token: entrada.token, participantId: entrada.participantId };
};

/**
 * La de este token, gastándola; la de otro token se queda donde está.
 * @param {string} token
 * @param {number} [ahora]
 * @returns {{token: string, participantId: string|null}|null}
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
