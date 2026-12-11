/**
 * Los enlaces de invitación vistos por quien recibe uno (ADR-066 del backend).
 * Los errores salen como `InviteLinkError`, con su problema.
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
}

export default IInviteLinkRepository;
