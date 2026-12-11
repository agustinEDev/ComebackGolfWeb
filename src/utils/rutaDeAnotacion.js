/**
 * Adónde lleva «Anotar» o «Ver tarjeta» de un partido o una partida: una sola
 * regla para el banner del panel y las tarjetas de «Mis próximos partidos»
 * (`/code-review`). La partida de stroke play lleva su competición, que su
 * pantalla necesita para leerla.
 *
 * Los ids van codificados (FE #150): un valor raro no cambia la navegación.
 *
 * @param {{id: string, competitionId: string, esPartidaDeFranja?: boolean}} partido
 * @returns {string}
 */
export const rutaDeAnotacion = (partido) =>
  partido.esPartidaDeFranja
    ? `/player/groups/${encodeURIComponent(partido.id)}/scoring?competition=${encodeURIComponent(partido.competitionId)}`
    : `/player/matches/${encodeURIComponent(partido.id)}/scoring`;
