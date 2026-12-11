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
  SLOT_TAKEN: 'SLOT_TAKEN',
  ALREADY_PLAYING: 'ALREADY_PLAYING',
  GENDER_REQUIRED: 'GENDER_REQUIRED',
  HANDICAP_REQUIRED: 'HANDICAP_REQUIRED',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  // 401 que no se pudo renovar: volver a iniciar sesión
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  // 403 (un CSRF que no se recuperó): recargar la página
  RELOAD: 'RELOAD',
  UNKNOWN: 'UNKNOWN',
});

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
