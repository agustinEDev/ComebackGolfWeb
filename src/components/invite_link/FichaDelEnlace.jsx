import { useTranslation } from 'react-i18next';
import { CalendarDays, Flag, Trophy, Users } from 'lucide-react';
import { diaCorto } from '../../utils/diaDeLaSesion';
import { TournamentType } from '../../domain/value_objects/TournamentType';
import { MatchFormat } from '../../domain/value_objects/MatchFormat';
import {
  InviteLinkState,
  InviteTargetKind,
} from '../../domain/value_objects/InviteLink';

// Las modalidades que tienen su nombre; otra (la de un partido libre) no se pinta
const MODALIDADES = [
  ...Object.values(TournamentType),
  ...Object.values(MatchFormat),
];

/**
 * El título de lo que se ofrece: el torneo o la partida por su nombre; una
 * partida sin nombre, por su campo. Uno anulado no dice nada de su destino.
 */
// Anulado o ya usado (ADR-067): solo su tipo y su estado, nada del destino
const SIN_DATOS = new Set([InviteLinkState.REVOKED, InviteLinkState.USED]);

const tituloDelEnlace = (vista, t) => {
  if (SIN_DATOS.has(vista.state)) return t('inviteLink.genericTitle');
  if (vista.targetName) return vista.targetName;
  if (vista.targetKind === InviteTargetKind.QUICK_MATCH) {
    return vista.courseName
      ? t('inviteLink.matchAt', { course: vista.courseName })
      : t('inviteLink.matchGeneric');
  }
  return t('inviteLink.genericTitle');
};

const Dato = ({ Icono, etiqueta, children }) => (
  <div className="min-w-0">
    <dt className="flex items-center gap-2 text-xs font-semibold tracking-wide text-tinta-suave uppercase">
      <Icono aria-hidden="true" className="size-4 shrink-0" />
      {etiqueta}
    </dt>
    <dd className="mt-0.5 break-words text-tinta">{children}</dd>
  </div>
);

/**
 * Quién invita. Uno personal es para una persona (ADR-067): «Ana te ha invitado
 * a la partida en Abama»; el de grupo, «Ana te invita».
 */
const quienInvita = (vista, t) => {
  if (!vista.personal) {
    return vista.inviterName
      ? t('inviteLink.invitedBy', { name: vista.inviterName })
      : t('inviteLink.invitedAnonymous');
  }
  const donde =
    vista.targetKind === InviteTargetKind.QUICK_MATCH && vista.courseName
      ? 'QUICK_MATCH'
      : vista.targetKind === InviteTargetKind.COMPETITION && vista.targetName
        ? 'COMPETITION'
        : 'generic';
  return t(
    `inviteLink.personal.${vista.inviterName ? 'by' : 'anonymous'}.${donde}`,
    {
      name: vista.inviterName,
      course: vista.courseName,
      competition: vista.targetName,
    },
  );
};

/**
 * La ficha de un enlace de invitación (W6): qué es, quién invita y lo justo del
 * torneo o la partida. Uno anulado, o uno personal ya usado, solo trae su tipo:
 * no se pinta nada más.
 */
const FichaDelEnlace = ({ vista }) => {
  const { t, i18n } = useTranslation('invitations');
  const anulado = SIN_DATOS.has(vista.state);
  const dia = anulado ? null : diaCorto(vista.date, i18n?.language);
  const modalidad = MODALIDADES.includes(vista.format) ? vista.format : null;
  const conPlazas =
    !anulado &&
    vista.state === InviteLinkState.OPEN &&
    typeof vista.freePlaces === 'number';

  return (
    <section className="rounded-tarjeta border border-contorno bg-tarjeta p-5">
      {Object.values(InviteTargetKind).includes(vista.targetKind) && (
        <p className="text-sm font-semibold text-tinta-suave">
          {t(`inviteLink.kind.${vista.targetKind}`)}
        </p>
      )}
      <h1 className="mt-1 break-words text-2xl font-bold text-tinta md:text-3xl">
        {tituloDelEnlace(vista, t)}
      </h1>
      {!anulado && (
        <p className="mt-2 break-words text-tinta">{quienInvita(vista, t)}</p>
      )}
      {!anulado && (dia || vista.courseName || modalidad) && (
        <dl className="mt-4 grid gap-3 sm:grid-cols-2">
          {dia && (
            <Dato Icono={CalendarDays} etiqueta={t('inviteLink.date')}>
              {dia}
            </Dato>
          )}
          {vista.courseName && (
            <Dato Icono={Flag} etiqueta={t('inviteLink.course')}>
              {vista.courseName}
            </Dato>
          )}
          {modalidad && (
            <Dato Icono={Trophy} etiqueta={t('inviteLink.format')}>
              {t(`inviteLink.formats.${modalidad}`)}
            </Dato>
          )}
        </dl>
      )}
      {conPlazas && (
        <p className="mt-4 flex items-center gap-2 font-semibold text-tinta">
          <Users aria-hidden="true" className="size-5 shrink-0" />
          {t('inviteLink.freePlaces', { count: vista.freePlaces })}
        </p>
      )}
      {!anulado && vista.requiresApproval && (
        <p className="mt-4 rounded-lg bg-aviso-suave px-3 py-2 text-sm text-tinta">
          {t('inviteLink.requiresApproval')}
        </p>
      )}
    </section>
  );
};

export default FichaDelEnlace;
