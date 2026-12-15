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
  if (!quickMatchId || !telefonos?.length) return;
  porPartida.set(quickMatchId, telefonos);
};

/** Los de esa partida (una lista vacía si no hay). */
export const telefonosDe = (quickMatchId) => porPartida.get(quickMatchId) ?? [];

/** Para los tests. */
export const olvidaLosTelefonos = () => porPartida.clear();
