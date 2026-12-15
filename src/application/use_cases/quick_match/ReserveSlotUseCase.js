import { dependenciaDe, exige } from './wizardSlots';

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
   */
  async execute(quickMatchId, participantId) {
    exige(quickMatchId, 'quickMatchId');
    exige(participantId, 'participantId');
    return this.#reservedSlotRepository.reserve(quickMatchId, participantId);
  }
}

export default ReserveSlotUseCase;
