import { dependenciaDe, exige } from './wizardSlots';

/** Quita de la partida guardada el sitio de un invitado por WhatsApp (ADR-067). */
class RemoveSlotUseCase {
  #reservedSlotRepository;

  /** @param {{reservedSlotRepository?: Object}} [dependencias] */
  constructor(dependencias) {
    this.#reservedSlotRepository = dependenciaDe(
      'RemoveSlotUseCase',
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
    return this.#reservedSlotRepository.remove(quickMatchId, participantId);
  }
}

export default RemoveSlotUseCase;
