/**
 * Los enlaces de invitación por WhatsApp (ADR-066 del backend): a qué llevan,
 * en qué estado están y por qué no se puede entrar con uno.
 */

/**
 * A qué lleva un enlace.
 * @readonly
 * @enum {string}
 */
export const InviteTargetKind = Object.freeze({
  COMPETITION: 'COMPETITION',
  QUICK_MATCH: 'QUICK_MATCH',
});

/**
 * El estado de un enlace en su vista previa: `OPEN` es que queda sitio para entrar.
 * @readonly
 * @enum {string}
 */
export const InviteLinkState = Object.freeze({
  OPEN: 'OPEN',
  CLOSED: 'CLOSED',
  FULL: 'FULL',
  REVOKED: 'REVOKED',
  // De un enlace personal (ADR-067): ya lo gastó alguien, o quien mira ya juega
  USED: 'USED',
  ALREADY_PLAYING: 'ALREADY_PLAYING',
});

/**
 * Por qué no se ha podido ver o usar un enlace. Los de 409 llevan el `reason` de
 * la API; los demás salen del código del error o del estado HTTP.
 * @readonly
 * @enum {string}
 */
export const InviteLinkProblem = Object.freeze({
  NOT_FOUND: 'NOT_FOUND',
  CLOSED: 'CLOSED',
  FULL: 'FULL',
  REVOKED: 'REVOKED',
  OWN_LINK: 'OWN_LINK',
  // El personal ya lo usó otra persona (ADR-067)
  ALREADY_USED: 'ALREADY_USED',
  ALREADY_PLAYING: 'ALREADY_PLAYING',
  // La barra al entrar con uno personal: la partida ya empezó, o no es del campo
  TEE_LOCKED: 'TEE_LOCKED',
  INVALID_TEE: 'INVALID_TEE',
  GENDER_REQUIRED: 'GENDER_REQUIRED',
  HANDICAP_REQUIRED: 'HANDICAP_REQUIRED',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  // 429 INVITE_LINK_LIMIT_REACHED: el creador ya sacó los 100 enlaces del día
  LIMIT_REACHED: 'LIMIT_REACHED',
  // 422: aprobar cada entrada solo en el enlace de un torneo privado
  APPROVAL_NOT_SUPPORTED: 'APPROVAL_NOT_SUPPORTED',
  // Sin red: no llegó a preguntar
  OFFLINE: 'OFFLINE',
  // 401 que no se pudo renovar: volver a iniciar sesión
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  // 403 (un CSRF que no se recuperó): recargar la página
  RELOAD: 'RELOAD',
  // 403 TERMS_NOT_ACCEPTED: aceptar los Términos y volver
  TERMS_PENDING: 'TERMS_PENDING',
  UNKNOWN: 'UNKNOWN',
});

// Lo que le falta al perfil para entrar (400): se pide en la misma página
/** @type {Set<string>} */
const DATOS_QUE_FALTAN_EN_EL_PERFIL = new Set([
  InviteLinkProblem.GENDER_REQUIRED,
  InviteLinkProblem.HANDICAP_REQUIRED,
]);

/**
 * Si el problema es un dato que le falta al perfil (el género o el hándicap).
 * @param {string|undefined} problem
 * @returns {boolean}
 */
export const esUnDatoQueFaltaEnElPerfil = (problem) =>
  DATOS_QUE_FALTAN_EN_EL_PERFIL.has(problem);

// La forma del token, aparte: la usa también lo que va en el arranque
export { esUnTokenDeEnlace } from './InviteLinkToken';

/**
 * No se ha podido ver o usar un enlace, con el porqué (`problem`) y, si vino de
 * la API, el error original en `cause`.
 */
export class InviteLinkError extends Error {
  /**
   * @param {string} problem - Un valor de `InviteLinkProblem`
   * @param {{cause?: unknown}} [opciones]
   */
  constructor(problem, { cause } = {}) {
    super(
      `Invite link: ${problem}`,
      cause === undefined ? undefined : { cause },
    );
    this.name = 'InviteLinkError';
    this.problem = problem;
  }
}
