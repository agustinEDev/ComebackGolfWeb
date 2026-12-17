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
}

export default ICompartidoRepository;
