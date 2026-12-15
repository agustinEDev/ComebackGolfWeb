import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getMyInviteLinkUseCase,
  invitarDesdeElAsistenteUseCase,
} from '../../composition/enlacesDeInvitacion';
import { InviteTargetKind } from '../../domain/value_objects/InviteLink';
import { idAleatorio } from '../../utils/idAleatorio';
import {
  compartirEnlace,
  direccionDeWhatsApp,
  numeroDeWhatsApp,
} from '../../utils/compartirEnlace';
import { mensajeDeLaInvitacion } from '../../utils/mensajeDeLaInvitacion';
import customToast from '../../utils/toast';

/** Lo que pasa en segundo plano y no tiene arreglo aquí: no se dice nada. */
const sinAviso = () => {};

/**
 * «Añadir por WhatsApp» en el asistente de partida rápida (ADR-067; Agustín,
 * 15 dic 2026). Al ABRIR el formulario, por detrás: la partida se guarda SIN
 * EMPEZAR (si no lo estaba ya), se prepara un sitio con el id que genera la web
 * y se pide su enlace personal. «Añadir y enviar» abre WhatsApp en ese mismo
 * toque, con la dirección ya hecha (tras un `await` el navegador lo bloquea), y
 * a la vez le pone nombre y barra al sitio. Cerrar sin enviar quita el sitio.
 *
 * La partida guardada solo vale mientras haya invitados por WhatsApp: sin
 * ellos, sus ajustes pueden haber cambiado, así que se borra y se guarda otra
 * al volver a abrir, y «Confirmar e iniciar» crea una nueva.
 *
 * @param {Object} opciones
 * @param {() => Object} opciones.ajustesDeLaPartida - Campo, formato, %, modo,
 *   barra de quien crea y nombre, sin el id
 * @param {string|null} opciones.campo - El nombre del campo, para el mensaje
 */
