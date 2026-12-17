import { TemaDeLaImagen } from '../../../domain/value_objects/Compartido';

const TEMAS = new Set(/** @type {string[]} */ (Object.values(TemaDeLaImagen)));

/**
 * Crear un compartido por WhatsApp (ADR-068): lo que se comparte, el tema de su
 * imagen y el idioma y la zona de quien comparte. Un tema que no se conoce, claro.
 */
class CrearCompartidoUseCase {
  #compartidoRepository;

  constructor({ compartidoRepository }) {
    if (!compartidoRepository) {
      throw new Error('CrearCompartidoUseCase requires compartidoRepository');
    }
    this.#compartidoRepository = compartidoRepository;
  }

  /**
   * @param {{kind: string, scope: string, targetId?: string|null, subjectId?: string|null, theme: string, language?: string, timeZone?: string}} peticion
   * @returns {Promise<Object>}
   * @throws {CompartidoError}
   */
  async execute(peticion) {
    const theme = TEMAS.has(peticion.theme)
      ? peticion.theme
      : TemaDeLaImagen.LIGHT;
    return this.#compartidoRepository.crear({ ...peticion, theme });
  }
}

export default CrearCompartidoUseCase;
