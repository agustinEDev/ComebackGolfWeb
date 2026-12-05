/**
 * «Más tarde» / «Ahora no» de una cuenta en este móvil: la clave lleva una
 * huella del id de la cuenta, así otra cuenta del mismo móvil tiene lo suyo, y
 * no se borra al cerrar sesión, solo al eliminar la cuenta (web ADR-018). Sin
 * cuenta no se guarda ni se lee nada.
 */

const DIA_MS = 24 * 60 * 60 * 1000;

/**
 * Una huella corta del id de la cuenta (cyrb53, 53 bits en base 36): la clave
 * no lleva el id en claro (B5, revisión de seguridad). No es un secreto, solo
 * no lo enseña a quien mire el almacenamiento del móvil.
 * @param {string} cuenta
 * @returns {string}
 */
export const huellaDeLaCuenta = (cuenta) => {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < cuenta.length; i += 1) {
    const c = cuenta.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
};

/** @returns {string|null} */
export const claveDeLaCuenta = (prefijo, cuenta) =>
  typeof cuenta === 'string' && cuenta !== ''
    ? `${prefijo}${huellaDeLaCuenta(cuenta)}`
    : null;

/**
 * Borra lo de esa cuenta (al eliminarla). Sin cuenta, nada.
 * @param {string} prefijo
 * @param {string|null|undefined} cuenta
 */
export const borraPorCuenta = (prefijo, cuenta) => {
  const clave = claveDeLaCuenta(prefijo, cuenta);
  if (!clave) return;
  try {
    globalThis.localStorage.removeItem(clave);
  } catch {
    // Sin almacenamiento no hay nada que borrar
  }
};

/**
 * @param {string} prefijo
 * @param {string|null|undefined} cuenta
 * @param {number} [ahora]
 */
export const aplazaPorCuenta = (prefijo, cuenta, ahora = Date.now()) => {
  const clave = claveDeLaCuenta(prefijo, cuenta);
  if (!clave) return;
  try {
    globalThis.localStorage.setItem(clave, String(ahora));
  } catch {
    // Sin almacenamiento: volverá a salir
  }
};

/**
 * Si sigue aplazado. Una fecha que no se lee, o en el futuro (el reloj del
 * móvil cambió), no aplaza: mejor enseñarlo otra vez que no hacerlo nunca.
 * @param {string} prefijo
 * @param {string|null|undefined} cuenta
 * @param {number} dias
 * @param {number} [ahora]
 */
export const sigueAplazado = (prefijo, cuenta, dias, ahora = Date.now()) => {
  const clave = claveDeLaCuenta(prefijo, cuenta);
  if (!clave) return false;
  let cuando;
  try {
    cuando = Number(globalThis.localStorage.getItem(clave));
  } catch {
    return false;
  }
  if (!Number.isFinite(cuando) || cuando <= 0 || cuando > ahora) return false;
  return ahora - cuando < dias * DIA_MS;
};
