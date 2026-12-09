import QuickMatchAssembler from '../../assemblers/QuickMatchAssembler';

/**
 * Use Case: Reopen Quick Match
 *
 * Creator reopens a finished quick match (web #146; API ADR-065).
 */
class ReopenQuickMatchUseCase {
  #quickMatchRepository;

  constructor({ quickMatchRepository }) {
    if (!quickMatchRepository) {
      throw new Error('ReopenQuickMatchUseCase requires quickMatchRepository');
    }
    this.#quickMatchRepository = quickMatchRepository;
  }

  async execute(quickMatchId) {
    if (!quickMatchId) {
      throw new Error('quickMatchId is required');
    }

    const quickMatch = await this.#quickMatchRepository.reopen(quickMatchId);
    return QuickMatchAssembler.toSimpleDTO(quickMatch);
  }
}

export default ReopenQuickMatchUseCase;
