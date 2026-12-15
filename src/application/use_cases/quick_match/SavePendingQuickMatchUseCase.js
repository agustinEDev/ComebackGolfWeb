import { dependenciaDe, exige } from './wizardSlots';

/**
 * Guarda SIN EMPEZAR la partida del asistente, para invitar por WhatsApp
 * (ADR-067), con el id que genera la web.
 */
class SavePendingQuickMatchUseCase {
  #pendingQuickMatchRepository;

  /** @param {{pendingQuickMatchRepository?: Object}} [dependencias] */
  constructor(dependencias) {
    this.#pendingQuickMatchRepository = dependenciaDe(
      'SavePendingQuickMatchUseCase',
      'pendingQuickMatchRepository',
      dependencias,
    );
  }

  /** @param {{quickMatchId: string, golfCourseId: string}} settings */
  async execute(settings) {
    exige(settings?.quickMatchId, 'quickMatchId');
    exige(settings?.golfCourseId, 'golfCourseId');
    return this.#pendingQuickMatchRepository.save(settings);
  }
}

export default SavePendingQuickMatchUseCase;
