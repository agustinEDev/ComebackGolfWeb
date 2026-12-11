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
   * Ocupar un hueco reservado de la partida del enlace.
   * @param {string} token
   * @param {string} participantId
   * @returns {Promise<{targetKind: string, targetId: string, alreadyIn: boolean, pendingApproval: boolean}>}
   */
  async claim(token, participantId) {
    throw new Error('Method not implemented: claim');
  }

  /**
   * El enlace del creador para su torneo o su partida; si no tiene, se crea.
   * @param {string} targetKind - Un valor de `InviteTargetKind`
   * @param {string} targetId
   * @returns {Promise<{id: string, url: string, token: string, requiresApproval: boolean}>}
   */
  async getMine(targetKind, targetId) {
    throw new Error('Method not implemented: getMine');
  }

  /**
   * Sacar otro enlace: el de antes deja de valer.
   * @param {string} linkId
   * @returns {Promise<{id: string, url: string, token: string, requiresApproval: boolean}>}
   */
  async rotate(linkId) {
    throw new Error('Method not implemented: rotate');
  }

  /**
   * Anular el enlace.
   * @param {string} linkId
   * @returns {Promise<void>}
   */
  async revoke(linkId) {
    throw new Error('Method not implemented: revoke');
  }

  /**
   * Aprobar (o no) cada entrada por el enlace de un torneo privado.
   * @param {string} linkId
   * @param {boolean} requiresApproval
   * @returns {Promise<{id: string, requiresApproval: boolean, approvedCount: number}>}
   */
  async setApproval(linkId, requiresApproval) {
    throw new Error('Method not implemented: setApproval');
  }
}

export default IInviteLinkRepository;
