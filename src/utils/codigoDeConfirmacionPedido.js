/**
 * Cuándo se pidió el código del correo para confirmar que es el dueño (ADR-061),
 * por cuenta: al cerrar la ventana y abrirla otra vez en sus 10 minutos, va
 * directa al campo del código, con lo que quede de espera para reenviarlo. En
 * sessionStorage (solo esa pestaña) y nunca el código, solo la hora. Se olvida al
 * gastarlo. Si el almacenamiento no está o lanza, no se recuerda: nada más.
 */

/** Lo que vale el código según la API. */
export const VIDA_DEL_CODIGO_MS = 10 * 60 * 1000;

const PREFIJO = 'cbg.codigoDeConfirmacionPedido.';

const clave = (idCuenta) => `${PREFIJO}${idCuenta}`;

/**
 * @param {string|undefined|null} idCuenta
 * @param {number} [ahora]
 */
export const apuntaElCodigoPedido = (idCuenta, ahora = Date.now()) => {
  if (!idCuenta) return;
  try {
    globalThis.sessionStorage.setItem(clave(idCuenta), String(ahora));
  } catch {
    // Sin almacenamiento: no se recuerda
  }
};

/** @param {string|undefined|null} idCuenta */
export const olvidaElCodigoPedido = (idCuenta) => {
  if (!idCuenta) return;
  try {
    globalThis.sessionStorage.removeItem(clave(idCuenta));
  } catch {
    // Sin almacenamiento: no había nada
  }
};

/**
 * @param {string|undefined|null} idCuenta
 * @param {number} [ahora]
 * @returns {number|null} Los milisegundos desde que se pidió, o null si no hay uno
 *   que siga valiendo
 */
export const haceCuantoSePidioElCodigo = (idCuenta, ahora = Date.now()) => {
  if (!idCuenta) return null;
  let guardado;
  try {
    guardado = globalThis.sessionStorage.getItem(clave(idCuenta));
  } catch {
    return null;
  }
  if (guardado === null) return null;
  const cuando = Number(guardado);
  const hace = ahora - cuando;
  if (!Number.isFinite(cuando) || hace < 0 || hace >= VIDA_DEL_CODIGO_MS) {
    olvidaElCodigoPedido(idCuenta);
    return null;
  }
  return hace;
};
