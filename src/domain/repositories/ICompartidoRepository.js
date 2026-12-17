/**
 * Lo compartido por WhatsApp (ADR-068 del backend), visto por quien abre el
 * enlace. Los errores salen como `CompartidoError`, con su problema.
 */
class ICompartidoRepository {
  /**
   * La ficha pública: con sesión si la hay (entonces trae `rutaParaAbrir`).
   * @param {string} token
   * @returns {Promise<Object>}
   */
  async ver(token) {
    throw new Error('Method not implemented: ver');
  }

  /**
   * Crear un compartido (ADR-068): su enlace, el mensaje y la ruta de su imagen en
   * cada tema.
   * @param {{kind: string, scope: string, targetId?: string|null, subjectId?: string|null, theme: string, language?: string, timeZone?: string}} peticion
   * @returns {Promise<{url: string, mensaje: string, rutasDeLaImagen: {light: string|null, dark: string|null}}>}
   */
  async crear(peticion) {
    throw new Error('Method not implemented: crear');
  }

  /**
   * Su imagen en un tema, para compartirla como fichero.
   * @param {string} ruta - La de `rutasDeLaImagen`
   * @returns {Promise<Blob>}
   */
  async imagen(ruta) {
    throw new Error('Method not implemented: imagen');
  }
}

export default ICompartidoRepository;
