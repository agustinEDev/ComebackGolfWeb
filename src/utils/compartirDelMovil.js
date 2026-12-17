import { esLaAppDeLasTiendas } from './standalone';

/**
 * El puente con el plugin nativo `CompartirDelMovil` de la app de las tiendas
 * (app 1.3, ADR-020): su hoja de compartir, con el mensaje y el enlace. Solo existe
 * dentro de la app y en una versión que lo traiga; fuera, «no hay». Como
 * `AvisosDelMovil`: un plugin que no está o que falla es un plugin que no está.
 */

/**
 * Lo que se espera a que el plugin conteste: la hoja nativa sigue abierta
 * mientras se elige a quién mandar (DECISIÓN: un minuto). Pasado, 'fallo', y la
 * pantalla ofrece el enlace.
 */
export const ESPERA_MAXIMA_MS = 60_000;

const RESULTADOS = new Set(['compartido', 'cancelado']);

/** El plugin, o null: fuera de la app, o en una app que no lo trae. */
export const pluginDeCompartir = () => {
  if (!esLaAppDeLasTiendas()) return null;
  const plugin = globalThis.Capacitor?.Plugins?.CompartirDelMovil;
  return typeof plugin?.comparte === 'function' ? plugin : null;
};

/**
 * La hoja nativa de la app con SOLO el mensaje y el enlace: la imagen no se adjunta
 * (en la fila de contactos recientes de iOS WhatsApp se quedaba solo con ella y
 * perdía el enlace; la pone WhatsApp con la vista previa, decidido el 17 dic 2026).
 * El plugin acepta `imagen` opcional, así que la app 1.3 no cambia. Aquí no hace
 * falta el mismo toque: la abre el código nativo.
 *
 * @param {{comparte: Function}} plugin
 * @param {{mensaje: string, url: string}} datos
 * @returns {Promise<'compartido'|'cancelado'|'fallo'>}
 */
export const compartirConLaApp = async (plugin, { mensaje, url }) => {
  let reloj;
  const aTiempo = new Promise((resolve) => {
    reloj = setTimeout(() => resolve('fallo'), ESPERA_MAXIMA_MS);
  });
  const comparte = async () => {
    const respuesta = await plugin.comparte({ mensaje, url });
    return RESULTADOS.has(respuesta?.resultado) ? respuesta.resultado : 'fallo';
  };
  try {
    return await Promise.race([comparte(), aTiempo]);
  } catch {
    return 'fallo';
  } finally {
    clearTimeout(reloj);
  }
};
