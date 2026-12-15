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
