import ApiInviteLinkRepository from '../infrastructure/repositories/ApiInviteLinkRepository';
import PreviewInviteLinkUseCase from '../application/use_cases/invite_link/PreviewInviteLinkUseCase';
import JoinByInviteLinkUseCase from '../application/use_cases/invite_link/JoinByInviteLinkUseCase';

/**
 * Los casos de uso de los enlaces de invitación por WhatsApp (ADR-066 del
 * backend), aparte de la composition root del arranque, como `./barras`: solo
 * los importa la página del enlace, que ya se carga aparte, así que no pesan en
 * el arranque (#374).
 */
const inviteLinkRepository = new ApiInviteLinkRepository();

export const previewInviteLinkUseCase = new PreviewInviteLinkUseCase({
  inviteLinkRepository,
});
export const joinByInviteLinkUseCase = new JoinByInviteLinkUseCase({
  inviteLinkRepository,
});
