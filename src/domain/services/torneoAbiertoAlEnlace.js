import { CompetitionStatusEnum } from '../value_objects/CompetitionStatus';

/**
 * Si un torneo admite entrar por su enlace de WhatsApp, con lo que sabe la
 * ficha (ADR-066 del backend, `abierta_al_enlace`): abierto, sin equipos
 * formados y dentro del plazo de inscripción, si se le aplica (no se aplica
 * si el organizador lo reabrió a mano pasado el plazo). Si la sala de draft
 * está abierta la ficha no lo sabe: lo dice el servidor a quien entre.
 *
 * @param {{status?: string, teamsAssigned?: boolean, enrollmentDeadline?: string|null, enrollmentDeadlineApplies?: boolean}|null|undefined} competition
 * @param {Date} ahora
 * @returns {boolean}
 */
export const torneoAbiertoAlEnlace = (competition, ahora) => {
  if (competition?.status !== CompetitionStatusEnum.ACTIVE) return false;
  if (competition.teamsAssigned === true) return false;
  if (competition.enrollmentDeadlineApplies !== true) return true;
  const plazo = new Date(competition.enrollmentDeadline ?? '').getTime();
  return Number.isNaN(plazo) || ahora.getTime() < plazo;
};
