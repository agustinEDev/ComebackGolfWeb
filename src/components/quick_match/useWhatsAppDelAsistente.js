import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { creaElWhatsAppDelAsistente } from '../../composition/enlacesDeInvitacion';
import { idAleatorio } from '../../utils/idAleatorio';
import { compartirEnlace } from '../../utils/compartirEnlace';
import { mensajeDeLaInvitacion } from '../../utils/mensajeDeLaInvitacion';
import { registraElFallo } from '../../utils/registraElFallo';
import customToast from '../../utils/toast';

/**
 * «Añadir por WhatsApp» en el asistente de partida rápida (ADR-067): el
 * adaptador de React del servicio `asistenteDeWhatsApp`, que lo orquesta. Aquí
 * solo lo de la pantalla: su estado, el mensaje, abrir WhatsApp en el mismo
 * toque, los avisos, contar a Sentry lo que falla por detrás (sin datos de la
 * persona) y borrar lo guardado si el asistente se va sin empezar ni cancelar.
 *
 * @param {Object} opciones
 * @param {() => Object} opciones.ajustesDeLaPartida - Campo, formato, %, modo,
 *   barra de quien crea y nombre, sin el id
 * @param {string|null} opciones.campo - El nombre del campo, para el mensaje
 */
export const useWhatsAppDelAsistente = ({ ajustesDeLaPartida, campo }) => {
  const { t, i18n } = useTranslation('invitations');
  const [{ sitio, idGuardada }, setEstado] = useState({
    sitio: null,
    idGuardada: null,
  });
  const [asistente] = useState(() =>
    creaElWhatsAppDelAsistente({
      nuevoId: idAleatorio,
      alCambiar: setEstado,
      alFallarDeFondo: registraElFallo,
    }),
  );
  useEffect(() => () => asistente.alSalir(), [asistente]);

  /** El mensaje para ese invitado: se juega hoy, en el campo elegido. */
  const mensajeDe = (nombre) =>
    mensajeDeLaInvitacion(t, {
      nombre,
      campo,
      fecha: new Date(),
      idioma: i18n?.language,
    });

  /**
   * «Añadir y enviar», en el mismo toque: abre WhatsApp (la hoja de compartir,
   * o WhatsApp Web) con el mensaje y su enlace ya escritos, y el contacto se
   * elige en WhatsApp; a la vez confirma el sitio. Devuelve el id de su sitio, o `null` si
   * aún no está listo (y entonces no abre nada).
   *
   * @param {{firstName: string, lastName: string|null, teeColor: string, teeGender: string|null, team: string|null}} datos
   * @param {(participantId: string) => void} alFallar - Si no se pudo confirmar
   */
  const envia = (datos, alFallar) => {
    const nombre = [datos.firstName, datos.lastName].filter(Boolean).join(' ');
    const enviado = asistente.envia(datos, (participantId) => {
      // Sin nombre ni barra su enlace no vale: fuera de la lista y del servidor
      customToast.error(t('organiser.wizard.notSaved', { name: nombre }));
      alFallar(participantId);
    });
    if (!enviado) return null;
    compartirEnlace({ texto: mensajeDe(nombre), url: enviado.url }).then(
      (como) => {
        // Desde su fila, «Volver a enviar» lo intenta otra vez
        if (como === 'fallo') customToast.error(t('organiser.shareFailed'));
      },
    );
    return enviado.participantId;
  };

  return {
    sitio,
    hayGuardada: idGuardada !== null,
    idGuardada,
    mensajeDe,
    idParaEmpezar: asistente.idParaEmpezar,
    empieza: asistente.empieza,
    quizaEmpezo: asistente.quizaEmpezo,
    noEmpezo: asistente.noEmpezo,
    empezo: asistente.empezo,
    bloqueada: asistente.bloqueada,
    // Con los ajustes de ahora: si cambiaron, otra partida guardada
    abre: (conInvitados, equipo = null) =>
      asistente.abre(conInvitados, ajustesDeLaPartida(), equipo),
    cierra: asistente.cierra,
    reintenta: (conInvitados, equipo = null) =>
      asistente.reintenta(conInvitados, ajustesDeLaPartida(), equipo),
    envia,
    quita: asistente.quita,
    antesDeEmpezar: asistente.antesDeEmpezar,
    borra: asistente.borra,
  };
};
