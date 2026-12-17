import {
  CompartidoError,
  ProblemaDelCompartido,
  esUnTokenDeCompartido,
} from '../../../domain/value_objects/Compartido';

/**
 * La ficha de un compartido. Una referencia sin la forma de una no se le
 * pregunta a la API: no hay compartido que pueda existir.
 */
class VerCompartidoUseCase {
  #compartidoRepository;

  constructor({ compartidoRepository }) {
    if (!compartidoRepository) {
      throw new Error('VerCompartidoUseCase requires compartidoRepository');
    }
    this.#compartidoRepository = compartidoRepository;
  }

  /**
   * @param {string} token
   * @returns {Promise<Object>}
   * @throws {CompartidoError}
   */
  async execute(token) {
    if (!esUnTokenDeCompartido(token)) {
      throw new CompartidoError(ProblemaDelCompartido.NOT_FOUND);
    }
    return this.#compartidoRepository.ver(token);
  }
}

export default VerCompartidoUseCase;
