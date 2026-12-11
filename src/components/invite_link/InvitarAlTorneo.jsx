import { useTranslation } from 'react-i18next';
import { torneoAbiertoAlEnlace } from '../../domain/services/torneoAbiertoAlEnlace';
import EnrollmentStatus from '../../domain/value_objects/EnrollmentStatus';
import { InviteTargetKind } from '../../domain/value_objects/InviteLink';
import { Visibility } from '../../domain/value_objects/Visibility';
import InvitarPorWhatsApp from './InvitarPorWhatsApp';

/**
 * «Invitar por WhatsApp» en la ficha de un torneo (W1, W2): solo para quien lo
 * creó y mientras el torneo admite entrar por el enlace (abierto, sin equipos
 * formados y en plazo): si no, ni se pide el enlace. En uno privado, el
 * interruptor de aprobar cada entrada, con las solicitudes que llegaron por el
 * enlace.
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
  if (!isCreator || !torneoAbiertoAlEnlace(competition, new Date()))
    return null;
  const privado = competition.visibility === Visibility.PRIVATE;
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
