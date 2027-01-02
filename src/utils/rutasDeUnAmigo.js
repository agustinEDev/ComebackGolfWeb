/**
 * Lo de un amigo, abierto en lo suyo (release social 2): `?jugador=` marca su
 * tarjeta o su fila. Sin saber de quién, la ruta sin más.
 */
export const conJugador = (ruta, jugador) =>
  jugador ? `${ruta}?jugador=${encodeURIComponent(jugador)}` : ruta;

/** La clasificación de una competición, en la fila de un jugador. */
export const rutaEnSuFila = (competitionId, jugador) =>
  conJugador(
    `/competitions/${encodeURIComponent(competitionId)}/leaderboard`,
    jugador,
  );

/**
 * La tarjeta de un partido de Ryder, desde la clasificación (30 dic 2026). `?tarjeta=1`
 * dice que se venía por ella: quien juega en él va a su «Tarjeta», no a «Anotar». En
 * la ruta y no en el `state`, para que valga también en una pestaña nueva (revisor).
 */
export const rutaDelPartido = (competitionId, matchId) =>
  `/competitions/${encodeURIComponent(competitionId)}/matches/${encodeURIComponent(matchId)}?tarjeta=1`;

/** La partida de un jugador, con su tarjeta la primera (29 dic 2026). */
export const rutaDeSuTarjeta = (competitionId, groupId, jugador) =>
  conJugador(
    `/competitions/${encodeURIComponent(competitionId)}/groups/${encodeURIComponent(groupId)}`,
    jugador,
  );
