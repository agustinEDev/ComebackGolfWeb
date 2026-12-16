import ApiInviteLinkRepository from '../infrastructure/repositories/ApiInviteLinkRepository';
import ApiReservedSlotRepository from '../infrastructure/repositories/ApiReservedSlotRepository';
import ApiPersonalInvitationRepository from '../infrastructure/repositories/ApiPersonalInvitationRepository';
import ApiPendingQuickMatchRepository from '../infrastructure/repositories/ApiPendingQuickMatchRepository';
import CachedInviteLinkRepository from '../infrastructure/repositories/CachedInviteLinkRepository';
import PreviewInviteLinkUseCase from '../application/use_cases/invite_link/PreviewInviteLinkUseCase';
import JoinByInviteLinkUseCase from '../application/use_cases/invite_link/JoinByInviteLinkUseCase';
import GetMyInviteLinkUseCase from '../application/use_cases/invite_link/GetMyInviteLinkUseCase';
import RotateInviteLinkUseCase from '../application/use_cases/invite_link/RotateInviteLinkUseCase';
import SetInviteLinkApprovalUseCase from '../application/use_cases/invite_link/SetInviteLinkApprovalUseCase';
import ReleaseReservedSlotUseCase from '../application/use_cases/quick_match/ReleaseReservedSlotUseCase';
import SetQuickMatchParticipantTeamUseCase from '../application/use_cases/quick_match/SetQuickMatchParticipantTeamUseCase';
import SendPersonalInvitationUseCase from '../application/use_cases/invitation/SendPersonalInvitationUseCase';
import SavePendingQuickMatchUseCase from '../application/use_cases/quick_match/SavePendingQuickMatchUseCase';
import DeletePendingQuickMatchUseCase from '../application/use_cases/quick_match/DeletePendingQuickMatchUseCase';
import ReserveSlotUseCase from '../application/use_cases/quick_match/ReserveSlotUseCase';
import ConfirmSlotUseCase from '../application/use_cases/quick_match/ConfirmSlotUseCase';
import RemoveSlotUseCase from '../application/use_cases/quick_match/RemoveSlotUseCase';
import { creaElAsistenteDeWhatsApp } from '../application/services/asistenteDeWhatsApp';

import { InviteTargetKind } from '../domain/value_objects/InviteLink';
/**
 * Los casos de uso de los enlaces de invitación por WhatsApp (ADR-066 del
 * backend), aparte de la composition root del arranque, como `./barras`: solo
 * los importan la página del enlace y las piezas del creador (la ficha del
 * torneo y la partida rápida), que ya se cargan aparte, así que no pesan en el
 * arranque (#374).
 */
// Los enlaces personales, guardados un rato y de tres en tres (ADR-067)
const inviteLinkRepository = new CachedInviteLinkRepository(
  new ApiInviteLinkRepository(),
);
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

// Los huecos y los equipos de quien entra por el enlace de una partida rápida.
// El enlace personal de un sitio con su estado de ahora, sin lo guardado:
// el de un sitio que vuelve a estar libre pudo gastarse o cambiar
export const getFreshMyInviteLinkUseCase = {
  execute: (targetKind, targetId, personalFor) => {
    inviteLinkRepository.olvida(targetKind, targetId, personalFor);
    return getMyInviteLinkUseCase.execute(targetKind, targetId, personalFor);
  },
};

// Liberar uno olvida el enlace guardado de su SITIO (su estado cambia): solo
// ese. El sitio, por `slotId` (el id de quien lo ocupó es el de su cuenta)
const liberar = new ReleaseReservedSlotUseCase({ reservedSlotRepository });
export const releaseReservedSlotUseCase = {
  execute: (quickMatchId, participantId, slotId = null) =>
    liberar.execute(quickMatchId, participantId).finally(() =>
      inviteLinkRepository.olvida(
        InviteTargetKind.QUICK_MATCH,
        quickMatchId,
        // Sin el id del sitio (lo libera quien no lo pasa), el suyo: es el
        // del sitio cuando nadie lo ocupaba con su cuenta
        slotId ?? participantId,
      ),
    ),
};
export const setQuickMatchParticipantTeamUseCase =
  new SetQuickMatchParticipantTeamUseCase({ reservedSlotRepository });

// La invitación personal a un torneo, la de su enlace de WhatsApp (ADR-067)
export const sendPersonalInvitationUseCase = new SendPersonalInvitationUseCase({
  personalInvitationRepository: new ApiPersonalInvitationRepository(),
});

// Invitar por WhatsApp desde el asistente de partida rápida (ADR-067): un
// caso de uso por paso, y el servicio que los orquesta
const pendingQuickMatchRepository = new ApiPendingQuickMatchRepository();
const casosDelAsistente = {
  guardaLaPartida: new SavePendingQuickMatchUseCase({
    pendingQuickMatchRepository,
  }),
  borraLaPartida: new DeletePendingQuickMatchUseCase({
    pendingQuickMatchRepository,
  }),
  preparaUnSitio: new ReserveSlotUseCase({ reservedSlotRepository }),
  confirmaElSitio: new ConfirmSlotUseCase({ reservedSlotRepository }),
  quitaElSitio: new RemoveSlotUseCase({ reservedSlotRepository }),
  enlacePersonal: getMyInviteLinkUseCase,
};

/**
 * El asistente de WhatsApp de un asistente de partida rápida, con sus casos
 * de uso (`application/services/asistenteDeWhatsApp`).
 *
 * @param {Omit<Parameters<typeof creaElAsistenteDeWhatsApp>[0], 'casos'>} opciones
 */
export const creaElWhatsAppDelAsistente = (opciones) =>
  creaElAsistenteDeWhatsApp({ casos: casosDelAsistente, ...opciones });
