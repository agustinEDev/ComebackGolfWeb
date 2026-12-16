/**
 * La partida que el asistente de partida rápida guarda SIN EMPEZAR para
 * invitar por WhatsApp (ADR-067 del backend), con el id que genera la web.
 * Los errores llegan tal cual.
 */
class IPendingQuickMatchRepository {
  /**
   * @param {{quickMatchId: string, golfCourseId: string, matchFormat?: string|null, scoringFormat?: string|null, name?: string|null, allowancePercentage?: number|null, playMode?: string, creatorTeeColor?: string|null, creatorTeeGender?: string|null}} settings
   * @returns {Promise<void>}
   */
  async save(settings) {
    throw new Error('Method not implemented: save');
  }

  /**
   * Con ella, sus sitios y sus enlaces.
   * @param {string} quickMatchId
   * @returns {Promise<void>}
   */
  async delete(quickMatchId) {
    throw new Error('Method not implemented: delete');
  }
}

export default IPendingQuickMatchRepository;
