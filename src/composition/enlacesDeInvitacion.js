import ApiInviteLinkRepository from '../infrastructure/repositories/ApiInviteLinkRepository';
import ApiReservedSlotRepository from '../infrastructure/repositories/ApiReservedSlotRepository';
import ApiPersonalInvitationRepository from '../infrastructure/repositories/ApiPersonalInvitationRepository';
import ApiAsistenteRepository from '../infrastructure/repositories/ApiAsistenteRepository';
import PreviewInviteLinkUseCase from '../application/use_cases/invite_link/PreviewInviteLinkUseCase';
import JoinByInviteLinkUseCase from '../application/use_cases/invite_link/JoinByInviteLinkUseCase';
import GetMyInviteLinkUseCase from '../application/use_cases/invite_link/GetMyInviteLinkUseCase';
import RotateInviteLinkUseCase from '../application/use_cases/invite_link/RotateInviteLinkUseCase';
import SetInviteLinkApprovalUseCase from '../application/use_cases/invite_link/SetInviteLinkApprovalUseCase';
import ReleaseReservedSlotUseCase from '../application/use_cases/quick_match/ReleaseReservedSlotUseCase';
import SetQuickMatchParticipantTeamUseCase from '../application/use_cases/quick_match/SetQuickMatchParticipantTeamUseCase';
import SendPersonalInvitationUseCase from '../application/use_cases/invitation/SendPersonalInvitationUseCase';
import InvitarDesdeElAsistenteUseCase from '../application/use_cases/quick_match/InvitarDesdeElAsistenteUseCase';

/**
 * Los casos de uso de los enlaces de invitación por WhatsApp (ADR-066 del
 * backend), aparte de la composition root del arranque, como `./barras`: solo
 * los importan la página del enlace y las piezas del creador (la ficha del
 * torneo y la partida rápida), que ya se cargan aparte, así que no pesan en el
 * arranque (#374).
 */
const inviteLinkRepository = new ApiInviteLinkRepository();
const reservedSlotRepository = new ApiReservedSlotRepository();

export const previewInviteLinkUseCase = new PreviewInviteLinkUseCase({
  inviteLinkRepository,
});
export const joinByInviteLinkUseCase = new JoinByInviteLinkUseCase({
  inviteLinkRepository,
});

// Los del creador: su enlace, sacar otro y aprobar cada entrada
export const getMyInviteLinkUseCase = new GetMyInviteLinkUseCase({
  inviteLinkRepository,
});
export const rotateInviteLinkUseCase = new RotateInviteLinkUseCase({
  inviteLinkRepository,
});
export const setInviteLinkApprovalUseCase = new SetInviteLinkApprovalUseCase({
  inviteLinkRepository,
});

// Los huecos y los equipos de quien entra por el enlace de una partida rápida
export const releaseReservedSlotUseCase = new ReleaseReservedSlotUseCase({
  reservedSlotRepository,
});
export const setQuickMatchParticipantTeamUseCase =
  new SetQuickMatchParticipantTeamUseCase({ reservedSlotRepository });

// La invitación personal a un torneo, la de su enlace de WhatsApp (ADR-067)
export const sendPersonalInvitationUseCase = new SendPersonalInvitationUseCase({
  personalInvitationRepository: new ApiPersonalInvitationRepository(),
});

// Invitar por WhatsApp desde el asistente de partida rápida (ADR-067)
export const invitarDesdeElAsistenteUseCase =
  new InvitarDesdeElAsistenteUseCase({
    asistenteRepository: new ApiAsistenteRepository(),
  });
