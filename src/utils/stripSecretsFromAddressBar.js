/**
 * Quita de la barra de direcciones los secretos que trae la URL: el token del
 * enlace de restablecimiento o de verificacion, el code/state de Google y el
 * ticket/state de Apple.
 *
 * La pagina lo llama en cuanto los ha leido. Replay graba el href de la pagina
 * sin pasar por ningun gancho de Sentry, y la barra acaba tambien en el
 * Referer y en el historial del navegador (revision del 30 sep 2026).
 *
 * Va por `history.replaceState` directo, sin el router: asi el router no se
 * entera y la pagina sigue teniendo su token.
 *
 * El token se guarda en el estado de esa entrada del historial, que no sale en
 * la barra ni lo graba Replay y que el navegador conserva al recargar y al
 * volver atras. Sin eso, una recarga -tambien la que hace sola la app al
 * entrar una version nueva- dejaba el enlace inservible. El code y el state de
 * Google y el ticket de Apple no se guardan: son de un solo uso.
 */
import {
  ADDRESS_BAR_PATH_PREFIXES,
  KEPT_IN_ADDRESS_BAR_PATH_PREFIXES,
} from './scrubUrl';

/** Los secretos que pueden venir en la barra; lat/lon no lo son. */
const ADDRESS_BAR_PARAMS = ['token', 'code', 'state', 'ticket'];

/** Los que se guardan para poder recargar. */
const RECOVERABLE = ['token'];

const HISTORY_KEY = 'secretosDeLaUrl';

const WAIT_INTERVAL_MS = 250;

/** La barra sin secretos, y los que se han quitado. */
const cleanAddressBar = () => {
  const { pathname, search, hash } = window.location;

  // Solo cambia si se quita un secreto: comparar la URL reconstruida con la
  // original no vale, porque URLSearchParams reescribe la query (`%20` -> `+`,
  // `?flag` -> `flag=`) y daba secretos donde no los habia (CodeRabbit, #772)
  const params = new URLSearchParams(search);
  const quitados = {};
  let quitaQuery = false;
  for (const param of ADDRESS_BAR_PARAMS) {
    if (!params.has(param)) continue;
    quitados[param] = params.get(param);
    params.delete(param);
    quitaQuery = true;
  }
  const restante = params.toString();
  const query = quitaQuery ? (restante ? `?${restante}` : '') : search;

  let ruta = pathname;
  let quitaRuta = false;
  const prefijo = ADDRESS_BAR_PATH_PREFIXES.find((p) => pathname.startsWith(p));
  const [enLaRuta] = prefijo ? pathname.slice(prefijo.length).split('/') : [];
  if (enLaRuta) {
    quitados.token = decodeURIComponent(enLaRuta);
    ruta = prefijo.replace(/\/$/, '');
    quitaRuta = true;
  }

  return {
    limpia: `${ruta}${query}${hash}`,
    cambia: quitaQuery || quitaRuta,
    quitados,
  };
};

/** Un secreto que la página necesita y se queda en la barra (el enlace de invitación). */
const secretoQueSeQueda = () => {
  const { pathname } = window.location;
  return KEPT_IN_ADDRESS_BAR_PATH_PREFIXES.some(
    (p) => pathname.startsWith(p) && pathname.length > p.length,
  );
};

const addressBarHasSecrets = () => cleanAddressBar().cambia;

/** Espera, comprobando cada poco, a que `listo()` sea cierto; si ya lo es, al momento. */
const cuandoSea = (listo, callback) => {
  if (listo()) {
    callback();
    return;
  }
  const id = setInterval(() => {
    if (!listo()) return;
    clearInterval(id);
    callback();
  }, WAIT_INTERVAL_MS);
};

export const stripSecretsFromAddressBar = () => {
  const { limpia, cambia, quitados } = cleanAddressBar();
  if (!cambia) return;

  const estado = window.history.state || {};
  const guardados = { ...estado[HISTORY_KEY] };
  for (const nombre of RECOVERABLE) {
    if (quitados[nombre]) guardados[nombre] = quitados[nombre];
  }
  window.history.replaceState(
    { ...estado, [HISTORY_KEY]: guardados },
    '',
    limpia,
  );
};

/**
 * El secreto que se quito de la barra de esta entrada del historial, para que
 * la pagina lo recupere al recargar.
 *
 * @param {string} nombre p. ej. 'token'
 * @returns {string | null}
 */
export const readStrippedSecret = (nombre) =>
  window.history.state?.[HISTORY_KEY]?.[nombre] ?? null;

/**
 * Olvida un secreto guardado de esta entrada del historial, una vez usado: si no, una
 * recarga o la página guardada al cerrar la sesión lo repetirían ya gastado (revisión,
 * 8 nov 2026). El resto del estado y la barra no se tocan.
 *
 * @param {string} nombre p. ej. 'token'
 */
export const forgetStrippedSecret = (nombre) => {
  const estado = window.history.state;
  if (!estado?.[HISTORY_KEY]?.[nombre]) return;
  const guardados = { ...estado[HISTORY_KEY] };
  delete guardados[nombre];
  window.history.replaceState({ ...estado, [HISTORY_KEY]: guardados }, '');
};

/**
 * Llama a `callback` cuando la barra no lleve secretos: Replay graba el href
 * de la pagina al empezar, sin pasar por ningun gancho, asi que no se carga
 * mientras la pagina no haya limpiado la barra. Si nunca la limpia (su trozo
 * no llega a cargar), en esa pagina no hay Replay: mejor eso que el token.
 *
 * @param {() => void} callback
 */
export const whenAddressBarIsClean = (callback) =>
  cuandoSea(() => !addressBarHasSecrets(), callback);

/**
 * Llama a `callback` cuando Replay pueda empezar a grabar: fuera de la página de
 * un enlace de invitación, que se queda con su token en la barra (ADR-066) y
 * Replay graba el href al empezar sin pasar por ningún gancho. Solo frena a
 * Replay: las trazas y los errores salen ya, con el token tapado (`scrubUrl`).
 *
 * @param {() => void} callback
 */
export const whenReplayCanRecord = (callback) =>
  cuandoSea(() => !secretoQueSeQueda(), callback);
