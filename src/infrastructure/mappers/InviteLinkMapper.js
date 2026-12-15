import {
  InviteLinkProblem,
  esUnDatoQueFaltaEnElPerfil,
} from '../../domain/value_objects/InviteLink';
import { esNoEncontrada } from '../../utils/noEncontrada';
import { TERMINOS_NO_ACEPTADOS } from '../../domain/services/aceptacionDeTerminos';

/**
 * La respuesta de la API de los enlaces de invitación (ADR-066), a camelCase, y
 * sus errores a un problema con nombre.
 */

/** La vista previa de un enlace. Uno anulado solo trae tipo, estado y token. */
export const aVistaPrevia = (api) => ({
  targetKind: api?.target_kind ?? null,
  inviterName: api?.inviter_name ?? null,
  targetName: api?.target_name ?? null,
  date: api?.date ?? null,
  courseName: api?.course_name ?? null,
  format: api?.format ?? null,
  freePlaces: api?.free_places ?? null,
  state: api?.state ?? null,
  token: api?.token ?? null,
  requiresApproval: api?.requires_approval === true,
  // El personal (ADR-067): de una persona, con la barra de su sitio y si la
  // puede cambiar (solo con la partida sin empezar)
  personal: api?.personal === true,
  teeColor: api?.tee_color ?? null,
  teeGender: api?.tee_gender ?? null,
  teeEditable: api?.tee_editable === true,
});

/** Dónde se ha entrado, si ya se estaba y si es una solicitud. */
export const aResultadoDeEntrada = (api) => ({
  targetKind: api?.target_kind ?? null,
  targetId: api?.target_id ?? null,
  alreadyIn: api?.already_in === true,
  pendingApproval: api?.pending_approval === true,
});

/**
 * El enlace visto por su creador: para compartirlo (`url`), sacar otro (`id`)
 * y la aprobación de cada entrada; al apagarla, cuántas solicitudes entraron
 * (`approvedCount`, 0 en lo demás). Nada más: el token suelto no se guarda.
 */
export const aEnlaceDelCreador = (api) => ({
  id: api?.id ?? null,
  url: api?.url ?? null,
  requiresApproval: api?.requires_approval === true,
  approvedCount:
    Number.isInteger(api?.approved_count) && api.approved_count > 0
      ? api.approved_count
      : 0,
  // El personal: de qué hueco o invitación es, y si ya lo gastó alguien
  personalFor: api?.personal_for ?? null,
  usedAt: api?.used_at ?? null,
});

// Los motivos de un 409 INVITE_LINK_NOT_AVAILABLE
const MOTIVOS_DEL_409 = new Set([
  InviteLinkProblem.CLOSED,
  InviteLinkProblem.FULL,
  InviteLinkProblem.REVOKED,
  InviteLinkProblem.OWN_LINK,
  InviteLinkProblem.ALREADY_USED,
  InviteLinkProblem.ALREADY_PLAYING,
]);

/**
 * El problema de un error de `apiRequest`. Un 404 solo es «no existe» si lo dice
 * la API: el de un proxy o un portal cautivo no ha llegado a preguntar.
 * @param {any} error
 * @returns {string} Un valor de `InviteLinkProblem`
 */
export const problemaDelError = (error) => {
  const status = error?.status ?? error?.response?.status;
  const codigo = error?.errorCode ?? null;
  // El de CSRF que cierra la sesión sale de apiRequest sin estado, con su código
  if (codigo === 'CSRF_VALIDATION_FAILED') return InviteLinkProblem.RELOAD;
  // Sin red: solo lo que `apiRequest` marca como tal (un TypeError del código
  // no es falta de cobertura)
  if (error?.sinConexion === true) return InviteLinkProblem.OFFLINE;
  if (esNoEncontrada(error)) return InviteLinkProblem.NOT_FOUND;
  if (status === 429)
    return codigo === 'INVITE_LINK_LIMIT_REACHED'
      ? InviteLinkProblem.LIMIT_REACHED
      : InviteLinkProblem.TOO_MANY_REQUESTS;
  if (status === 409 && codigo === InviteLinkProblem.TEE_LOCKED)
    return InviteLinkProblem.TEE_LOCKED;
  if (status === 422 && codigo === InviteLinkProblem.INVALID_TEE)
    return InviteLinkProblem.INVALID_TEE;
  if (status === 422 && codigo === 'INVITE_LINK_APPROVAL_NOT_SUPPORTED')
    return InviteLinkProblem.APPROVAL_NOT_SUPPORTED;
  if (status === 401) return InviteLinkProblem.SESSION_EXPIRED;
  if (status === 403 && codigo === TERMINOS_NO_ACEPTADOS)
    return InviteLinkProblem.TERMS_PENDING;
  if (status === 403) return InviteLinkProblem.RELOAD;
  if (status === 409 && codigo === 'INVITE_LINK_NOT_AVAILABLE') {
    const motivo = error?.data?.reason;
    if (MOTIVOS_DEL_409.has(motivo)) return motivo;
  }
  if (status === 400 && esUnDatoQueFaltaEnElPerfil(codigo)) return codigo;
  return InviteLinkProblem.UNKNOWN;
};
