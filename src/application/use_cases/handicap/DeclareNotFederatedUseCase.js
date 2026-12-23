/**
 * «No estoy federado» (23 dic 2026): apaga el aviso de confirmar la ficha. Vuelve
 * solo si cambia su nombre o pide él la actualización y sigue sin aparecer.
 */
class DeclareNotFederatedUseCase {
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
    return this.handicapRepository.declareNotFederated();
  }
}

export default DeclareNotFederatedUseCase;
