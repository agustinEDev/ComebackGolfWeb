import { Team } from '../../../domain/value_objects/Team';

const EQUIPOS = new Set([Team.A, Team.B]);

/**
 * Poner equipo a quien entró por el enlace en una partida por parejas
 * (ADR-066): entra sin él, y sin él no se empieza. Solo el creador, con la
 * partida pendiente.
 */
class SetQuickMatchParticipantTeamUseCase {
  #reservedSlotRepository;

  /** @param {{reservedSlotRepository?: Object}} [dependencias] */
  constructor({ reservedSlotRepository } = {}) {
    if (!reservedSlotRepository) {
      throw new Error(
        'SetQuickMatchParticipantTeamUseCase requires reservedSlotRepository',
      );
    }
    this.#reservedSlotRepository = reservedSlotRepository;
  }

  /**
   * @param {string} quickMatchId
   * @param {string} participantId
   * @param {'A'|'B'} team
   */
  async execute(quickMatchId, participantId, team) {
    if (!quickMatchId || !participantId) {
      throw new Error('quickMatchId and participantId are required');
    }
    if (!EQUIPOS.has(team)) throw new Error('team must be A or B');
    await this.#reservedSlotRepository.setTeam(
      quickMatchId,
      participantId,
      team,
    );
  }
}

export default SetQuickMatchParticipantTeamUseCase;
