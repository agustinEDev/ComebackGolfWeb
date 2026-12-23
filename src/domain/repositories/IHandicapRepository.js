class IHandicapRepository {
  /**
   * Actualiza manualmente el hándicap de un usuario.
   * @param {string} userId - El ID del usuario.
   * @param {number} handicap - El nuevo valor del hándicap.
   * @returns {Promise<import('../entities/User').default>} El objeto User actualizado con el nuevo hándicap.
   */
  async updateManual(userId, handicap) {
    throw new Error('Method not implemented: updateManual');
  }

  /**
   * Actualiza el hándicap de un usuario consultando a la RFEG.
   * @param {string} userId - El ID del usuario.
   * @returns {Promise<import('../entities/User').default>} El objeto User actualizado con el hándicap de la RFEG.
   */
  async updateFromRfeg(userId) {
    throw new Error('Method not implemented: updateFromRfeg');
  }

  /**
   * Refresca desde la RFEG el hándicap del usuario autenticado, una vez al día
   * y solo si es español (BE #340).
   * @returns {Promise<{needsHandicap: boolean, handicap: number|null, rfegRecordPending: boolean|null}>}
   *   Si hay que pedirle el hándicap al jugador, el que tiene guardado ahora y
   *   si tiene pendiente confirmar su ficha (null si la API no lo dice).
   */
  async refreshMine() {
    throw new Error('Method not implemented: refreshMine');
  }

  /**
   * Las fichas de la RFEG compatibles con el nombre del usuario autenticado
   * («¿Eres tú?», 23 dic 2026). Ninguna se asigna sola.
   * @returns {Promise<import('../value_objects/FichaFederativa').FichaFederativa[]>}
   */
  async listRfegCandidates() {
    throw new Error('Method not implemented: listRfegCandidates');
  }

  /**
   * El usuario autenticado confirma cuál es su ficha, por su licencia.
   * @param {string} licence
   * @returns {Promise<import('../entities/User').default>} El usuario, ya con la ficha.
   */
  async confirmRfegRecord(licence) {
    throw new Error('Method not implemented: confirmRfegRecord');
  }

  /**
   * «No soy yo»: quita la ficha confirmada del usuario autenticado.
   * @returns {Promise<import('../entities/User').default>}
   */
  async unlinkRfegRecord() {
    throw new Error('Method not implemented: unlinkRfegRecord');
  }

  /**
   * «No estoy federado»: apaga el aviso de confirmar la ficha.
   * @returns {Promise<import('../entities/User').default>}
   */
  async declareNotFederated() {
    throw new Error('Method not implemented: declareNotFederated');
  }
}

export default IHandicapRepository;