export const useWhatsAppDelAsistente = ({ ajustesDeLaPartida, campo }) => {
  const { t, i18n } = useTranslation('invitations');
  // La partida guardada: su id y la promesa de guardarla
  const guardada = useRef(null);
  const [idGuardada, setIdGuardada] = useState(null);
  // El sitio del formulario abierto: preparando, listo (con su enlace) o fallo
  const [sitio, setSitio] = useState(null);
  const turno = useRef(0);

  const olvidaLaGuardada = () => {
    const antes = guardada.current;
    guardada.current = null;
    setIdGuardada(null);
    return antes;
  };

  const guarda = (conInvitados) => {
    if (guardada.current && conInvitados) return guardada.current.promesa;
    const vieja = olvidaLaGuardada();
    if (vieja)
      vieja.promesa
        .then((id) => invitarDesdeElAsistenteUseCase.borraLaPartida(id))
        .catch(sinAviso);
    const id = idAleatorio();
    const promesa = invitarDesdeElAsistenteUseCase
      .guardaLaPartida({ ...ajustesDeLaPartida(), quickMatchId: id })
      .then(() => id);
    guardada.current = { id, promesa };
    setIdGuardada(id);
    // Si no se pudo guardar, la siguiente vez se intenta otra
    promesa.catch(() => {
      if (guardada.current?.id === id) olvidaLaGuardada();
    });
    return promesa;
  };

  const prepara = (conInvitados) => {
    const participantId = idAleatorio();
    const este = ++turno.current;
    const esEste = () => turno.current === este;
    setSitio({ participantId, estado: 'preparando', url: null });
    guarda(conInvitados)
      .then(async (id) => {
        await invitarDesdeElAsistenteUseCase.preparaUnSitio(id, participantId);
        return getMyInviteLinkUseCase.execute(
          InviteTargetKind.QUICK_MATCH,
          id,
          participantId,
        );
      })
      .then(
        (enlace) => {
          if (esEste())
            setSitio({ participantId, estado: 'listo', url: enlace.url });
        },
        () => {
          if (esEste()) setSitio({ participantId, estado: 'fallo', url: null });
        },
      );
  };

  /** El mensaje para ese invitado: se juega hoy, en el campo elegido. */
  const mensajeDe = (nombre) =>
    mensajeDeLaInvitacion(t, {
      nombre,
      campo,
      fecha: new Date(),
      idioma: i18n?.language,
    });

  /**
   * Abre el formulario: prepara su sitio, si no lo tiene ya.
   * @param {boolean} conInvitados - Si hay ya invitados por WhatsApp
   */
  const abre = (conInvitados) => {
    if (!sitio) prepara(conInvitados);
  };

  /** Lo cierra sin enviar: su sitio se quita. */
  const cierra = () => {
    if (!sitio) return;
    turno.current += 1;
    const { participantId } = sitio;
    setSitio(null);
    guardada.current?.promesa
      .then((id) =>
        invitarDesdeElAsistenteUseCase.quitaElSitio(id, participantId),
      )
      .catch(sinAviso);
  };

  /** Vuelve a prepararlo tras un fallo. */
  const reintenta = (conInvitados) => {
    cierra();
    prepara(conInvitados);
  };

  /**
   * «Añadir y enviar», en el mismo toque: abre WhatsApp con su enlace (al chat
   * de su teléfono si lo lleva con prefijo de país; si no, la hoja de
   * compartir) y confirma el sitio con su nombre y su barra. Devuelve el id de
   * su sitio, o `null` si aún no está listo (y entonces no abre nada).
   *
   * @param {{firstName: string, lastName: string|null, teeColor: string, teeGender: string|null, team: string|null, telefono?: string|null}} datos
   * @param {(participantId: string) => void} alFallar - Si no se pudo confirmar
   */
  const envia = (datos, alFallar) => {
    if (sitio?.estado !== 'listo') return null;
    const { participantId, url } = sitio;
    const nombre = [datos.firstName, datos.lastName].filter(Boolean).join(' ');
    const mensaje = mensajeDe(nombre);
    const numero = numeroDeWhatsApp(datos.telefono);
    if (numero) {
      globalThis.open(
        direccionDeWhatsApp(mensaje, url, numero),
        '_blank',
        'noopener,noreferrer',
      );
    } else {
      compartirEnlace({ texto: mensaje, url }).then((como) => {
        if (como === 'fallo') customToast.error(t('organiser.shareFailed'));
      });
    }
    turno.current += 1;
    setSitio(null);
    const id = guardada.current.id;
    invitarDesdeElAsistenteUseCase
      .confirmaElSitio(id, participantId, datos)
      .catch(() => {
        // Sin nombre ni barra su enlace no vale: fuera de la lista y del servidor
        customToast.error(t('organiser.wizard.notSaved', { name: nombre }));
        invitarDesdeElAsistenteUseCase
          .quitaElSitio(id, participantId)
          .catch(sinAviso);
        alFallar(participantId);
      });
    return participantId;
  };

  /** Quita de la partida guardada a un invitado por WhatsApp de la lista. */
  const quita = (participantId) => {
    guardada.current?.promesa
      .then((id) =>
        invitarDesdeElAsistenteUseCase.quitaElSitio(id, participantId),
      )
      .catch(sinAviso);
  };

  /**
   * Borra la partida guardada (cancelar el asistente): con ella, sus sitios y
   * sus enlaces. Resuelve cuando el servidor contesta.
   */
  const borra = () => {
    const vieja = olvidaLaGuardada();
    turno.current += 1;
    setSitio(null);
    if (!vieja) return Promise.resolve();
    return vieja.promesa.then((id) =>
      invitarDesdeElAsistenteUseCase.borraLaPartida(id),
    );
  };

  return {
    sitio,
    hayGuardada: idGuardada !== null,
    idGuardada,
    mensajeDe,
    // Con invitados se empieza la guardada; sin ellos, una nueva
    idParaEmpezar: (conInvitados) => (conInvitados ? idGuardada : null),
    abre,
    cierra,
    reintenta,
    envia,
    quita,
    borra,
  };
};
