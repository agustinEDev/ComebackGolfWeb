import { dependenciaDe, exige } from './wizardSlots';

/**
 * Borra la partida guardada del asistente (ADR-067): con ella, sus sitios y
 * sus enlaces.
 */
class DeletePendingQuickMatchUseCase {
  #pendingQuickMatchRepository;

  /** @param {{pendingQuickMatchRepository?: Object}} [dependencias] */
  constructor(dependencias) {
    this.#pendingQuickMatchRepository = dependenciaDe(
      'DeletePendingQuickMatchUseCase',
      'pendingQuickMatchRepository',
      dependencias,
    );
  }

  /** @param {string} quickMatchId */
  async execute(quickMatchId) {
    exige(quickMatchId, 'quickMatchId');
    return this.#pendingQuickMatchRepository.delete(quickMatchId);
  }
}

export default DeletePendingQuickMatchUseCase;
