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
 * Si se usa la hoja de compartir: hay `share` y el puntero es un dedo. Un
 * ordenador con `share` (Safari en el Mac) abre WhatsApp Web, como se decidió.
 */
export const usaLaHojaDeCompartir = (
  nav = globalThis.navigator,
  ventana = globalThis,
) =>
  typeof nav?.share === 'function' &&
  ventana?.matchMedia?.('(pointer: coarse)')?.matches === true;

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
  const abreWhatsApp = () => {
    ventana.open(
      direccionDeWhatsApp(texto, url),
      '_blank',
      'noopener,noreferrer',
    );
    return 'whatsapp';
  };
  if (!usaLaHojaDeCompartir(nav, ventana))
    return Promise.resolve(abreWhatsApp());
  return nav.share({ text: texto, url }).then(
    () => 'compartido',
    // Cerrar la hoja no es un fallo
    (error) => (error?.name === 'AbortError' ? 'cancelado' : 'fallo'),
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
