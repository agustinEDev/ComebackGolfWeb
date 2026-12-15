/**
 * Lo que el asistente de partida rápida guarda en el servidor para invitar por
 * WhatsApp (ADR-067 del backend): la partida sin empezar y el sitio de cada
 * invitado, con los ids que genera la web. Los errores llegan tal cual.
 */
class IAsistenteRepository {
  /**
   * @param {{quickMatchId: string, golfCourseId: string, matchFormat?: string|null, scoringFormat?: string|null, name?: string|null, allowancePercentage?: number|null, playMode?: string, creatorTeeColor?: string|null, creatorTeeGender?: string|null}} ajustes
   * @returns {Promise<void>}
   */
  async guardaLaPartida(ajustes) {
    throw new Error('Method not implemented: guardaLaPartida');
  }

  /**
   * @param {string} quickMatchId
   * @param {string} participantId
   * @returns {Promise<void>}
   */
  async preparaUnSitio(quickMatchId, participantId) {
    throw new Error('Method not implemented: preparaUnSitio');
  }

  /**
   * @param {string} quickMatchId
   * @param {string} participantId
   * @param {{firstName: string, lastName: string|null, teeColor: string, teeGender: string|null, team: string|null}} datos
   * @returns {Promise<void>}
   */
  async confirmaElSitio(quickMatchId, participantId, datos) {
    throw new Error('Method not implemented: confirmaElSitio');
  }

  /**
   * @param {string} quickMatchId
   * @param {string} participantId
   * @returns {Promise<void>}
   */
  async quitaElSitio(quickMatchId, participantId) {
    throw new Error('Method not implemented: quitaElSitio');
  }

  /**
   * @param {string} quickMatchId
   * @returns {Promise<void>}
   */
  async borraLaPartida(quickMatchId) {
    throw new Error('Method not implemented: borraLaPartida');
  }
}

export default IAsistenteRepository;
