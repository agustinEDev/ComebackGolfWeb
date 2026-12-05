import {
  aplazaPorCuenta,
  borraPorCuenta,
  claveDeLaCuenta,
  sigueAplazado,
} from './aplazamientoPorCuenta';

/**
 * Lo que este móvil recuerda de los avisos, POR CUENTA (web ADR-018; Agustín,
 * 5 dic 2026). Otra cuenta en el mismo móvil tiene lo suyo, y cerrar sesión no
 * lo borra.
 *
 * - «Ahora no» en la tarjeta de Actividad: la esconde 30 días.
 * - La elección: 'activados' (pulsó Activar y el token se guardó) o
 *   'apagados' (los apagó en el perfil). Sin elección, la cuenta no ha dicho
 *   nada en este móvil: el token no se manda solo al abrir, aunque el sistema
 *   ya tenga el permiso concedido por otra cuenta.
 */

/** Cuánto esconde «Ahora no» la tarjeta. */
export const DIAS_DE_AHORA_NO = 30;

const PREFIJO_AHORA_NO = 'comebackgolf-avisos-ahora-no:';
const PREFIJO_ELECCION = 'comebackgolf-avisos:';
const ELECCIONES = new Set(['activados', 'apagados']);

/** «Ahora no»: se apunta cuándo, para esa cuenta. */
export const aplazaLaTarjeta = (cuenta, ahora = Date.now()) =>
  aplazaPorCuenta(PREFIJO_AHORA_NO, cuenta, ahora);

export const laTarjetaEstaAplazada = (cuenta, ahora = Date.now()) =>
  sigueAplazado(PREFIJO_AHORA_NO, cuenta, DIAS_DE_AHORA_NO, ahora);

/**
 * @param {string|null|undefined} cuenta
 * @returns {'activados'|'apagados'|null}
 */
export const eleccionDeAvisos = (cuenta) => {
  const clave = claveDeLaCuenta(PREFIJO_ELECCION, cuenta);
  if (!clave) return null;
  try {
    const valor = globalThis.localStorage.getItem(clave);
    return ELECCIONES.has(valor)
      ? /** @type {'activados'|'apagados'} */ (valor)
      : null;
  } catch {
    return null;
  }
};

/**
 * @param {string|null|undefined} cuenta
 * @param {'activados'|'apagados'} eleccion
 */
export const apuntaLaEleccion = (cuenta, eleccion) => {
  const clave = claveDeLaCuenta(PREFIJO_ELECCION, cuenta);
  if (!clave || !ELECCIONES.has(eleccion)) return;
  try {
    globalThis.localStorage.setItem(clave, eleccion);
  } catch {
    // Sin almacenamiento: no se recordará
  }
};

/** Al eliminar la cuenta: su elección y su «Ahora no» (B5). */
export const olvidaLosAvisosDeLaCuenta = (cuenta) => {
  borraPorCuenta(PREFIJO_ELECCION, cuenta);
  borraPorCuenta(PREFIJO_AHORA_NO, cuenta);
};
