/**
 * «Más tarde» / «Ahora no» de una cuenta en este móvil: la clave lleva el id
 * de la cuenta, así otra cuenta del mismo móvil tiene lo suyo, y no se borra
 * al cerrar sesión (web ADR-018). Sin cuenta no se guarda ni se lee nada.
 */

const DIA_MS = 24 * 60 * 60 * 1000;

/** @returns {string|null} */
export const claveDeLaCuenta = (prefijo, cuenta) =>
  typeof cuenta === 'string' && cuenta !== '' ? `${prefijo}${cuenta}` : null;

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
