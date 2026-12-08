/**
 * Cómo fue guardar el token de avisos de cada cuenta en esta carga (web
 * ADR-018): 'enCurso', 'ok' o 'fallo'. El interruptor del perfil solo sale
 * encendido con 'ok', que es lo que es verdad.
 *
 * Vive aquí, sin React, para que lo olvide cualquier cierre de sesión por el
 * registro de limpiezas (`composition/limpiezaAlCerrarLaSesion`): la API quita
 * el token al cerrar sesión, así que un 'ok' de antes ya no vale al volver a
 * entrar en la misma carga. Lo elegido en el móvil (`utils/preferenciaDeAvisos`)
 * no se toca.
 */

const registros = new Map();
const oyentes = new Set();
let version = 0;

const avisa = () => {
  version += 1;
  oyentes.forEach((oyente) => oyente());
};

/** @returns {'enCurso'|'ok'|'fallo'|null} */
export const registroDeAvisos = (cuenta) =>
  cuenta ? (registros.get(cuenta) ?? null) : null;

/**
 * @param {string|null} cuenta
 * @param {'enCurso'|'ok'|'fallo'|null} estado null lo quita
 */
export const ponRegistroDeAvisos = (cuenta, estado) => {
  if (!cuenta) return;
  if (estado === null) registros.delete(cuenta);
  else registros.set(cuenta, estado);
  avisa();
};

export const suscribeALosRegistrosDeAvisos = (oyente) => {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
};

/** Para `useSyncExternalStore`: cambia con cada registro. */
export const versionDeLosRegistrosDeAvisos = () => version;

/**
 * Algo de los avisos cambió fuera de un registro (un «Ahora no»): los que
 * escuchan se vuelven a pintar y releen el permiso (web ADR-019).
 */
export const avisaDeUnCambioEnLosAvisos = () => avisa();

/** Cualquier cierre de sesión. */
export const olvidaLosRegistrosDeAvisos = () => {
  registros.clear();
  avisa();
};
