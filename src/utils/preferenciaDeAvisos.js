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
 * - «Ahora no» en la tarjeta de Actividad o en la pantalla al abrir la app
 *   (ADR-019): esconde las dos 30 días. Un «Continuar» que el sistema no
 *   contestó esconde la pantalla 7 días.
 * - La elección: sin elección (encendidos por defecto, Agustín 5 dic 2026),
 *   'activados' (pulsó Activar) o 'apagados' (los apagó en el perfil). Solo
 *   'apagados' los apaga para esa cuenta en este móvil.
 *
 * La elección también se guarda en memoria para esta carga: si el
 * almacenamiento falla, lo elegido sigue valiendo hasta recargar (CodeRabbit
 * #7). Se borra al eliminar la cuenta.
 */

/** @type {Map<string, 'activados'|'apagados'>} */
const enMemoria = new Map();

/** Cuánto esconde «Ahora no» la tarjeta. */
export const DIAS_DE_AHORA_NO = 30;

const PREFIJO_AHORA_NO = 'comebackgolf-avisos-ahora-no:';
const PREFIJO_SIN_RESPUESTA = 'comebackgolf-avisos-sin-respuesta:';

/**
 * Cuánto espera la pantalla al abrir tras un «Continuar» que el sistema no
 * contestó (el plugin falla, o en Android 13+ se cierra la pregunta sin
 * elegir): sin esto saldría en cada arranque (revisión de seguridad, 8 dic
 * 2026). Aparte del «Ahora no», que son 30.
 */
export const DIAS_TRAS_UNA_PREGUNTA_SIN_RESPUESTA = 7;
const PREFIJO_ELECCION = 'comebackgolf-avisos:';
const ELECCIONES = new Set(['activados', 'apagados']);

// El «Ahora no» de cada cuenta también en memoria para esta carga: si el
// almacenamiento falla, la tarjeta y la pantalla al abrir no vuelven a salir
// hasta recargar (CodeRabbit), como la elección
/** @type {Map<string, number>} */
const ahoraNoEnMemoria = new Map();
const DIA_MS = 24 * 60 * 60 * 1000;

/** «Ahora no»: se apunta cuándo, para esa cuenta. */
export const aplazaLaTarjeta = (cuenta, ahora = Date.now()) => {
  const clave = claveDeLaCuenta(PREFIJO_AHORA_NO, cuenta);
  if (clave) ahoraNoEnMemoria.set(clave, ahora);
  aplazaPorCuenta(PREFIJO_AHORA_NO, cuenta, ahora);
};

export const laTarjetaEstaAplazada = (cuenta, ahora = Date.now()) => {
  const cuando = ahoraNoEnMemoria.get(
    claveDeLaCuenta(PREFIJO_AHORA_NO, cuenta) ?? '',
  );
  if (
    cuando != null &&
    cuando <= ahora &&
    ahora - cuando < DIAS_DE_AHORA_NO * DIA_MS
  )
    return true;
  return sigueAplazado(PREFIJO_AHORA_NO, cuenta, DIAS_DE_AHORA_NO, ahora);
};

/** «Continuar» sin respuesta del sistema: se apunta cuándo, para esa cuenta. */
export const aplazaTrasUnaPreguntaSinRespuesta = (cuenta, ahora = Date.now()) =>
  aplazaPorCuenta(PREFIJO_SIN_RESPUESTA, cuenta, ahora);

export const laPreguntaSinRespuestaEstaAplazada = (
  cuenta,
  ahora = Date.now(),
) =>
  sigueAplazado(
    PREFIJO_SIN_RESPUESTA,
    cuenta,
    DIAS_TRAS_UNA_PREGUNTA_SIN_RESPUESTA,
    ahora,
  );

/**
 * @param {string|null|undefined} cuenta
 * @returns {'activados'|'apagados'|null}
 */
export const eleccionDeAvisos = (cuenta) => {
  const clave = claveDeLaCuenta(PREFIJO_ELECCION, cuenta);
  if (!clave) return null;
  if (enMemoria.has(clave)) return enMemoria.get(clave) ?? null;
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
 * Lo guarda en memoria y, si se puede, en el móvil.
 * @param {string|null|undefined} cuenta
 * @param {'activados'|'apagados'} eleccion
 */
export const apuntaLaEleccion = (cuenta, eleccion) => {
  const clave = claveDeLaCuenta(PREFIJO_ELECCION, cuenta);
  if (!clave || !ELECCIONES.has(eleccion)) return;
  enMemoria.set(clave, eleccion);
  try {
    globalThis.localStorage.setItem(clave, eleccion);
  } catch {
    // Sin almacenamiento: vale para esta carga, por la memoria
  }
};

/**
 * Si los avisos de esta cuenta están encendidos en este móvil por lo que
 * eligió: todo menos 'apagados' (encendidos por defecto).
 * @param {string|null|undefined} cuenta
 */
export const avisosEncendidosPara = (cuenta) =>
  Boolean(cuenta) && eleccionDeAvisos(cuenta) !== 'apagados';

/** Solo para las pruebas: la memoria vive en el módulo. */
export const olvidaLaMemoriaDeLasElecciones = () => {
  enMemoria.clear();
  ahoraNoEnMemoria.clear();
};

/** Al eliminar la cuenta: su elección, su «Ahora no» y sus 7 días (B5). */
export const olvidaLosAvisosDeLaCuenta = (cuenta) => {
  const clave = claveDeLaCuenta(PREFIJO_ELECCION, cuenta);
  if (clave) enMemoria.delete(clave);
  const claveAhoraNo = claveDeLaCuenta(PREFIJO_AHORA_NO, cuenta);
  if (claveAhoraNo) ahoraNoEnMemoria.delete(claveAhoraNo);
  borraPorCuenta(PREFIJO_ELECCION, cuenta);
  borraPorCuenta(PREFIJO_AHORA_NO, cuenta);
  borraPorCuenta(PREFIJO_SIN_RESPUESTA, cuenta);
};
