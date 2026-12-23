/**
 * El usuario autenticado confirma cuál de las fichas compatibles es la suya
 * (23 dic 2026). El servidor vuelve a preguntar a la RFEG y solo acepta una
 * licencia que siga entre las compatibles con su nombre.
 */
class ConfirmRfegRecordUseCase {
  /**
   * @param {Object} dependencies
   * @param {import('../../../domain/repositories/IHandicapRepository').default} dependencies.handicapRepository
   */
  constructor({ handicapRepository }) {
    this.handicapRepository = handicapRepository;
  }

  /**
   * @param {Object} params
   * @param {string} params.licence - La licencia de la ficha elegida
   * @returns {Promise<import('../../../domain/entities/User').default>}
   */
  async execute({ licence }) {
    if (typeof licence !== 'string' || licence.trim() === '') {
      throw new Error('Licence is required');
    }
    return this.handicapRepository.confirmRfegRecord(licence.trim());
  }
}

export default ConfirmRfegRecordUseCase;
