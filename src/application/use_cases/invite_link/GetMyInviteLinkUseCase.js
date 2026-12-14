import { InviteTargetKind } from '../../../domain/value_objects/InviteLink';
import { repositorioDe } from './enlaceDelCreador';

/** @type {Set<string>} */
const DESTINOS = new Set(Object.values(InviteTargetKind));

/**
 * El enlace de invitación del creador para su torneo o su partida rápida; si
 * no tiene, la API lo crea (y gasta de los 100 nuevos del día).
 */
class GetMyInviteLinkUseCase {
  #inviteLinkRepository;

  constructor(dependencias) {
    this.#inviteLinkRepository = repositorioDe(
      'GetMyInviteLinkUseCase',
      dependencias,
    );
  }

  /**
   * @param {string} targetKind - Un valor de `InviteTargetKind`
   * @param {string} targetId
   * @throws {InviteLinkError}
   */
  async execute(targetKind, targetId) {
    if (!DESTINOS.has(targetKind)) throw new Error('Unknown targetKind');
    if (!targetId || typeof targetId !== 'string') {
      throw new Error('targetId is required');
    }
    return this.#inviteLinkRepository.getMine(targetKind, targetId);
  }
}

export default GetMyInviteLinkUseCase;
