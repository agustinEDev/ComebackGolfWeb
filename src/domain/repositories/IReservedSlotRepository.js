/**
 * Los sitios de los jugadores de una partida rápida (`participants/…`): los
 * que el asistente prepara, confirma y quita para invitar por WhatsApp
 * (ADR-067), y lo que hace el creador con quien entra por su enlace (ADR-066):
 * liberar el sitio que alguien ocupó y poner equipo a quien entró sin él. Los
 * errores llegan tal cual los da la API.
 */
class IReservedSlotRepository {
  /**
   * Prepara un sitio sin nombre, con el id que genera la web. En parejas, con
   * su equipo (la API lo exige).
   * @param {string} quickMatchId
   * @param {string} participantId
   * @param {'A'|'B'|null} [team]
   * @returns {Promise<void>}
   */
  async reserve(quickMatchId, participantId, team = null) {
    throw new Error('Method not implemented: reserve');
  }

  /**
   * Le pone nombre, barra y equipo.
   * @param {string} quickMatchId
   * @param {string} participantId
   * @param {{firstName: string, lastName: string|null, teeColor: string, teeGender: string|null, team: string|null}} data
   * @returns {Promise<void>}
   */
  async confirm(quickMatchId, participantId, data) {
    throw new Error('Method not implemented: confirm');
  }

  /**
   * @param {string} quickMatchId
   * @param {string} participantId
   * @returns {Promise<void>}
   */
  async remove(quickMatchId, participantId) {
    throw new Error('Method not implemented: remove');
  }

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
