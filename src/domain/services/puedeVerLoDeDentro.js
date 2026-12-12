import EnrollmentStatus from '../value_objects/EnrollmentStatus';

/**
 * Si quien mira puede pedir lo que cuelga de un torneo (agenda, sus partidas)
 * según su inscripción en la lista: aprobada, o sin inscripción (organiza sin
 * jugar). Con una solicitud, una invitación o fuera del torneo, lo de un
 * privado da 404 (API, 12 dic 2026), y lo de un público no tiene partidos
 * suyos: ni se pide.
 *
 * @param {{enrollment_status?: string|null}} competicion
 * @returns {boolean}
 */
export const puedeVerLoDeDentro = (competicion) =>
  competicion.enrollment_status == null ||
  competicion.enrollment_status === EnrollmentStatus.APPROVED;
