/**
 * Los códigos con los que la API rechaza empezar la partida guardada del
 * asistente (ADR-067), en el `errorCode` de la respuesta.
 */
export const QuickMatchStartError = Object.freeze({
  PLAYERS_BLOCKED: 'PLAYERS_BLOCKED',
  SLOT_NOT_CONFIRMED: 'SLOT_NOT_CONFIRMED',
  PENDING_SETTINGS_CHANGED: 'PENDING_SETTINGS_CHANGED',
});
