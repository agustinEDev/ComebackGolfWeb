/**
 * Una dirección que la versión en caché no conoce: `/c/<ref>` abierto desde WhatsApp
 * con la web de antes en el service worker daba «404 Esta página no existe», y al
 * recargar ya iba (iPhone de Agustín, 17 dic 2026). Antes del 404 se pregunta por
 * una versión nueva; si la hay (esperando o instalándose), se le pide que entre y,
 * activada, se recarga.
 *
 * UNA vez por versión y página: se apunta en `sessionStorage` (la versión, el
 * `app-build` de la página, y la ruta), y si la nueva tampoco conoce la dirección,
 * el 404 de verdad, sin bucle. Sin almacenamiento, ni se recarga. Su propia nota y
 * no la de `recargaDeLaBarrera`: importarla desde esta página diferida la sacaba
 * del arranque a un trozo aparte, 344 bytes más que descargar al abrir la app.
 * Aparte del registro del service worker, que va en el arranque.
 */
const CLAVE = 'recarga_por_version_nueva';

const estaVersionYPagina = () =>
  `${globalThis.document?.querySelector('meta[name="app-build"]')?.getAttribute('content') ?? ''} ${globalThis.location?.pathname ?? ''}`;

/** Si ya se recargó por esto en esta versión y página; sin almacenamiento, como si sí. */
const yaSeRecargo = () => {
  try {
    return globalThis.sessionStorage.getItem(CLAVE) === estaVersionYPagina();
  } catch {
    return true;
  }
};

/** La apunta; `false` si no se pudo (releída: un almacén que no guarda traería el bucle). */
const apuntaLaRecarga = () => {
  try {
    globalThis.sessionStorage.setItem(CLAVE, estaVersionYPagina());
    return globalThis.sessionStorage.getItem(CLAVE) === estaVersionYPagina();
  } catch {
    return false;
  }
};

/**
 * @param {Object} [opciones]
 * @param {ServiceWorkerContainer} [opciones.sw]
 * @param {() => void} [opciones.recarga]
 * @returns {Promise<boolean>} Si va a recargar
 */
export const recargaSiHayVersionNueva = async ({
  sw = globalThis.navigator?.serviceWorker,
  recarga = () => globalThis.location.reload(),
} = {}) => {
  if (!sw?.getRegistration || yaSeRecargo()) return false;
  let registro;
  try {
    registro = await sw.getRegistration();
    await registro?.update();
  } catch {
    // Sin red no hay versión que buscar: el 404
    return false;
  }
  const nuevo = registro?.waiting ?? registro?.installing ?? null;
  if (!nuevo || !apuntaLaRecarga()) return false;
  if (nuevo.state === 'activated') {
    recarga();
    return true;
  }
  nuevo.addEventListener('statechange', () => {
    if (nuevo.state === 'activated') recarga();
  });
  // El de Workbox ya entra solo (`skipWaiting`); por si acaso, se le pide
  nuevo.postMessage({ type: 'SKIP_WAITING' });
  return true;
};
