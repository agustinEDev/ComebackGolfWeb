/**
 * Una dirección que la versión en caché no conoce: `/c/<ref>` abierto desde WhatsApp
 * con la web de antes en el service worker daba «404 Esta página no existe», y al
 * recargar ya iba (iPhone de Agustín, 17 dic 2026). Antes del 404 se pregunta por
 * una versión nueva.
 *
 * Solo pregunta. Si la hay, el service worker de Workbox entra solo (`skipWaiting`)
 * y la recarga la hace el `controllerchange` de `serviceWorkerRegistration`, con su
 * guarda: una sola, y solo si había una versión al mando. Aparte de ese registro,
 * que va en el arranque: esto solo lo usa la página 404, que va diferida.
 *
 * @param {Object} [opciones]
 * @param {ServiceWorkerContainer} [opciones.sw]
 * @returns {Promise<ServiceWorker|null>} La versión nueva que llega, o null
 */
export const buscaVersionNueva = async ({
  sw = globalThis.navigator?.serviceWorker,
} = {}) => {
  if (!sw?.getRegistration) return null;
  try {
    const registro = await sw.getRegistration();
    if (!registro) return null;
    await registro.update();
    return registro.installing ?? registro.waiting ?? null;
  } catch {
    // Sin red no hay versión que buscar: el 404
    return null;
  }
};
