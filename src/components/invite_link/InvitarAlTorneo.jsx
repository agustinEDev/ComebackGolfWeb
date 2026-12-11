import { useTranslation } from 'react-i18next';
import { CompetitionStatusEnum } from '../../domain/value_objects/CompetitionStatus';
import EnrollmentStatus from '../../domain/value_objects/EnrollmentStatus';
import { InviteTargetKind } from '../../domain/value_objects/InviteLink';
import { Visibility } from '../../domain/value_objects/Visibility';
import InvitarPorWhatsApp from './InvitarPorWhatsApp';

/**
 * «Invitar por WhatsApp» en la ficha de un torneo (W1, W2): solo para quien lo
 * creó y mientras admite inscripciones (abierto); con equipos formados o el
 * plazo vencido, la API lo dice a quien entre. En uno privado, el interruptor
 * de aprobar cada entrada, con las solicitudes que llegaron por el enlace.
 *
 * @param {Object} props
 * @param {Object} props.competition
 * @param {boolean} props.isCreator
 * @param {Array} props.enrollments
 * @param {() => void} props.alCambiarLasInscripciones - Releer la ficha
 */
const InvitarAlTorneo = ({
  competition,
  isCreator,
  enrollments,
  alCambiarLasInscripciones,
}) => {
  const { t } = useTranslation('invitations');
  if (!isCreator || competition?.status !== CompetitionStatusEnum.ACTIVE)
    return null;
  const privado = competition.visibility !== Visibility.PUBLIC;
  const pendientesPorEnlace = enrollments.filter(
    (e) => e.status === EnrollmentStatus.REQUESTED && e.joinedViaLink,
  ).length;

  return (
    <InvitarPorWhatsApp
      key={competition.id}
      targetKind={InviteTargetKind.COMPETITION}
      targetId={competition.id}
      mensaje={t('organiser.message.COMPETITION', { name: competition.name })}
      pista={t('organiser.hint')}
      pistaConAprobacion={t('organiser.hintApproval')}
      conAprobacion={privado}
      pendientesPorEnlace={pendientesPorEnlace}
      alApagarLaAprobacion={(entraron) => {
        if (entraron > 0) alCambiarLasInscripciones();
      }}
    />
  );
};

export default InvitarAlTorneo;
