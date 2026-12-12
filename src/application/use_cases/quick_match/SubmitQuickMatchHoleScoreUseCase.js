/**
 * Use Case: Submit Quick Match Hole Score
 *
 * Registers/updates the current user's own score for a hole (scorers only).
 */
class SubmitQuickMatchHoleScoreUseCase {
  #quickMatchRepository;

  constructor({ quickMatchRepository }) {
    if (!quickMatchRepository) {
      throw new Error(
        'SubmitQuickMatchHoleScoreUseCase requires quickMatchRepository',
      );
    }
    this.#quickMatchRepository = quickMatchRepository;
  }

  /**
   * `annotatedAt`: la hora a la que se anotó (ISO en UTC), la de la cola
   * @param {any} quickMatchId
   * @param {any} holeNumber
   * @param {any} score
   * @param {{ annotatedAt?: string }} [opciones]
   */
  async execute(quickMatchId, holeNumber, score, { annotatedAt } = {}) {
    if (!quickMatchId || !holeNumber) {
      throw new Error('quickMatchId and holeNumber are required');
    }

    const result = await this.#quickMatchRepository.submitHoleScore(
      quickMatchId,
      holeNumber,
      score,
      // Siempre: si va en el cuerpo lo decide el repositorio
      { annotatedAt },
    );
    return {
      holeNumber: result.hole_number,
      participantId: result.participant_id,
      score: result.score,
      recordedByParticipantId: result.recorded_by_participant_id,
    };
  }
}

export default SubmitQuickMatchHoleScoreUseCase;
