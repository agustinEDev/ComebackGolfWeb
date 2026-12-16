import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { torneoAbiertoAlEnlace } from '../../domain/services/torneoAbiertoAlEnlace';
import EnrollmentStatus from '../../domain/value_objects/EnrollmentStatus';
import { InviteTargetKind } from '../../domain/value_objects/InviteLink';
import { Visibility } from '../../domain/value_objects/Visibility';
import InvitarPorWhatsApp from './InvitarPorWhatsApp';
import InvitarAUnoAlTorneo from './InvitarAUnoAlTorneo';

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
// Lo más que espera `setTimeout` (2^31 - 1 ms)
const ESPERA_MAXIMA = 2147483647;

const InvitarAlTorneo = ({
  competition,
  isCreator,
  enrollments,
  alCambiarLasInscripciones,
}) => {
  const { t } = useTranslation('invitations');
  // Si el plazo vence con la ficha abierta, se vuelve a mirar entonces: el
  // panel se va y no queda un botón que ya no vale. Uno que no se aplica
  // (reabierto a mano) no espera nada
  const [vueltas, setVueltas] = useState(0);
  const plazo =
    competition?.enrollmentDeadlineApplies === true
      ? new Date(competition.enrollmentDeadline ?? '').getTime()
      : Number.NaN;
  useEffect(() => {
    const falta = plazo - Date.now();
    if (Number.isNaN(falta) || falta < 0) return undefined;
    // `setTimeout` no espera más de ~24 días: si falta más, se vuelve a armar
    const id = setTimeout(
      () => setVueltas((n) => n + 1),
      Math.min(falta + 1, ESPERA_MAXIMA),
    );
    return () => clearTimeout(id);
  }, [plazo, vueltas]);

  if (!isCreator || !torneoAbiertoAlEnlace(competition, new Date()))
    return null;
  const privado = competition.visibility === Visibility.PRIVATE;
  const pendientesPorEnlace = enrollments.filter(
    (e) => e.status === EnrollmentStatus.REQUESTED && e.joinedViaLink,
  ).length;

  // Las dos (R11): a alguien, con su enlace personal; y el de grupo de siempre
  return (
    <>
      <InvitarAUnoAlTorneo
        key={`uno-${competition.id}`}
        competition={competition}
      />
      <InvitarPorWhatsApp
        key={competition.id}
        titulo={t('organiser.groupTitle')}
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
    </>
  );
};

export default InvitarAlTorneo;
