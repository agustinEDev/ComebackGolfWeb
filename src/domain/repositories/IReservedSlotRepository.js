/**
 * Lo que hace el creador de una partida rápida con quien entra por su enlace
 * (ADR-066 del backend): liberar el hueco que alguien ocupó y poner equipo a
 * quien entró sin él. Los errores llegan tal cual los da la API.
 */
class IReservedSlotRepository {
  /**
   * El hueco vuelve a ser del invitado, con lo anotado; quien lo ocupó sale.
   * @param {string} quickMatchId
   * @param {string} participantId
   * @returns {Promise<void>}
   */
  async release(quickMatchId, participantId) {
    throw new Error('Method not implemented: release');
  }

  /**
   * @param {string} quickMatchId
   * @param {string} participantId
   * @param {'A'|'B'} team
   * @returns {Promise<void>}
   */
  async setTeam(quickMatchId, participantId, team) {
    throw new Error('Method not implemented: setTeam');
  }
}

export default IReservedSlotRepository;
