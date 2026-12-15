import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invitarDesdeElAsistenteUseCase } from '../../composition/enlacesDeInvitacion';
import { InviteTargetKind } from '../../domain/value_objects/InviteLink';
import { idAleatorio } from '../../utils/idAleatorio';
import { enviaPorWhatsApp } from '../../utils/compartirEnlace';
import { enlacePersonal } from '../invite_link/enlacesPersonales';
import { mensajeDeLaInvitacion } from '../../utils/mensajeDeLaInvitacion';
import customToast from '../../utils/toast';

/** Lo que pasa en segundo plano y no tiene arreglo aquí: no se dice nada. */
const sinAviso = () => {};

// Un sitio que ya no existe (otro lo quitó, o se borró la partida) ya está quitado
const yaNoEsta = (error) => error?.status === 404;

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
 * Un sitio que se cierra mientras se prepara lo quita la propia preparación;
 * uno que no se pudo quitar (dos intentos) queda pendiente y se quita antes de
 * empezar, que si no daría SLOT_NOT_CONFIRMED. Empezar espera también a las
 * confirmaciones en vuelo.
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
  // Los sitios ya preparados en el servidor (sin enviar), los que no se
  // pudieron quitar y las confirmaciones en vuelo
  const preparados = useRef(new Set());
  const pendientesDeQuitar = useRef(new Map());
  // Las confirmaciones en vuelo, por sitio, y los que se quitaron a propósito
  // (de la lista) mientras se confirmaban
  const confirmando = useRef(new Map());
  const quitadosAProposito = useRef(new Set());
  // Si la guardada se mandó a empezar y no se sabe si empezó: no se borra, y
  // se vuelve a intentar con ella. Y si se está borrando o ya se empezó
  const quizaEmpezada = useRef(false);
  const borrando = useRef(false);
  const empezada = useRef(false);

  const olvidaLaGuardada = () => {
    const antes = guardada.current;
    guardada.current = null;
    setIdGuardada(null);
    return antes;
  };

  /** Quita un sitio: dos intentos; si no, pendiente para antes de empezar. */
  const quitaElSitio = (id, participantId) => {
    preparados.current.delete(participantId);
    const intenta = () =>
      invitarDesdeElAsistenteUseCase.quitaElSitio(id, participantId);
    return intenta()
      .catch((error) => (yaNoEsta(error) ? undefined : intenta()))
      .then(
        () => pendientesDeQuitar.current.delete(participantId),
        (error) => {
          if (!yaNoEsta(error))
            pendientesDeQuitar.current.set(participantId, id);
        },
      );
  };

  const guarda = (conInvitados) => {
    if (guardada.current && (conInvitados || quizaEmpezada.current))
      return guardada.current.promesa;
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
        // Cerrado antes de preparar el sitio: no se prepara
        if (!esEste()) return null;
        await invitarDesdeElAsistenteUseCase.preparaUnSitio(id, participantId);
        preparados.current.add(participantId);
        // Cerrado mientras se preparaba: se quita aquí mismo
        if (!esEste()) {
          quitaElSitio(id, participantId);
          return null;
        }
        const enlace = await enlacePersonal(
          InviteTargetKind.QUICK_MATCH,
          id,
          participantId,
        );
        if (!esEste()) {
          quitaElSitio(id, participantId);
          return null;
        }
        return enlace;
      })
      .then(
        (enlace) => {
          if (enlace && esEste())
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

  /**
   * Lo cierra sin enviar: su sitio se quita. Si aún se estaba preparando, lo
   * quita la preparación al terminar.
   */
  const cierra = () => {
    if (!sitio) return;
    turno.current += 1;
    const { participantId, estado } = sitio;
    setSitio(null);
    // Preparándose, lo quita la propia preparación al ver que se cerró
    if (estado === 'preparando' || !preparados.current.has(participantId))
      return;
    guardada.current?.promesa
      .then((id) => quitaElSitio(id, participantId))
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
    enviaPorWhatsApp({
      texto: mensajeDe(nombre),
      url,
      telefono: datos.telefono,
    }).then((como) => {
      // Desde su fila, «Volver a enviar» lo intenta otra vez
      if (como === 'fallo') customToast.error(t('organiser.shareFailed'));
    });
    turno.current += 1;
    setSitio(null);
    preparados.current.delete(participantId);
    const id = guardada.current.id;
    // Su teléfono, solo para abrir su chat: al servidor nunca
    const { firstName, lastName, teeColor, teeGender, team } = datos;
    const paraElServidor = { firstName, lastName, teeColor, teeGender, team };
    const confirmacion = invitarDesdeElAsistenteUseCase
      .confirmaElSitio(id, participantId, paraElServidor)
      .catch(() => {
        // Ya lo quitó quien crea: lo quita `quita`, sin aviso
        if (quitadosAProposito.current.has(participantId)) return undefined;
        // Sin nombre ni barra su enlace no vale: fuera de la lista y del servidor
        customToast.error(t('organiser.wizard.notSaved', { name: nombre }));
        alFallar(participantId);
        return quitaElSitio(id, participantId);
      })
      .finally(() => confirmando.current.delete(participantId));
    confirmando.current.set(participantId, confirmacion);
    return participantId;
  };

  /** Quita de la partida guardada a un invitado por WhatsApp de la lista. */
  const quita = (participantId) => {
    quitadosAProposito.current.add(participantId);
    // Tras su confirmación, si va en vuelo: si no, la confirmación llegaría
    // después y lo dejaría puesto
    const enVuelo = confirmando.current.get(participantId);
    Promise.resolve(enVuelo)
      .then(() => guardada.current?.promesa)
      .then((id) => id && quitaElSitio(id, participantId))
      .catch(sinAviso);
  };

  /**
   * Antes de empezar la guardada: espera a las confirmaciones en vuelo y
   * quita lo que quedó pendiente de quitar. Con `sobrantes`, también los
   * sitios preparados que no están en la lista (tras un SLOT_NOT_CONFIRMED).
   *
   * @param {{enLaLista?: string[]}} [opciones]
   * @returns {Promise<boolean>} Si había algo que quitar
   */
  const antesDeEmpezar = async ({ enLaLista = null } = {}) => {
    await Promise.allSettled([...confirmando.current.values()]);
    const id = guardada.current?.id;
    if (!id) return false;
    const sobran = new Set(pendientesDeQuitar.current.keys());
    if (enLaLista)
      for (const p of preparados.current)
        if (!enLaLista.includes(p)) sobran.add(p);
    await Promise.allSettled([...sobran].map((p) => quitaElSitio(id, p)));
    return sobran.size > 0;
  };

  /**
   * Borra la partida guardada (cancelar el asistente): con ella, sus sitios y
   * sus enlaces. Resuelve cuando el servidor contesta.
   */
  const borra = () => {
    const vieja = guardada.current;
    if (!vieja || quizaEmpezada.current) return Promise.resolve();
    borrando.current = true;
    // Solo cuando el servidor la ha borrado se olvida todo: si falla, todo
    // queda como estaba (el asistente sigue, con sus invitados)
    return vieja.promesa
      .then((id) => invitarDesdeElAsistenteUseCase.borraLaPartida(id))
      .then(
        () => {
          if (guardada.current === vieja) olvidaLaGuardada();
          turno.current += 1;
          setSitio(null);
          preparados.current.clear();
          pendientesDeQuitar.current.clear();
        },
        (error) => {
          borrando.current = false;
          throw error;
        },
      );
  };

  // El asistente se cierra sin empezar ni cancelar (otra pantalla, o se
  // desmonta): se borra lo guardado por si acaso, sin aviso. Si no, la API la
  // borra sola a las 24 h
  const alDesmontar = useEffectEvent(() => {
    if (empezada.current || borrando.current) return;
    borra().catch(sinAviso);
  });
  useEffect(() => () => alDesmontar(), []);

  return {
    sitio,
    hayGuardada: idGuardada !== null,
    idGuardada,
    mensajeDe,
    // Con invitados se empieza la guardada; sin ellos, una nueva. Si se mandó
    // a empezar y no se sabe si empezó, otra vez esa
    idParaEmpezar: (conInvitados) =>
      conInvitados || quizaEmpezada.current ? idGuardada : null,
    /** Se mandó a empezar sin respuesta: quizá ya empezó (no se borra). */
    quizaEmpezo: () => {
      quizaEmpezada.current = true;
    },
    /** Ya empezó: al desmontarse no se borra nada. */
    empezo: () => {
      empezada.current = true;
    },
    abre,
    cierra,
    reintenta,
    envia,
    quita,
    antesDeEmpezar,
    borra,
  };
};
