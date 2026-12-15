import { InviteTargetKind } from '../../domain/value_objects/InviteLink';

/** Lo que pasa en segundo plano y no tiene arreglo aquí: no se dice nada. */
const sinAviso = () => {};

// Un sitio que ya no existe (otro lo quitó, o se borró la partida) ya está quitado
const yaNoEsta = (error) => error?.status === 404;

/**
 * «Añadir por WhatsApp» en el asistente de partida rápida (ADR-067; Agustín,
 * 15 dic 2026), sin React: la pantalla lo usa por `useWhatsAppDelAsistente`.
 *
 * Al ABRIR el formulario, por detrás: la partida se guarda SIN EMPEZAR (si no
 * lo estaba ya con estos ajustes), se prepara un sitio con el id que genera la
 * web y se pide su enlace personal. «Añadir y enviar» devuelve su enlace en el
 * mismo toque (la pantalla abre WhatsApp: tras un `await` el navegador lo
 * bloquea) y a la vez le pone nombre y barra al sitio. Cerrar sin enviar
 * quita el sitio.
 *
 * La guardada se reutiliza mientras haya invitados por WhatsApp (los ajustes
 * quedan bloqueados) o sus ajustes no hayan cambiado; si cambiaron, se borra
 * y se guarda otra. Sin invitados, «Confirmar e iniciar» crea una nueva.
 *
 * Un sitio que se cierra mientras se prepara lo quita la propia preparación;
 * uno que no se pudo quitar (dos intentos) queda pendiente y se quita antes de
 * empezar, que si no daría SLOT_NOT_CONFIRMED. Empezar espera también a las
 * confirmaciones en vuelo. Lo que falla por detrás se cuenta a
 * `alFallarDeFondo` con su sitio fijo y el error, sin nada de la persona.
 *
 * @param {Object} dependencias
 * @param {Object} dependencias.casos - Los casos de uso, cada uno con `execute`:
 *   `guardaLaPartida`, `borraLaPartida`, `preparaUnSitio`, `confirmaElSitio`,
 *   `quitaElSitio` y `enlacePersonal`
 * @param {() => string} dependencias.nuevoId
 * @param {(estado: {sitio: Object|null, idGuardada: string|null}) => void} dependencias.alCambiar
 * @param {(sitio: string, error: unknown) => void} [dependencias.alFallarDeFondo]
 */
