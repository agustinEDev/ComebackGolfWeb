/**
 * Liberar un hueco reservado que alguien ocupó (ADR-066): vuelve a ser del
 * invitado, con lo anotado, y quien lo ocupó sale de la partida. Solo el
 * creador, hasta 7 días después de terminarla.
 */
class ReleaseReservedSlotUseCase {
  #reservedSlotRepository;

  /** @param {{reservedSlotRepository?: Object}} [dependencias] */
  constructor({ reservedSlotRepository } = {}) {
    if (!reservedSlotRepository) {
      throw new Error(
        'ReleaseReservedSlotUseCase requires reservedSlotRepository',
      );
    }
    this.#reservedSlotRepository = reservedSlotRepository;
  }

  /**
   * @param {string} quickMatchId
   * @param {string} participantId
   */
  async execute(quickMatchId, participantId) {
    if (!quickMatchId || !participantId) {
      throw new Error('quickMatchId and participantId are required');
    }
    await this.#reservedSlotRepository.release(quickMatchId, participantId);
  }
}

export default ReleaseReservedSlotUseCase;
