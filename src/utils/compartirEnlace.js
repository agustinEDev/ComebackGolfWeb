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
  if (!usaLaHojaDeCompartir(nav, ventana))
    return Promise.resolve(abreWhatsApp(texto, url, ventana));
  return comoAcaba(nav.share({ text: texto, url }));
};

/**
 * Compartir lo compartido por WhatsApp con su imagen (ADR-068). En el móvil, la
 * hoja del sistema con la PNG como fichero; si el navegador no comparte ficheros,
 * solo el texto y el enlace. En el ordenador, WhatsApp Web con el mensaje y el
 * enlace, como `compartirEnlace`. La imagen llega ya descargada: `share` se llama
 * en el mismo toque, sin esperar nada (Safari).
 *
 * @param {{imagen: Blob, mensaje: string, url: string, nav?: Navigator, ventana?: Window}} opciones
 * @returns {Promise<'compartido'|'cancelado'|'whatsapp'|'fallo'>}
 */
export const compartirImagen = ({
  imagen,
  mensaje,
  url,
  nav = globalThis.navigator,
  ventana = globalThis,
}) => {
  if (!usaLaHojaDeCompartir(nav, ventana))
    return Promise.resolve(abreWhatsApp(mensaje, url, ventana));
  const files = [
    new globalThis.File([imagen], 'comebackgolf.png', { type: 'image/png' }),
  ];
  const conFichero = nav.canShare?.({ files }) === true;
  return comoAcaba(
    nav.share(
      conFichero ? { files, text: mensaje, url } : { text: mensaje, url },
    ),
  );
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

/**
 * La agenda del teléfono en el navegador (Contact Picker API): hoy solo en
 * Chrome de Android (R1-R5). Solo para rellenar el nombre de quien se invita
 * por WhatsApp: su teléfono ni se pide. Donde no existe, se escribe a mano.
 */

/** Si el navegador deja elegir de la agenda. */
export const hayAgenda = (nav = globalThis.navigator) =>
  typeof nav?.contacts?.select === 'function';

/**
 * El nombre entero de un contacto. `null` si se cancela, no hay contacto o el
 * navegador no deja.
 *
 * @returns {Promise<{firstName: string, lastName: string}|null>}
 */
export const eligeDeLaAgenda = async (nav = globalThis.navigator) => {
  try {
    const [contacto] = await nav.contacts.select(['name'], {
      multiple: false,
    });
    // Como mucho lo que cabe en el campo del nombre (100), como al escribirlo
    const nombre = String(contacto?.name?.[0] ?? '')
      .trim()
      .slice(0, 100)
      .trim();
    if (!nombre) return null;
    // Entero en el nombre, sin adivinar dónde empiezan los apellidos (un
    // nombre compuesto se partía mal), como al repetir una partida
    return { firstName: nombre, lastName: '' };
  } catch {
    return null;
  }
};
