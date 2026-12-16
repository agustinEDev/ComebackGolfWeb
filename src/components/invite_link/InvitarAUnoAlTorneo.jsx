import { useId, useState } from 'react';
import { BOTON_DE_WHATSAPP } from '../ui/clasesDeComportamiento';
import { useTranslation } from 'react-i18next';
import { sendPersonalInvitationUseCase } from '../../composition/enlacesDeInvitacion';
import { InviteTargetKind } from '../../domain/value_objects/InviteLink';
import { esFalloDeRed } from '../../utils/sinCobertura';
import {
  avisoDelLimiteDeInvitaciones,
  mensajeDelTorneo,
} from '../../utils/mensajeDeLaInvitacion';
import InvitadoPorWhatsApp, { BotonDeLaAgenda } from './InvitadoPorWhatsApp';
import AvisoVerificaParaLlegarAOtros from '../auth/AvisoVerificaParaLlegarAOtros';
import { useAuth } from '../../hooks/useAuth';
import { useCorreoVerificado } from '../../hooks/useCorreoVerificado';

// Sin el correo verificado la API no deja crearla (B-17): su aviso, con el
// botón de reenviar, y no un fallo que reintentar
const SIN_VERIFICAR = 'EMAIL_NOT_VERIFIED';

/**
 * «Invitar a alguien por WhatsApp» en la ficha del torneo (R11, ADR-067): su
 * nombre (en Chrome de Android, también de la agenda; solo el nombre) crea
 * una invitación personal; después, «Enviar por WhatsApp» le manda su enlace
 * personal. La invitación sale también en la lista del organizador, con su
 * nombre. Las de esta visita se quedan aquí para volver a enviarlas.
 *
 * @param {{competition: {id: string, name: string}}} props
 */
const InvitarAUnoAlTorneo = ({ competition }) => {
  const { t } = useTranslation('invitations');
  const { user } = useAuth();
  // Como al invitar desde la lista: si la copia dice que no, se pregunta antes
  const { sinVerificar, confirma } = useCorreoVerificado();
  const titulo = useId();
  const campo = useId();
  const [nombre, setNombre] = useState('');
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
    setFallo(null);
    const verificado = sinVerificar ? await confirma() : true;
    // Un segundo toque mientras se pregunta no cuenta
    if (verificado === null) return;
    if (!verificado) {
      setFallo(SIN_VERIFICAR);
      return;
    }
    setEnviando(true);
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
        },
      ]);
      setNombre('');
    } catch (error) {
      // El freno de invitaciones (429), con la misma frase que por correo
      const limite = avisoDelLimiteDeInvitaciones(error);
      if (error?.errorCode === SIN_VERIFICAR) setFallo(SIN_VERIFICAR);
      else if (limite) setFallo(limite);
      else
        setFallo(
          esFalloDeRed(error)
            ? 'organiser.errors.offline'
            : 'organiser.errors.generic',
        );
    } finally {
      setEnviando(false);
    }
  };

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
          // Mientras se crea, el nombre no cambia: es el que se manda
          disabled={enviando}
          onChange={(e) => {
            setNombre(e.target.value);
            setFallo(null);
          }}
          className="bg-fondo px-3 py-2 border border-borde rounded-md text-sm text-tinta focus:outline-none focus:ring-2 focus:ring-tinta"
        />
        <BotonDeLaAgenda
          disabled={enviando}
          etiqueta={t('organiser.personal.pickContact')}
          alElegir={(contacto) =>
            setNombre(
              [contacto.firstName, contacto.lastName].filter(Boolean).join(' '),
            )
          }
        />
        {fallo === SIN_VERIFICAR && (
          <AvisoVerificaParaLlegarAOtros correo={user?.email} />
        )}
        {fallo && fallo !== SIN_VERIFICAR && (
          <p role="alert" className="text-sm text-error">
            {typeof fallo === 'string'
              ? t(fallo)
              : t(fallo.clave, fallo.opciones)}
          </p>
        )}
        <button type="submit" disabled={enviando} className={BOTON_DE_WHATSAPP}>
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
              mensaje={mensajeDelTorneo(t, {
                nombre: inv.nombre,
                torneo: competition.name,
              })}
            />
          ))}
        </ul>
      )}
    </section>
  );
};

export default InvitarAUnoAlTorneo;
