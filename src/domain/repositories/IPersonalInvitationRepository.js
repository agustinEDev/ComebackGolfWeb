/**
 * La invitación personal a un torneo (ADR-067 del backend): solo con el
 * nombre, sin correo; viaja como su enlace personal de WhatsApp. Los errores
 * llegan tal cual los da la API.
 */
class IPersonalInvitationRepository {
  /**
   * @param {string} competitionId
   * @param {string} inviteeName
   * @returns {Promise<{id: string, inviteeName: string|null}>}
   */
  async send(competitionId, inviteeName) {
    throw new Error('Method not implemented: send');
  }
}

export default IPersonalInvitationRepository;
