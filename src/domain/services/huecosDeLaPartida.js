import QuickMatchStatus from '../value_objects/QuickMatchStatus';

/**
 * Los huecos reservados de una partida rápida (ADR-066 del backend): un
 * invitado con nombre que alguien ocupa con su cuenta entrando por el enlace.
 *
 * Se pueden ocupar y liberar mientras la partida está pendiente o en juego, y
 * hasta 7 × 24 h después de terminarla (la ventana de reabrir, ADR-065). El
 * servidor es quien decide: esto solo evita ofrecer lo que ya no vale.
 */

export const VENTANA_DE_LOS_HUECOS_MS = 7 * 24 * 60 * 60 * 1000;

const ABIERTAS = new Set([
  QuickMatchStatus.PENDING,
  QuickMatchStatus.IN_PROGRESS,
]);

/**
 * Si los huecos de la partida aún se pueden ocupar (y liberar).
 *
 * @param {{status?: string, finishedAt?: string|null}|null|undefined} partida
 * @param {Date} ahora
 * @returns {boolean}
 */
export const ventanaDeLosHuecosAbierta = (partida, ahora) => {
  if (ABIERTAS.has(partida?.status)) return true;
  if (partida?.status !== QuickMatchStatus.COMPLETED || !partida.finishedAt)
    return false;
  const fin = new Date(partida.finishedAt).getTime();
  if (Number.isNaN(fin)) return false;
  return ahora.getTime() - fin < VENTANA_DE_LOS_HUECOS_MS;
};

/** Los huecos que nadie ha ocupado todavía. */
export const huecosLibres = (jugadores) =>
  (jugadores ?? []).filter((p) => p.reservedForLink);

/** Los jugadores que ocuparon su hueco con su cuenta (se pueden liberar). */
export const huecosOcupados = (jugadores) =>
  (jugadores ?? []).filter((p) => p.claimed);

/** Los que entraron por el enlace en una por parejas y aún no tienen equipo. */
export const sinEquipo = (jugadores) =>
  (jugadores ?? []).filter((p) => p.teamPending);
