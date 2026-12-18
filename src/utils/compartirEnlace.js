/**
 * Compartir un enlace de invitación por WhatsApp (ADR-066 del backend). En el
 * móvil, la hoja de compartir del sistema (`navigator.share`), donde se elige
 * WhatsApp y el contacto o el grupo; en el ordenador, WhatsApp Web con el
 * mensaje ya escrito (`wa.me` sin número). Sin API de WhatsApp Business.
 *
 * `share` se llama sin esperar nada antes: Safari exige que salga del mismo
 * toque, y por eso la pantalla tiene ya el enlace cuando se pulsa. Si la hoja
 * falla, no se abre WhatsApp desde aquí: tras esperar, el navegador lo
 * bloquearía. Se devuelve `'fallo'` y la pantalla ofrece el enlace a mano.
 */

import { compartirConLaApp, pluginDeCompartir } from './compartirDelMovil';

/** La dirección de WhatsApp con el mensaje y el enlace. */
export const direccionDeWhatsApp = (texto, url) =>
  `https://wa.me/?text=${encodeURIComponent(`${texto} ${url}`)}`;

/**
 * Abre WhatsApp Web con el mensaje y el enlace en otra pestaña. Si el navegador la
 * bloquea (`open` devuelve null), es un fallo: la pantalla ofrece el enlace. Sin
 * `noopener` en las opciones, que hace que `open` devuelva siempre null: el
 * `opener` se corta a mano.
 *
 * @returns {'whatsapp'|'fallo'}
 */
export const abreWhatsApp = (texto, url, ventana = globalThis) => {
  const pestana = ventana.open(direccionDeWhatsApp(texto, url), '_blank');
  if (pestana === null) return 'fallo';
  if (pestana) pestana.opener = null;
  return 'whatsapp';
};

/**
 * Si se usa la hoja de compartir: hay `share` y el puntero es un dedo. Un
 * ordenador con `share` (Safari en el Mac) abre WhatsApp Web, como se decidió.
 */
export const usaLaHojaDeCompartir = (
  nav = globalThis.navigator,
  ventana = globalThis,
) =>
  typeof nav?.share === 'function' &&
  ventana?.matchMedia?.('(pointer: coarse)')?.matches === true;

// Cómo acaba la hoja de compartir: cerrarla no es un fallo
const comoAcaba = (promesa) =>
  promesa.then(
    () => 'compartido',
    (error) => (error?.name === 'AbortError' ? 'cancelado' : 'fallo'),
  );

/**
 * @param {{texto: string, url: string, nav?: Navigator, ventana?: Window}} opciones
 * @returns {Promise<'compartido'|'cancelado'|'whatsapp'|'fallo'>}
 */
export const compartirEnlace = ({
  texto,
  url,
  nav = globalThis.navigator,
  ventana = globalThis,
}) => {
  // Un navegador que lanza en síncrono (en `share` o en `matchMedia`) es un fallo
  // como otro: la pantalla da el enlace a mano, y el toque no rompe nada
  try {
    if (!usaLaHojaDeCompartir(nav, ventana))
      return Promise.resolve(abreWhatsApp(texto, url, ventana));
    return comoAcaba(nav.share({ text: texto, url }));
  } catch {
    return Promise.resolve('fallo');
  }
};

/**
 * Compartir lo compartido por WhatsApp (ADR-069, ADR-021): SOLO el mensaje y el
 * enlace, sin adjuntar la imagen. En la fila de contactos recientes de iOS, WhatsApp
 * se quedaba solo con la imagen y perdía el enlace; la imagen la pone WhatsApp con la
 * vista previa del enlace (la tarjeta del Worker), decidido el 17 dic 2026. Dentro de
 * la app de las tiendas con su plugin, su hoja nativa (`compartirDelMovil`); fuera,
 * como `compartirEnlace`: la hoja del sistema en el móvil, en el mismo toque, o
 * WhatsApp Web en el ordenador.
 *
 * @param {{mensaje: string, url: string, nav?: Navigator, ventana?: Window}} opciones
 * @returns {Promise<'compartido'|'cancelado'|'whatsapp'|'fallo'>}
 */
export const compartirLoCompartido = ({
  mensaje,
  url,
  nav = globalThis.navigator,
  ventana = globalThis,
}) => {
  const plugin = pluginDeCompartir();
  if (plugin) return compartirConLaApp(plugin, { mensaje, url });
  return compartirEnlace({ texto: mensaje, url, nav, ventana });
};

/**
 * Copia el enlace. Sin portapapeles (o si el navegador no deja), `false`: la
 * pantalla lo enseña escrito para copiarlo a mano.
 *
 * @returns {Promise<boolean>}
 */
export const copiarEnlace = async (url, nav = globalThis.navigator) => {
  try {
    if (typeof nav?.clipboard?.writeText !== 'function') return false;
    await nav.clipboard.writeText(url);
    return true;
  } catch {
    return false;
  }
};
