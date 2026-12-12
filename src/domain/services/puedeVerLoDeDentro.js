import EnrollmentStatus from '../value_objects/EnrollmentStatus';

/**
 * Si quien mira puede pedir lo que cuelga de un torneo (agenda, sus partidas)
 * según su inscripción en la lista, con la regla de la API para un privado (12
 * dic 2026): lo ven quien tiene la inscripción aprobada o invitada (`INVITED`)
 * y quien no tiene inscripción en la lista (organiza sin jugar, o una
 * invitación pendiente). Quien solo pidió entrar (`REQUESTED`), o está fuera
 * (rechazado, retirado), no: lo de un privado le da 404, y lo de un público no
 * tiene partidos suyos. Ni se pide.
 *
 * @param {{enrollment_status?: string|null}} competicion
 * @returns {boolean}
 */
const VEN_LO_DE_DENTRO = new Set([
  EnrollmentStatus.APPROVED,
  EnrollmentStatus.INVITED,
]);

export const puedeVerLoDeDentro = (competicion) =>
  competicion.enrollment_status == null ||
  VEN_LO_DE_DENTRO.has(competicion.enrollment_status);
