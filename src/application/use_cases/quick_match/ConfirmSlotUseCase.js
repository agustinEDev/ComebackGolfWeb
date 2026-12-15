import { dependenciaDe, exige } from './wizardSlots';

const recorta = (texto) =>
  typeof texto === 'string' && texto.trim() ? texto.trim() : null;

/**
 * Le pone nombre, barra y equipo al sitio de un invitado por WhatsApp
 * (ADR-067): sin ellos su enlace no vale. Solo eso viaja (su teléfono no).
 */
class ConfirmSlotUseCase {
  #reservedSlotRepository;

  /** @param {{reservedSlotRepository?: Object}} [dependencias] */
  constructor(dependencias) {
    this.#reservedSlotRepository = dependenciaDe(
      'ConfirmSlotUseCase',
      'reservedSlotRepository',
      dependencias,
    );
  }

  /**
   * @param {string} quickMatchId
   * @param {string} participantId
   * @param {{firstName: string, lastName?: string|null, teeColor: string, teeGender?: string|null, team?: string|null}} data
   */
  async execute(quickMatchId, participantId, data) {
    exige(quickMatchId, 'quickMatchId');
    exige(participantId, 'participantId');
    const firstName = recorta(data?.firstName);
    exige(firstName, 'firstName');
    exige(data?.teeColor, 'teeColor');
    return this.#reservedSlotRepository.confirm(quickMatchId, participantId, {
      firstName,
      lastName: recorta(data.lastName),
      teeColor: data.teeColor,
      teeGender: data.teeGender ?? null,
      team: data.team ?? null,
    });
  }
}

export default ConfirmSlotUseCase;
