import {
  esRutaPublica,
  sePuedeEstarConTerminosPendientes,
} from './rutasPublicas';

/**
 * Cuándo sale, al abrir la app, la pantalla que explica los avisos y lanza la
 * pregunta del sistema (web ADR-019, sobre ADR-018; Agustín, 8 dic 2026,
 * opción B). Quien actualizaba la app no veía nunca la pregunta: solo salía al
 * pulsar «Activar» en Actividad o en el perfil.
 */

// Entrar, volver de un proveedor, verificar, restablecer y los enlaces de un
// solo uso: sin distinguir mayúsculas, como el router (`utils/rutaDeUnAviso`)
const DE_ENTRAR_O_DE_UN_SOLO_USO =
  /^\/(auth|login|register|forgot-password|reset-password|verify-email|confirm-email-change|delete-account|accept-terms)(\/|$)/i;

// La anotación: inmersiva, y se juega en el campo
const DE_LA_ANOTACION = /\/scoring\/?$/i;

/**
 * Si en esta ruta se puede tapar la pantalla con la pregunta. En las demás se
 * espera a que el usuario llegue a una que sí.
 * @param {string} ruta
 */
export const rutaDondeSePuedePreguntar = (ruta) =>
  !esRutaPublica(ruta) &&
  !sePuedeEstarConTerminosPendientes(ruta) &&
  !DE_ENTRAR_O_DE_UN_SOLO_USO.test(ruta) &&
  !DE_LA_ANOTACION.test(ruta);

/**
 * @param {{
 *   disponible: boolean,
 *   cuenta: string|null,
 *   confirmada: boolean,
 *   permiso: 'concedido'|'denegado'|'sin_preguntar'|null,
 *   eleccion: 'activados'|'apagados'|null,
 *   aplazada: boolean,
 *   yaPreguntada: boolean,
 *   ruta: string,
 * }} p
 * @returns {boolean}
 */
export const debePreguntarAlAbrir = ({
  disponible,
  cuenta,
  confirmada,
  permiso,
  eleccion,
  aplazada,
  yaPreguntada,
  ruta,
}) =>
  disponible &&
  Boolean(cuenta) &&
  confirmada &&
  permiso === 'sin_preguntar' &&
  eleccion !== 'apagados' &&
  !aplazada &&
  !yaPreguntada &&
  rutaDondeSePuedePreguntar(ruta);
