/**
 * La agenda del teléfono en el navegador (Contact Picker API): hoy solo en
 * Chrome de Android (R1-R5). Coge el nombre y el teléfono de un contacto para
 * invitarle por WhatsApp; donde no existe, el nombre se escribe a mano.
 */

/** Si el navegador deja elegir de la agenda. */
export const hayAgenda = (nav = globalThis.navigator) =>
  typeof nav?.contacts?.select === 'function';

/**
 * Un contacto: su nombre partido en nombre y apellidos (la primera palabra y
 * el resto) y su primer teléfono. `null` si se cancela, no hay contacto o el
 * navegador no deja.
 *
 * @returns {Promise<{firstName: string, lastName: string, telefono: string|null}|null>}
 */
export const eligeDeLaAgenda = async (nav = globalThis.navigator) => {
  try {
    const [contacto] = await nav.contacts.select(['name', 'tel'], {
      multiple: false,
    });
    const nombre = String(contacto?.name?.[0] ?? '').trim();
    if (!nombre) return null;
    const [firstName, ...resto] = nombre.split(/\s+/);
    const telefono = contacto?.tel?.[0];
    return {
      firstName,
      lastName: resto.join(' '),
      telefono: typeof telefono === 'string' && telefono ? telefono : null,
    };
  } catch {
    return null;
  }
};

/**
 * Los teléfonos de la agenda de los invitados por WhatsApp (R1-R5), del
 * asistente que crea la partida a la pantalla de anotar, donde se envían.
 * SOLO EN MEMORIA: ni la API ni el almacenamiento del navegador los ven (son
 * datos de terceros). Al recargar se pierden, y entonces el chat se elige en
 * la hoja de compartir.
 */
const porPartida = new Map();

/**
 * @param {string} quickMatchId
 * @param {Array<{firstName: string, lastName: string|null, telefono: string}>} telefonos
 */
export const apuntaLosTelefonos = (quickMatchId, telefonos) => {
  if (!quickMatchId) return;
  porPartida.set(quickMatchId, telefonos ?? []);
};

/** Los de esa partida (una lista vacía si no hay). */
export const telefonosDe = (quickMatchId) => porPartida.get(quickMatchId) ?? [];

/** Para los tests. */
export const olvidaLosTelefonos = () => porPartida.clear();
