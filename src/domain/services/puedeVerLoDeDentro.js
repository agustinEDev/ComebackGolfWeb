import EnrollmentStatus from '../value_objects/EnrollmentStatus';

/**
 * Si quien mira puede pedir lo que cuelga de un torneo (agenda, sus partidas)
 * según la lista, con la regla de la API para un privado (12 dic 2026): lo ven
 * quien lo organiza y un admin (aunque su fila de jugador esté retirada o
 * cancelada), quien tiene la inscripción aprobada o invitada (`INVITED`) y
 * quien no tiene inscripción en la lista (una invitación pendiente). Quien solo
 * pidió entrar (`REQUESTED`) o está fuera (rechazado, retirado, cancelado), no:
 * lo de un privado le da 404, y lo de un público no tiene partidos suyos.
 *
 * @param {{enrollment_status?: string|null, creatorId?: string|null}} competicion
 * @param {{userId?: string|null, esAdmin?: boolean}} [quien]
 * @returns {boolean}
 */
const VEN_LO_DE_DENTRO = new Set([
  EnrollmentStatus.APPROVED,
  EnrollmentStatus.INVITED,
]);

export const puedeVerLoDeDentro = (competicion, quien = {}) =>
  quien.esAdmin === true ||
  (Boolean(quien.userId) && competicion.creatorId === quien.userId) ||
  competicion.enrollment_status == null ||
  VEN_LO_DE_DENTRO.has(competicion.enrollment_status);
