import { refreshOwnHandicapUseCase } from '../composition';
import { consultaLaSesion } from './sesionCompartida';
import { idAleatorio } from '../utils/idAleatorio';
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

// Un 429 no: es «ahora no», y borrar el apunte perdería el modal del login
const esPermanente = (error) =>
  error?.status >= 400 && error?.status < 500 && error?.status !== 429;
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

// Tras un fallo (sin respuesta, 5xx, 401, 403, 429) no se reintenta en cada
// vuelta a la app: se espera esto
export const ESPERA_TRAS_UN_FALLO_MS = 30 * 60 * 1000;
const APUNTE_DEL_FALLO = 'handicap_refresco_fallo_el';
// Lo que vale el «en curso» de otra pestaña: si se cerró a medias, no bloquea
export const VIGENCIA_DEL_EN_CURSO_MS = 60 * 1000;
const APUNTE_EN_CURSO = 'handicap_refresco_en_curso';

const apunta = (clave, valor) => {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    // Sin almacenamiento: sin esperas, lo de siempre
  }
};
const olvida = (clave, siVale) => {
  try {
    if (siVale === undefined || localStorage.getItem(clave) === siVale)
      localStorage.removeItem(clave);
  } catch {
    // Sin almacenamiento no hay nada que olvidar
  }
};
const haceMenosDe = (clave, ms) => {
  try {
    // La hora va delante (`<hora>:<token>` en el «en curso»)
    const desde = Number.parseInt(localStorage.getItem(clave) ?? '', 10);
    return desde > 0 && Date.now() - desde < ms;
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
 * @param {boolean|null} [opciones.avisoDeAntes] - Si tenía pendiente confirmar su
 *   ficha de la RFEG al lanzarlo (23 dic 2026): si la respuesta dice otra cosa, se
 *   relee la sesión, que es de donde el panel pinta el aviso. null, no se sabe.
 * @param {boolean} [opciones.alAbrir] - Lanzado al abrir la app con la sesión ya
 *   abierta, sin entrar: el modal solo se pide para quien no tiene hándicap y no
 *   lo descartó, o saldría cada día.
 * @returns {Promise<void>} Resuelve siempre; los fallos se quedan aquí dentro.
 */
export const lanzaElRefrescoDeHandicap = ({
  handicapDeAntes = null,
  avisoDeAntes = null,
  alAbrir = false,
} = {}) => {
  const generacion = generacionDelRefresco();
  if (enVuelo && generacionEnVuelo === generacion) return enVuelo;
  const esDeOtraCuenta = () => generacion !== generacionDelRefresco();
  // Para las demás pestañas: esta ya está preguntando
  // Con la hora legible y un token de esta petición: al acabar, una no borra
  // la marca de otra que empezó en el mismo milisegundo (CodeRabbit)
  const enCurso = `${Date.now()}:${idAleatorio()}`;
  apunta(APUNTE_EN_CURSO, enCurso);

  const peticion = refreshOwnHandicapUseCase
    .execute()
    .then(({ needsHandicap, handicap, rfegRecordPending = null }) => {
      if (esDeOtraCuenta()) return;
      apuntaElDia();
      olvida(APUNTE_DEL_FALLO);
      localStorage.removeItem(APUNTE_REFRESCAR);
      // El aviso de la ficha ha cambiado (la RFEG ya no le encuentra, o vuelve a
      // encontrarle): la fila de «Requiere tu atención» sale del usuario
      const cambiaElAviso =
        typeof rfegRecordPending === 'boolean' &&
        typeof avisoDeAntes === 'boolean' &&
        rfegRecordPending !== avisoDeAntes;
      if (cambiaElAviso) consultaLaSesion({ forzar: true });
      // Al abrir, quien ya tiene uno (fuera de España, o la RFEG no lo da) o
      // dijo «Ahora no» no ve el modal: le queda «Requiere tu atención». Lo que
      // dejara pendiente un login y el panel aún no recogió no se toca: el panel
      // lo saca del almacenamiento al abrir el modal, y borrarlo aquí perdería
      // el modal de ese login
      if (
        needsHandicap &&
        alAbrir &&
        (handicap !== null || hayRecordatorioDeHandicap())
      )
        return;
      // Lo que quedara pendiente de otro día ya no vale, sea cual sea la respuesta
      localStorage.removeItem(HANDICAP_POR_PEDIR);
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
        if (!cambiaElAviso && handicap !== (handicapDeAntes ?? null))
          consultaLaSesion({ forzar: true });
      }
    })
    .catch((error) => {
      // Un 4xx (menos el 429) no se va a arreglar solo (el endpoint no existe,
      // el usuario ya no): se borra el apunte de entrar. Sin respuesta, un 5xx
      // o un 429 no se sabe nada: el apunte se queda. Un 404 o 422 vale por la
      // respuesta del día; lo demás espera ESPERA_TRAS_UN_FALLO_MS a reintentar
      if (esDeOtraCuenta()) return;
      if (noCambiaHoy(error)) apuntaElDia();
      else apunta(APUNTE_DEL_FALLO, String(Date.now()));
      if (esPermanente(error)) localStorage.removeItem(APUNTE_REFRESCAR);
    })
    .finally(() => {
      olvida(APUNTE_EN_CURSO, enCurso);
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
  // Una cuenta que entra no espera por el fallo de antes
  olvida(APUNTE_DEL_FALLO);
};

/**
 * Qué refresco toca al abrir o volver a la app: el de entrar si quedó apuntado
 * (`'entrar'`), el del día si aún no hubo respuesta hoy en este dispositivo
 * (`'dia'`), o ninguno (`null`): sin conexión, en los 30 min tras un fallo o
 * con otra pestaña preguntando (60 s). El servidor no consulta
 * a la RFEG si ya actualizó el hándicap hoy, pero si la RFEG no lo encuentra
 * vuelve a preguntarle en cada petición: sin el apunte del día saldría una en
 * cada arranque.
 *
 * @returns {'entrar'|'dia'|null}
 */
export const queRefrescoToca = () => {
  if (globalThis.navigator?.onLine === false) return null;
  if (haceMenosDe(APUNTE_DEL_FALLO, ESPERA_TRAS_UN_FALLO_MS)) return null;
  if (haceMenosDe(APUNTE_EN_CURSO, VIGENCIA_DEL_EN_CURSO_MS)) return null;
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
 * @param {boolean|null} [opciones.avisoDeAntes] - Si tenía la ficha pendiente.
 * @returns {Promise<void>} Resuelve siempre, como el de entrar.
 */
export const lanzaElRefrescoAlAbrir = ({
  handicapDeAntes,
  avisoDeAntes = null,
}) => {
  const toca = queRefrescoToca();
  if (toca === null) return Promise.resolve();
  return lanzaElRefrescoDeHandicap({
    handicapDeAntes,
    avisoDeAntes,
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
