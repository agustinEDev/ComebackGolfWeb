/**
 * Los enlaces de invitación (ADR-066 del backend): vistos por quien recibe uno
 * y por su creador. Los errores salen como `InviteLinkError`, con su problema.
 */
class IInviteLinkRepository {
  /**
   * La vista previa: con sesión si la hay (decide `requiresApproval`).
   * @param {string} token
   * @returns {Promise<Object>}
   */
  async preview(token) {
    throw new Error('Method not implemented: preview');
  }

  /**
   * Entrar en el torneo o la partida del enlace.
   * @param {string} token
   * @returns {Promise<{targetKind: string, targetId: string, alreadyIn: boolean, pendingApproval: boolean}>}
   */
  async join(token) {
    throw new Error('Method not implemented: join');
  }

  /**
   * El enlace del creador; si no tiene, se crea. Con `personalFor`, el personal
   * de ese hueco de la partida o esa invitación del torneo (ADR-067); sin él,
   * el de grupo (solo torneos).
   * @param {string} targetKind - Un valor de `InviteTargetKind`
   * @param {string} targetId
   * @param {string|null} [personalFor]
   * @returns {Promise<{id: string, url: string, requiresApproval: boolean, approvedCount: number, personalFor: string|null, usedAt: string|null}>}
   */
  async getMine(targetKind, targetId, personalFor = null) {
    throw new Error('Method not implemented: getMine');
  }

  /**
   * Sacar otro enlace: el de antes deja de valer.
   * @param {string} linkId
   * @returns {Promise<{id: string, url: string, requiresApproval: boolean, approvedCount: number}>}
   */
  async rotate(linkId) {
    throw new Error('Method not implemented: rotate');
  }

  /**
   * Aprobar (o no) cada entrada por el enlace de un torneo privado.
   * @param {string} linkId
   * @param {boolean} requiresApproval
   * @returns {Promise<{id: string, url: string, requiresApproval: boolean, approvedCount: number}>}
   */
  async setApproval(linkId, requiresApproval) {
    throw new Error('Method not implemented: setApproval');
  }
}

export default IInviteLinkRepository;
