import { refreshOwnHandicapUseCase } from '../composition';
import { consultaLaSesion } from './sesionCompartida';
import {
  APUNTE_DEL_DIA,
  APUNTE_REFRESCAR,
  HANDICAP_POR_PEDIR,
  generacionDelRefresco,
  hayRecordatorioDeHandicap,
  hayRefrescoPendiente,
  olvidaElApunteAntiguo,
  quitaRecordatorioDeHandicap,
} from './refrescoDeHandicapApuntes';

export { APUNTE_REFRESCAR };

/**
 * El refresco del hándicap al entrar (FE #677).
 *
 * Lo hacía el propio login, esperando a la RFEG antes de contestar
 * (BE #340). Ahora el login lo LANZA y sigue: nadie espera esta promesa,
 * así que una RFEG caída no retiene ninguna pantalla. Se lanza desde el login y
 * no desde el panel porque el login devuelve a la página que se pidió, que no
 * siempre es el panel.
 *
 * El panel solo recoge el resultado para abrir el modal: si llega con el panel
 * montado, por el evento; si no, lo encuentra guardado al abrirse.
 *
 * Desde el 21 dic 2026 también tras entrar con Google o Apple y al abrir la app
 * con la sesión ya abierta, una vez al día (`lanzaElRefrescoAlAbrir`).
 */

export const EVENTO_HANDICAP_POR_PEDIR = 'pedir-handicap';
export const EVENTO_HANDICAP_AL_DIA = 'handicap-al-dia';

// Uno a la vez: el login lo lanza y, un instante después, el panel ve el
// apunte todavía puesto. Sin esto salían dos peticiones a la RFEG. Va con la
// generación en que se lanzó: si entretanto se cerró sesión, es de otra cuenta
let enVuelo = null;
let generacionEnVuelo = null;

const esPermanente = (error) => error?.status >= 400 && error?.status < 500;
// Lo que no cambia en todo el día (el endpoint no está, la petición no vale).
// Un 401, 403 o 429 puede arreglarse en el siguiente arranque o al volver
const noCambiaHoy = (error) => error?.status === 404 || error?.status === 422;

// El día (UTC, el mismo con el que el servidor decide «ya se actualizó hoy») de
// la última respuesta en este dispositivo: al abrir la app se refresca como
// mucho una vez al día, no en cada arranque ni en cada vuelta (21 dic 2026)
const hoy = () => new Date().toISOString().slice(0, 10);
const apuntaElDia = () => {
  try {
    localStorage.setItem(APUNTE_DEL_DIA, hoy());
  } catch {
    // Sin almacenamiento: mañana, o en el próximo arranque, se vuelve a pedir
  }
};
const yaSeRefrescoHoy = () => {
  try {
    return localStorage.getItem(APUNTE_DEL_DIA) === hoy();
  } catch {
    return false;
  }
};

/**
 * Lanza el refresco. No hace falta esperarlo, y nadie debería.
 *
 * @param {Object} [opciones]
 * @param {number|null} [opciones.handicapDeAntes] - El que tenía el usuario al
 *   lanzarlo: solo si cambia merece la pena recargar la sesión, que relanza las
 *   peticiones de la pantalla abierta.
 * @param {boolean} [opciones.alAbrir] - Lanzado al abrir la app con la sesión ya
 *   abierta, sin entrar: el modal solo se pide para quien no tiene hándicap y no
 *   lo descartó, o saldría cada día.
 * @returns {Promise<void>} Resuelve siempre; los fallos se quedan aquí dentro.
 */
