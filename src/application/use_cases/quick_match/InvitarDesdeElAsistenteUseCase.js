const exige = (valor, nombre) => {
  if (!valor || typeof valor !== 'string')
    throw new Error(`${nombre} is required`);
};

const recorta = (texto) =>
  typeof texto === 'string' && texto.trim() ? texto.trim() : null;

/**
 * Invitar por WhatsApp desde el asistente de partida rápida (ADR-067; Agustín,
 * 15 dic 2026): la partida se guarda SIN EMPEZAR al abrir el formulario, cada
 * invitado tiene su sitio (con el id que genera la web) y su enlace personal,
 * «Añadir y enviar» le pone nombre y barra, cerrar sin enviar lo quita y
 * cancelar el asistente borra la partida. Una sola clase para los cinco pasos,
 * que solo existen juntos.
 */
class InvitarDesdeElAsistenteUseCase {
  #asistenteRepository;

  /** @param {{asistenteRepository?: Object}} [dependencias] */
  constructor({ asistenteRepository } = {}) {
    if (!asistenteRepository) {
      throw new Error(
        'InvitarDesdeElAsistenteUseCase requires asistenteRepository',
      );
    }
    this.#asistenteRepository = asistenteRepository;
  }

  /** @param {{quickMatchId: string, golfCourseId: string}} ajustes */
  async guardaLaPartida(ajustes) {
    exige(ajustes?.quickMatchId, 'quickMatchId');
    exige(ajustes?.golfCourseId, 'golfCourseId');
    return this.#asistenteRepository.guardaLaPartida(ajustes);
  }

  /**
   * @param {string} quickMatchId
   * @param {string} participantId
   */
  async preparaUnSitio(quickMatchId, participantId) {
    exige(quickMatchId, 'quickMatchId');
    exige(participantId, 'participantId');
    return this.#asistenteRepository.preparaUnSitio(
      quickMatchId,
      participantId,
    );
  }

  /**
   * @param {string} quickMatchId
   * @param {string} participantId
   * @param {{firstName: string, lastName?: string|null, teeColor: string, teeGender?: string|null, team?: string|null}} datos
   */
  async confirmaElSitio(quickMatchId, participantId, datos) {
    exige(quickMatchId, 'quickMatchId');
    exige(participantId, 'participantId');
    const firstName = recorta(datos?.firstName);
    exige(firstName, 'firstName');
    exige(datos?.teeColor, 'teeColor');
    return this.#asistenteRepository.confirmaElSitio(
      quickMatchId,
      participantId,
      {
        firstName,
        lastName: recorta(datos.lastName),
        teeColor: datos.teeColor,
        teeGender: datos.teeGender ?? null,
        team: datos.team ?? null,
      },
    );
  }

  /**
   * @param {string} quickMatchId
   * @param {string} participantId
   */
  async quitaElSitio(quickMatchId, participantId) {
    exige(quickMatchId, 'quickMatchId');
    exige(participantId, 'participantId');
    return this.#asistenteRepository.quitaElSitio(quickMatchId, participantId);
  }

  /** @param {string} quickMatchId */
  async borraLaPartida(quickMatchId) {
    exige(quickMatchId, 'quickMatchId');
    return this.#asistenteRepository.borraLaPartida(quickMatchId);
  }
}

export default InvitarDesdeElAsistenteUseCase;
