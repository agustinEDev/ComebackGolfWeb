import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookUser } from 'lucide-react';
import { AL_PASAR } from '../ui/clasesDeComportamiento';
import { sendPersonalInvitationUseCase } from '../../composition/enlacesDeInvitacion';
import { InviteTargetKind } from '../../domain/value_objects/InviteLink';
import { eligeDeLaAgenda, hayAgenda } from '../../utils/agendaDelTelefono';
import { esFalloDeRed } from '../../utils/sinCobertura';
import InvitadoPorWhatsApp from './InvitadoPorWhatsApp';

const BOTON = `inline-flex min-h-11 items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-tinta border-[1.5px] border-tinta bg-fondo rounded-boton disabled:opacity-50 ${AL_PASAR}`;

/**
 * «Invitar a alguien por WhatsApp» en la ficha del torneo (R11, ADR-067): su
 * nombre (en Chrome de Android, también de la agenda, con su teléfono) crea
 * una invitación personal; después, «Enviar por WhatsApp» le manda su enlace
 * personal. La invitación sale también en la lista del organizador, con su
 * nombre. Las de esta visita se quedan aquí para volver a enviarlas.
 *
 * @param {{competition: {id: string, name: string}}} props
 */
const InvitarAUnoAlTorneo = ({ competition }) => {
  const { t } = useTranslation('invitations');
  const titulo = useId();
  const campo = useId();
  const [nombre, setNombre] = useState('');
  // El de la agenda, solo en memoria
  const [telefono, setTelefono] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState(null);
  const [invitados, setInvitados] = useState([]);

  const crear = async (evento) => {
    evento.preventDefault();
    const limpio = nombre.trim();
    if (!limpio) {
      setFallo('organiser.personal.errors.name');
      return;
    }
    setEnviando(true);
    setFallo(null);
    try {
      const invitacion = await sendPersonalInvitationUseCase.execute(
        competition.id,
        limpio,
      );
      setInvitados((antes) => [
        ...antes,
        {
          id: invitacion.id,
          nombre: invitacion.inviteeName ?? limpio,
          telefono,
        },
      ]);
      setNombre('');
      setTelefono(null);
    } catch (error) {
      setFallo(
        esFalloDeRed(error)
          ? 'organiser.errors.offline'
          : 'organiser.errors.generic',
      );
    } finally {
      setEnviando(false);
    }
  };

  const deLaAgenda = () =>
    eligeDeLaAgenda().then((contacto) => {
      if (!contacto) return;
      setNombre(
        [contacto.firstName, contacto.lastName].filter(Boolean).join(' '),
      );
      setTelefono(contacto.telefono);
    });

  return (
    <section
      aria-labelledby={titulo}
      data-testid="invitar-a-uno-al-torneo"
      className="mx-4 my-2 rounded-tarjeta border border-contorno bg-tarjeta p-4"
    >
      <h2 id={titulo} className="text-base font-semibold text-tinta">
        {t('organiser.personal.title')}
      </h2>
      <p className="mt-1 text-sm text-tinta-suave">
        {t('organiser.personal.hint')}
      </p>
      <form onSubmit={crear} className="mt-3 flex flex-col gap-2">
        <label htmlFor={campo} className="text-sm font-medium text-tinta">
          {t('organiser.personal.nameLabel')}
        </label>
        <input
          id={campo}
          type="text"
          value={nombre}
          maxLength={100}
          onChange={(e) => {
            setNombre(e.target.value);
            setFallo(null);
          }}
          className="bg-fondo px-3 py-2 border border-borde rounded-md text-sm text-tinta focus:outline-none focus:ring-2 focus:ring-tinta"
        />
        {hayAgenda() && (
          <button type="button" onClick={deLaAgenda} className={BOTON}>
            <BookUser aria-hidden="true" className="size-4" />
            {t('organiser.personal.pickContact')}
          </button>
        )}
        {fallo && (
          <p role="alert" className="text-sm text-error">
            {t(fallo)}
          </p>
        )}
        <button
          type="submit"
          disabled={enviando}
          className="inline-flex min-h-11 items-center justify-center px-3 py-2 text-sm font-semibold text-sobre-contraste bg-contraste rounded-boton disabled:opacity-50 hover:opacity-90"
        >
          {enviando
            ? t('organiser.personal.creating')
            : t('organiser.personal.create')}
        </button>
      </form>
      {invitados.length > 0 && (
        <ul className="mt-4 flex flex-col gap-4">
          {invitados.map((inv) => (
            <InvitadoPorWhatsApp
              key={inv.id}
              targetKind={InviteTargetKind.COMPETITION}
              targetId={competition.id}
              personalFor={inv.id}
              nombre={inv.nombre}
              mensaje={t('organiser.personal.messageCompetition', {
                name: inv.nombre,
                competition: competition.name,
              })}
              telefono={inv.telefono}
              conSacarOtro={false}
            />
          ))}
        </ul>
      )}
    </section>
  );
};

export default InvitarAUnoAlTorneo;
