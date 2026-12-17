import ApiCompartidoRepository from '../infrastructure/repositories/ApiCompartidoRepository';
import VerCompartidoUseCase from '../application/use_cases/share/VerCompartidoUseCase';

/**
 * Los casos de uso de lo compartido por WhatsApp (ADR-068 del backend), aparte
 * de la composition root del arranque, como `./enlacesDeInvitacion`: solo los
 * importa la página `/c/:token`, que se carga aparte, así que no pesan en el
 * arranque (#374).
 */
export const verCompartidoUseCase = new VerCompartidoUseCase({
  compartidoRepository: new ApiCompartidoRepository(),
});
