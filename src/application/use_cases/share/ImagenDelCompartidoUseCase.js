import {
  CompartidoError,
  ProblemaDelCompartido,
  esRutaDeLaImagen,
} from '../../../domain/value_objects/Compartido';

/**
 * La imagen de un compartido en un tema, para enseñarla y compartirla como
 * fichero. Solo la ruta de la imagen de un compartido: otra no se pide.
 */
class ImagenDelCompartidoUseCase {
  #compartidoRepository;

  constructor({ compartidoRepository }) {
    if (!compartidoRepository) {
      throw new Error(
        'ImagenDelCompartidoUseCase requires compartidoRepository',
      );
    }
    this.#compartidoRepository = compartidoRepository;
  }

  /**
   * @param {string} ruta
   * @returns {Promise<Blob>}
   * @throws {CompartidoError}
   */
  async execute(ruta) {
    if (!esRutaDeLaImagen(ruta)) {
      throw new CompartidoError(ProblemaDelCompartido.UNKNOWN);
    }
    return this.#compartidoRepository.imagen(ruta);
  }
}

export default ImagenDelCompartidoUseCase;
