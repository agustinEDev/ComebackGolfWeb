import { Team } from '../../../domain/value_objects/Team';
import { WizardSlotValidationError, dependenciaDe, exige } from './wizardSlots';

const EQUIPOS = new Set(Object.values(Team));

/**
 * Prepara en la partida guardada un sitio sin nombre para un invitado por
 * WhatsApp (ADR-067), con el id que genera la web.
 */
class ReserveSlotUseCase {
  #reservedSlotRepository;

  /** @param {{reservedSlotRepository?: Object}} [dependencias] */
  constructor(dependencias) {
    this.#reservedSlotRepository = dependenciaDe(
      'ReserveSlotUseCase',
      'reservedSlotRepository',
      dependencias,
    );
  }

  /**
   * @param {string} quickMatchId
   * @param {string} participantId
   * @param {'A'|'B'|null} [team] - En parejas, el equipo con plaza
   */
  async execute(quickMatchId, participantId, team = null) {
    exige(quickMatchId, 'quickMatchId');
    exige(participantId, 'participantId');
    if (team !== null && !EQUIPOS.has(team))
      throw new WizardSlotValidationError('team must be A, B or null');
    return this.#reservedSlotRepository.reserve(
      quickMatchId,
      participantId,
      team,
    );
  }
}

export default ReserveSlotUseCase;
