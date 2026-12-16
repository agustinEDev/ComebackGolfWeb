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
   * @param {string|null} [personalFor] - El hueco o la invitación del enlace
   *   personal (ADR-067); sin él, el de grupo
   * @throws {InviteLinkError}
   */
  async execute(targetKind, targetId, personalFor = null) {
    if (!DESTINOS.has(targetKind)) throw new Error('Unknown targetKind');
    if (!targetId || typeof targetId !== 'string') {
      throw new Error('targetId is required');
    }
    if (
      personalFor !== null &&
      (typeof personalFor !== 'string' || !personalFor)
    )
      throw new Error('personalFor must be an id');
    return this.#inviteLinkRepository.getMine(
      targetKind,
      targetId,
      personalFor,
    );
  }
}

export default GetMyInviteLinkUseCase;