export const creaElAsistenteDeWhatsApp = ({
  casos,
  nuevoId,
  alCambiar,
  alFallarDeFondo = sinAviso,
}) => {
  // La partida guardada: su id, sus ajustes y la promesa de guardarla
  let guardada = null;
  // El sitio del formulario abierto: preparando, listo (con su enlace) o fallo
  let sitio = null;
  let turno = 0;
  // Los sitios ya preparados en el servidor (sin enviar) y los que no se
  // pudieron quitar
  const preparados = new Set();
  const pendientesDeQuitar = new Map();
  // Las confirmaciones en vuelo, por sitio, y los que se quitaron a propósito
  // (de la lista) mientras se confirmaban
  const confirmando = new Map();
  const quitadosAProposito = new Set();
  // Si la guardada se mandó a empezar y no se sabe si empezó: no se borra, y
  // se vuelve a intentar con ella. Y si se está borrando o ya se empezó
  let quizaEmpezada = false;
  let borrando = false;
  let empezada = false;

  const avisa = () => alCambiar({ sitio, idGuardada: guardada?.id ?? null });
  const ponElSitio = (nuevo) => {
    sitio = nuevo;
    avisa();
  };
  const ponLaGuardada = (nueva) => {
    const antes = guardada;
    guardada = nueva;
    avisa();
    return antes;
  };

  /** Quita un sitio: dos intentos; si no, pendiente para antes de empezar. */
  const quitaElSitio = (id, participantId) => {
    preparados.delete(participantId);
    const intenta = () => casos.quitaElSitio.execute(id, participantId);
    return intenta()
      .catch((error) => (yaNoEsta(error) ? undefined : intenta()))
      .then(
        () => pendientesDeQuitar.delete(participantId),
        (error) => {
          if (yaNoEsta(error)) return;
          pendientesDeQuitar.set(participantId, id);
          alFallarDeFondo('asistente-quitar-sitio', error);
        },
      );
  };

  const guarda = (conInvitados, ajustes) => {
    const firma = JSON.stringify(ajustes);
    if (guardada && (conInvitados || quizaEmpezada || guardada.firma === firma))
      return guardada.promesa;
    const vieja = ponLaGuardada(null);
    if (vieja)
      vieja.promesa
        .then((id) => casos.borraLaPartida.execute(id))
        .catch((error) => alFallarDeFondo('asistente-borrar-vieja', error));
    const id = nuevoId();
    const promesa = casos.guardaLaPartida
      .execute({ ...ajustes, quickMatchId: id })
      .then(() => id);
    const nueva = { id, firma, promesa };
    ponLaGuardada(nueva);
    // Si no se pudo guardar, la siguiente vez se intenta otra
    promesa.catch(() => {
      if (guardada === nueva) ponLaGuardada(null);
    });
    return promesa;
  };

  const prepara = (conInvitados, ajustes) => {
    const participantId = nuevoId();
    const este = ++turno;
    const esEste = () => turno === este;
    ponElSitio({ participantId, estado: 'preparando', url: null });
    guarda(conInvitados, ajustes)
      .then(async (id) => {
        // Cerrado antes de preparar el sitio: no se prepara
        if (!esEste()) return null;
        await casos.preparaUnSitio.execute(id, participantId);
        preparados.add(participantId);
        // Cerrado mientras se preparaba: se quita aquí mismo
        if (!esEste()) {
          quitaElSitio(id, participantId);
          return null;
        }
        const enlace = await casos.enlacePersonal.execute(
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
            ponElSitio({ participantId, estado: 'listo', url: enlace.url });
        },
        (error) => {
          alFallarDeFondo('asistente-preparar-sitio', error);
          if (!esEste()) return;
          ponElSitio({
            participantId,
            estado: 'fallo',
            url: null,
            // Demasiadas seguidas (429): su propio aviso
            demasiadas: error?.status === 429,
          });
        },
      );
  };

  /**
   * Lo cierra sin enviar: su sitio se quita. Si aún se estaba preparando, lo
   * quita la preparación al terminar.
   */
  const cierra = () => {
    if (!sitio) return;
    turno += 1;
    const { participantId, estado } = sitio;
    ponElSitio(null);
    if (estado === 'preparando' || !preparados.has(participantId)) return;
    guardada?.promesa
      .then((id) => quitaElSitio(id, participantId))
      .catch(sinAviso);
  };

  /** Borra la guardada; solo si el servidor la borra se olvida todo. */
  const borra = () => {
    const vieja = guardada;
    if (!vieja || quizaEmpezada) return Promise.resolve();
    borrando = true;
    return vieja.promesa
      .then((id) => casos.borraLaPartida.execute(id))
      .then(
        () => {
          if (guardada === vieja) guardada = null;
          turno += 1;
          preparados.clear();
          pendientesDeQuitar.clear();
          ponElSitio(null);
        },
        (error) => {
          borrando = false;
          throw error;
        },
      );
  };

  return {
    /**
     * Abre el formulario: prepara su sitio, si no lo tiene ya.
     * @param {boolean} conInvitados - Si ya hay invitados por WhatsApp
     * @param {Object} ajustes - Los de la partida ahora, sin el id
     */
    abre: (conInvitados, ajustes) => {
      if (!sitio) prepara(conInvitados, ajustes);
    },
    cierra,
    /** Vuelve a prepararlo tras un fallo. */
    reintenta: (conInvitados, ajustes) => {
      cierra();
      prepara(conInvitados, ajustes);
    },

    /**
     * «Añadir y enviar»: devuelve su sitio y su enlace para abrir WhatsApp en
     * este mismo toque, y confirma el sitio con su nombre y su barra (el
     * teléfono no viaja). `null` si aún no está listo. Si no se pudo
     * confirmar (y no lo quitaron a propósito), `alFallar` y fuera.
     *
     * @param {{firstName: string, lastName: string|null, teeColor: string, teeGender: string|null, team: string|null}} datos
     * @param {(participantId: string) => void} alFallar
     * @returns {{participantId: string, url: string}|null}
     */
    envia: (datos, alFallar) => {
      if (sitio?.estado !== 'listo') return null;
      const { participantId, url } = sitio;
      turno += 1;
      ponElSitio(null);
      preparados.delete(participantId);
      const id = guardada.id;
      const { firstName, lastName, teeColor, teeGender, team } = datos;
      const confirmacion = casos.confirmaElSitio
        .execute(id, participantId, {
          firstName,
          lastName,
          teeColor,
          teeGender,
          team,
        })
        .catch((error) => {
          // Ya lo quitó quien crea: lo quita `quita`, sin aviso
          if (quitadosAProposito.has(participantId)) return undefined;
          alFallarDeFondo('asistente-confirmar-sitio', error);
          alFallar(participantId);
          return quitaElSitio(id, participantId);
        })
        .finally(() => confirmando.delete(participantId));
      confirmando.set(participantId, confirmacion);
      return { participantId, url };
    },

    /** Quita de la guardada a un invitado de la lista, tras su confirmación. */
    quita: (participantId) => {
      quitadosAProposito.add(participantId);
      Promise.resolve(confirmando.get(participantId))
        .then(() => guardada?.promesa)
        .then((id) => id && quitaElSitio(id, participantId))
        .catch(sinAviso);
    },

    /**
     * Antes de empezar la guardada: espera a las confirmaciones en vuelo y
     * quita lo pendiente. Con `enLaLista`, también los sitios preparados que
     * no están en ella (tras un SLOT_NOT_CONFIRMED). Dice si había algo.
     *
     * @param {{enLaLista?: string[]}} [opciones]
     * @returns {Promise<boolean>}
     */
    antesDeEmpezar: async ({ enLaLista = null } = {}) => {
      await Promise.allSettled([...confirmando.values()]);
      const id = guardada?.id;
      if (!id) return false;
      const sobran = new Set(pendientesDeQuitar.keys());
      if (enLaLista)
        for (const p of preparados) if (!enLaLista.includes(p)) sobran.add(p);
      await Promise.allSettled([...sobran].map((p) => quitaElSitio(id, p)));
      return sobran.size > 0;
    },

    borra,

    /**
     * Con invitados se empieza la guardada; sin ellos, una nueva. Si se mandó
     * a empezar y no se sabe si empezó, otra vez esa.
     */
    idParaEmpezar: (conInvitados) =>
      conInvitados || quizaEmpezada ? (guardada?.id ?? null) : null,
    /** Se mandó a empezar sin respuesta: quizá ya empezó (no se borra). */
    quizaEmpezo: () => {
      quizaEmpezada = true;
    },
    /** Ya empezó: al salir no se borra nada. */
    empezo: () => {
      empezada = true;
    },
    /**
     * El asistente se va sin empezar ni cancelar: se borra lo guardado por si
     * acaso, sin aviso. Si no, la API la borra sola a las 24 h.
     */
    alSalir: () => {
      if (empezada || borrando) return;
      borra().catch((error) =>
        alFallarDeFondo('asistente-borrar-al-salir', error),
      );
    },
  };
};
