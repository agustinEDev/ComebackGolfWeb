/**
 * «No soy yo» (23 dic 2026): quita la ficha confirmada. El hándicap se queda,
 * pero deja de constar como actualizado.
 */
class UnlinkRfegRecordUseCase {
  /**
   * @param {Object} dependencies
   * @param {import('../../../domain/repositories/IHandicapRepository').default} dependencies.handicapRepository
   */
  constructor({ handicapRepository }) {
    this.handicapRepository = handicapRepository;
  }

  /**
   * @returns {Promise<import('../../../domain/entities/User').default>}
   */
  async execute() {
    return this.handicapRepository.unlinkRfegRecord();
  }
}

export default UnlinkRfegRecordUseCase;
