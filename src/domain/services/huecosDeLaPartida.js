import QuickMatchStatus from '../value_objects/QuickMatchStatus';

/**
 * Los huecos reservados de una partida rápida (ADR-066 del backend): un
 * invitado con nombre que alguien ocupa con su cuenta entrando por el enlace.
 *
 * Se pueden ocupar y liberar mientras la partida está pendiente o en juego, y
 * terminada hasta `slotsClaimableUntil`: 48 h desde que terminó, un plazo
 * propio que ya no es el de reabrir (API #164), y null si no hay huecos (no se
 * ofrece). Sin el campo (undefined), `reopenUntil`, como antes de la API
 * #164. Se usa el del servidor y no una cuenta propia. El servidor es quien
 * decide: esto solo evita ofrecer lo que ya no vale.
 */

const ABIERTAS = new Set([
  QuickMatchStatus.PENDING,
  QuickMatchStatus.IN_PROGRESS,
]);

/**
 * Si los huecos de la partida aún se pueden ocupar (y liberar).
 *
 * @param {{status?: string, slotsClaimableUntil?: string|null, reopenUntil?: string|null}|null|undefined} partida
 * @param {Date} ahora
 * @returns {boolean}
 */
export const ventanaDeLosHuecosAbierta = (partida, ahora) => {
  if (ABIERTAS.has(partida?.status)) return true;
  if (partida?.status !== QuickMatchStatus.COMPLETED) return false;
  // Sin el campo (una copia guardada de antes, o una API sin él), el plazo de
  // reabrir, como antes; un null explícito es que no hay huecos: cerrada
  const plazo =
    partida.slotsClaimableUntil === undefined
      ? partida.reopenUntil
      : partida.slotsClaimableUntil;
  if (!plazo) return false;
  const hasta = new Date(plazo).getTime();
  // Como el servidor: hasta ese instante, incluido
  return !Number.isNaN(hasta) && ahora.getTime() <= hasta;
};

/** Los jugadores que ocuparon su hueco con su cuenta (se pueden liberar). */
export const huecosOcupados = (jugadores) =>
  (jugadores ?? []).filter((p) => p.claimed);

/**
 * Los sitios que alguien ocupó con su enlace y volvieron a quedar libres
 * (ADR-067; solo para el creador): a esos se les manda otro enlace.
 */
export const huecosLiberados = (jugadores) =>
  (jugadores ?? []).filter((p) => p.released === true);

/** Los que entraron por el enlace en una por parejas y aún no tienen equipo. */
export const sinEquipo = (jugadores) =>
  (jugadores ?? []).filter((p) => p.teamPending);