export const lanzaElRefrescoDeHandicap = ({
  handicapDeAntes = null,
  alAbrir = false,
} = {}) => {
  const generacion = generacionDelRefresco();
  if (enVuelo && generacionEnVuelo === generacion) return enVuelo;
  const esDeOtraCuenta = () => generacion !== generacionDelRefresco();

  const peticion = refreshOwnHandicapUseCase
    .execute()
    .then(({ needsHandicap, handicap }) => {
      if (esDeOtraCuenta()) return;
      apuntaElDia();
      localStorage.removeItem(APUNTE_REFRESCAR);
      // Lo que quedara pendiente de otro día ya no vale, sea cual sea la respuesta
      localStorage.removeItem(HANDICAP_POR_PEDIR);
      // Al abrir, quien ya tiene uno (fuera de España, o la RFEG no lo da) o
      // dijo «Ahora no» no ve el modal: le queda «Requiere tu atención»
      if (
        needsHandicap &&
        alAbrir &&
        (handicap !== null || hayRecordatorioDeHandicap())
      )
        return;
      if (needsHandicap) {
        localStorage.setItem(HANDICAP_POR_PEDIR, JSON.stringify({ handicap }));
        globalThis.dispatchEvent(
          new globalThis.Event(EVENTO_HANDICAP_POR_PEDIR),
        );
      } else {
        // Ya no hace falta pedirlo: el recordatorio de «Requiere tu atención»
        // sobra, también si el panel está abierto
        quitaRecordatorioDeHandicap();
        globalThis.dispatchEvent(new globalThis.Event(EVENTO_HANDICAP_AL_DIA));
        if (handicap !== (handicapDeAntes ?? null))
          consultaLaSesion({ forzar: true });
      }
    })
    .catch((error) => {
      // Un 4xx no se va a arreglar solo (el endpoint no existe, el usuario ya
      // no): se deja de intentar. Sin respuesta o un 5xx no se sabe nada, así
      // que no se afirma nada y el apunte se queda para reintentar
      if (esPermanente(error) && !esDeOtraCuenta()) {
        if (noCambiaHoy(error)) apuntaElDia();
        localStorage.removeItem(APUNTE_REFRESCAR);
      }
    })
    .finally(() => {
      if (enVuelo === peticion) enVuelo = null;
    });

  enVuelo = peticion;
  generacionEnVuelo = generacion;
  return peticion;
};

/**
 * Al entrar, por cualquier camino (correo, Google, Apple; web y app): el
 * refresco queda apuntado y lo lanza quien corre con sesión, en cualquier ruta
 * (`useRefrescoDelHandicapAlAbrir`), o el panel. Sin almacenamiento, se entra
 * igual. `needs_handicap` era el apunte de una versión anterior.
 */
export const apuntaElRefrescoAlEntrar = () => {
  try {
    localStorage.setItem(APUNTE_REFRESCAR, 'true');
  } catch {
    // Sin sitio donde apuntarlo: el refresco diario al abrir lo cubre
  }
  olvidaElApunteAntiguo();
};

/**
 * Qué refresco toca al abrir o volver a la app: el de entrar si quedó apuntado
 * (`'entrar'`), el del día si aún no hubo respuesta hoy en este dispositivo
 * (`'dia'`), o ninguno (`null`), también sin conexión. El servidor no consulta
 * a la RFEG si ya actualizó el hándicap hoy, pero si la RFEG no lo encuentra
 * vuelve a preguntarle en cada petición: sin el apunte del día saldría una en
 * cada arranque.
 *
 * @returns {'entrar'|'dia'|null}
 */
export const queRefrescoToca = () => {
  if (globalThis.navigator?.onLine === false) return null;
  if (hayRefrescoPendiente()) return 'entrar';
  return yaSeRefrescoHoy() ? null : 'dia';
};

/**
 * Al abrir la app con la sesión ya confirmada, lo que toque
 * (`queRefrescoToca`). Sin conexión no se lanza nada: los apuntes se quedan
 * para el próximo arranque.
 *
 * @param {Object} opciones
 * @param {number|null} opciones.handicapDeAntes - El del usuario confirmado.
 * @returns {Promise<void>} Resuelve siempre, como el de entrar.
 */
export const lanzaElRefrescoAlAbrir = ({ handicapDeAntes }) => {
  const toca = queRefrescoToca();
  if (toca === null) return Promise.resolve();
  return lanzaElRefrescoDeHandicap({
    handicapDeAntes,
    alAbrir: toca === 'dia',
  });
};

/**
 * Lo que dejó pendiente el último refresco, una sola vez.
 *
 * @returns {number|null|undefined} El hándicap guardado cuando hay que pedirlo
 *   (null si no tiene ninguno), o `undefined` si no hay nada que pedir.
 */
export const recogeElHandicapPorPedir = () => {
  const guardado = localStorage.getItem(HANDICAP_POR_PEDIR);
  if (guardado === null) return undefined;
  localStorage.removeItem(HANDICAP_POR_PEDIR);
  try {
    return JSON.parse(guardado).handicap ?? null;
  } catch {
    return null;
  }
};

/** Solo para tests: el estado del módulo sobrevive de un test a otro. */
export const reiniciaElRefrescoDeHandicap = () => {
  enVuelo = null;
  generacionEnVuelo = null;
};
