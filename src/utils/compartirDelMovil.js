import { esLaAppDeLasTiendas } from './standalone';

/**
 * El puente con el plugin nativo `CompartirDelMovil` de la app de las tiendas
 * (app 1.3, ADR-020): su hoja de compartir, con la PNG si la hay. Solo existe
 * dentro de la app y en una versión que lo traiga; fuera, «no hay». Como
 * `AvisosDelMovil`: un plugin que no está o que falla es un plugin que no está.
 */

/**
 * Lo más grande que se manda al plugin: las imágenes de la API ocupan mucho
 * menos. El plugin tiene el mismo tope. Más grande, se comparte sin ella.
 */
export const TOPE_DE_LA_IMAGEN = 3 * 1024 * 1024;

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

/** Si aquí comparte la app con su hoja nativa. */
export const hayCompartirDeLaApp = () => pluginDeCompartir() !== null;

// Los bytes en base64, a trozos: `fromCharCode(...)` con todo junto se pasa de
// la pila con una imagen de verdad
const enBase64 = async (imagen) => {
  const bytes = new Uint8Array(await imagen.arrayBuffer());
  let binario = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return globalThis.btoa(binario);
};

/**
 * La hoja nativa de la app con la PNG (en base64, sin prefijo), el mensaje y el
 * enlace; sin imagen, o con una de más de `TOPE_DE_LA_IMAGEN`, solo el mensaje y
 * el enlace (nunca bloqueado). Aquí no hace falta el mismo toque: la abre el
 * código nativo.
 *
 * @param {{comparte: Function}} plugin
 * @param {{imagen: Blob|null, mensaje: string, url: string}} datos
 * @returns {Promise<'compartido'|'cancelado'|'fallo'>}
 */
export const compartirConLaApp = async (plugin, { imagen, mensaje, url }) => {
  let reloj;
  // Pasado el tope ya se ha dicho 'fallo': si la imagen acaba de prepararse
  // después, la hoja no se abre (una llamada ya empezada no se puede cancelar)
  let vencido = false;
  const aTiempo = new Promise((resolve) => {
    reloj = setTimeout(() => {
      vencido = true;
      resolve('fallo');
    }, ESPERA_MAXIMA_MS);
  });
  const comparte = async () => {
    const conImagen = imagen && imagen.size <= TOPE_DE_LA_IMAGEN;
    const datos = conImagen
      ? { imagen: await enBase64(imagen), mensaje, url }
      : { mensaje, url };
    if (vencido) return 'fallo';
    const respuesta = await plugin.comparte(datos);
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
