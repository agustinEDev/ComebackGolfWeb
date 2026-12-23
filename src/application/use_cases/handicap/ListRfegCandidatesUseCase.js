/**
 * Las fichas de la RFEG que pueden ser la del usuario autenticado («¿Eres tú?»,
 * 23 dic 2026). Cuáles son compatibles con su nombre lo decide el servidor.
 */
class ListRfegCandidatesUseCase {
  /**
   * @param {Object} dependencies
   * @param {import('../../../domain/repositories/IHandicapRepository').default} dependencies.handicapRepository
   */
  constructor({ handicapRepository }) {
    this.handicapRepository = handicapRepository;
  }

  /**
   * @returns {Promise<import('../../../domain/value_objects/FichaFederativa').FichaFederativa[]>}
   */
  async execute() {
    return this.handicapRepository.listRfegCandidates();
  }
}

export default ListRfegCandidatesUseCase;
