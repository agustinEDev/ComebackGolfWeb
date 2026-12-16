import {
  InviteLinkProblem,
  InviteTargetKind,
} from '../../domain/value_objects/InviteLink';
import { esNoEncontrada } from '../../utils/noEncontrada';

/** Lo que pasa en segundo plano y no tiene arreglo aquí: no se dice nada. */
const sinAviso = () => {};

// Un sitio que ya no existe (otro lo quitó, o se borró la partida) ya está
// quitado: solo si lo dice la API (el 404 de un proxy no ha preguntado)
const yaNoEsta = esNoEncontrada;

// Un fallo sin respuesta clara (sin red, cortado, un 5xx): pudo hacerse. Un
// 4xx de la API dice que no
// Ni un fallo de validación de la web, que no llegó a mandar nada
const pudoHacerse = (error) =>
  !error?.noSeHizo && !(error?.status >= 400 && error.status < 500);

/** Lo que devuelve `borra()` si no puede borrar: quizá ya empezó. */
export const BORRADO_BLOQUEADO = 'bloqueado';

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
  // Los quitados en vuelo, que empezar también espera
  const quitando = new Set();
  // Las guardadas cuyo guardado no dio respuesta clara: pudieron crearse, y
  // al cancelar o sustituir se borran también (un 404 dice que no existían)
  const dudosas = new Set();
  // Las confirmaciones en vuelo, por sitio, y los que se quitaron a propósito
  // (de la lista) mientras se confirmaban
  const confirmando = new Map();
  const quitadosAProposito = new Set();
  // Si la guardada se mandó a empezar y no se sabe si empezó: no se borra, y
  // se vuelve a intentar con ella. Y si se está borrando o ya se empezó
  let quizaEmpezada = false;
  let borrando = false;
  let empezada = false;
  // Mandada a empezar, sin respuesta aún: ni se borra mientras tanto
  let empezando = false;
  const bloqueada = () => quizaEmpezada || empezando;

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
    const enVuelo = intenta()
      .catch((error) => (yaNoEsta(error) ? undefined : intenta()))
      .then(
        () => pendientesDeQuitar.delete(participantId),
        (error) => {
          // El segundo intento dice que ya no está: quitado
          if (yaNoEsta(error)) {
            pendientesDeQuitar.delete(participantId);
            return;
          }
          pendientesDeQuitar.set(participantId, id);
          alFallarDeFondo('asistente-quitar-sitio', error);
        },
      )
      .finally(() => quitando.delete(enVuelo));
    quitando.add(enVuelo);
    return enVuelo;
  };

  /** Borra las guardadas dudosas, sin esperar ni avisar. */
  const borraLasDudosas = () => {
    for (const id of dudosas)
      casos.borraLaPartida.execute(id).then(
        () => dudosas.delete(id),
        (error) => {
          if (yaNoEsta(error)) dudosas.delete(id);
        },
      );
  };

  const guarda = (conInvitados, ajustes) => {
    const firma = JSON.stringify(ajustes);
    if (guardada && (conInvitados || quizaEmpezada || guardada.firma === firma))
      return guardada.promesa;
    const vieja = ponLaGuardada(null);
    borraLasDudosas();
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
    // Si no se pudo guardar, la siguiente vez se intenta otra. Sin respuesta
    // clara pudo crearse: su id se queda para borrarla al cancelar o sustituir
    promesa.catch((error) => {
      if (pudoHacerse(error)) dudosas.add(id);
      if (guardada === nueva) ponLaGuardada(null);
    });
    return promesa;
  };

  // Lo que hay que esperar antes de reservar otro sitio: lo que se está
  // quitando (en la última plaza, el nuevo no cabría) y el borrado en vuelo
  let borrado = null;
  const esperaAntesDeReservar = async () => {
    while (quitando.size > 0) await Promise.allSettled([...quitando]);
    if (borrado) await Promise.allSettled([borrado]);
  };

  const prepara = (conInvitados, ajustes, equipo = null) => {
    const participantId = nuevoId();
    const este = ++turno;
    const esEste = () => turno === este;
    ponElSitio({ participantId, estado: 'preparando', url: null });
    // La partida de este sitio, en cuanto se sabe
    let suPartida = null;
    guarda(conInvitados, ajustes)
      .then(async (id) => {
        // Cerrado antes de preparar el sitio: no se prepara
        if (!esEste()) return null;
        await esperaAntesDeReservar();
        // Cerrado, o borrada la partida, mientras se esperaba: tampoco
        if (!esEste()) return null;
        suPartida = id;
        // Quizá reservado desde antes de pedirlo: si la respuesta no llega,
        // pudo crearse y se quita (un 404 al quitarlo dice que no se creó)
        preparados.add(participantId);
        try {
          await casos.preparaUnSitio.execute(id, participantId, equipo);
        } catch (error) {
          if (pudoHacerse(error)) quitaElSitio(id, participantId);
          else preparados.delete(participantId);
          throw error;
        }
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
          if (!esEste()) {
            // Falló su enlace con el formulario ya cerrado: el sitio, fuera
            if (suPartida && preparados.has(participantId))
              quitaElSitio(suPartida, participantId);
            return;
          }
          ponElSitio({
            participantId,
            estado: 'fallo',
            url: null,
            // Si el sitio llegó a reservarse (falló su enlace): sigue
            // ocupando plaza hasta que se cierre o se reintente
            reservado: preparados.has(participantId),
            // Demasiadas seguidas (429, también el del enlace, que llega
            // envuelto con su problema): su propio aviso
            demasiadas:
              error?.status === 429 ||
              error?.problem === InviteLinkProblem.TOO_MANY_REQUESTS,
            // El tope de enlaces del día: no se arregla reintentando
            topeDelDia: error?.problem === InviteLinkProblem.LIMIT_REACHED,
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
    // `quitaElSitio` lo pone en la cola de lo que se quita: reservar otro lo
    // espera (va antes que cualquier preparación posterior)
    guardada?.promesa
      .then((id) => quitaElSitio(id, participantId))
      .catch(sinAviso);
  };

  /**
   * Borra la guardada; solo si el servidor la borra se olvida todo. Si se
   * mandó a empezar (en vuelo, o sin respuesta), no: `BORRADO_BLOQUEADO`.
   */
  const borra = () => {
    if (bloqueada()) return Promise.resolve(BORRADO_BLOQUEADO);
    borraLasDudosas();
    const vieja = guardada;
    if (!vieja) return Promise.resolve();
    borrando = true;
    const enVuelo = vieja.promesa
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
    // Reservar un sitio espera a saber cómo acaba
    borrado = enVuelo;
    enVuelo.catch(sinAviso).finally(() => {
      if (borrado === enVuelo) borrado = null;
    });
    return enVuelo;
  };

  return {
    /**
     * Abre el formulario: prepara su sitio, si no lo tiene ya.
     * @param {boolean} conInvitados - Si ya hay invitados por WhatsApp
     * @param {Object} ajustes - Los de la partida ahora, sin el id
     * @param {'A'|'B'|null} [equipo] - En parejas, el equipo con plaza
     */
    abre: (conInvitados, ajustes, equipo = null) => {
      if (!sitio) prepara(conInvitados, ajustes, equipo);
    },
    /** Lo cierra sin enviar (sin esperar a que se quite). */
    cierra,
    /**
     * Vuelve a prepararlo tras un fallo, con el equipo de ahora del
     * formulario. Reservar espera a que se quite el de antes.
     * @param {'A'|'B'|null} [equipo]
     */
    reintenta: (conInvitados, ajustes, equipo = null) => {
      cierra();
      prepara(conInvitados, ajustes, equipo);
    },

    /**
     * «Añadir y enviar»: devuelve su sitio y su enlace para abrir WhatsApp en
     * este mismo toque, y confirma el sitio con su nombre y su barra.
     * `null` si aún no está listo. Si no se pudo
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
      const confirmacion = casos.confirmaElSitio
        .execute(id, participantId, datos)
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
      await Promise.allSettled([...confirmando.values(), ...quitando]);
      const id = guardada?.id;
      if (!id) return false;
      // Cada pendiente, en SU partida; los preparados, en la guardada
      const sobran = new Map(pendientesDeQuitar);
      if (enLaLista)
        for (const p of preparados)
          if (!enLaLista.includes(p) && !sobran.has(p)) sobran.set(p, id);
      await Promise.allSettled(
        [...sobran].map(([p, suId]) => quitaElSitio(suId, p)),
      );
      return sobran.size > 0;
    },

    borra,

    /**
     * Con invitados se empieza la guardada; sin ellos, una nueva. Si se mandó
     * a empezar y no se sabe si empezó, otra vez esa.
     */
    idParaEmpezar: (conInvitados) =>
      conInvitados || quizaEmpezada ? (guardada?.id ?? null) : null,
    /** Se manda a empezar: hasta saberlo, no se borra. */
    empieza: () => {
      empezando = true;
    },
    /** Se mandó a empezar sin respuesta: quizá ya empezó (no se borra). */
    quizaEmpezo: () => {
      empezando = false;
      quizaEmpezada = true;
    },
    /** No empezó (el servidor dijo que no): se puede borrar otra vez. */
    noEmpezo: () => {
      empezando = false;
    },
    /** Ya empezó: al salir no se borra nada. */
    empezo: () => {
      empezando = false;
      empezada = true;
    },
    /** Si cancelar no puede borrarla: quizá empezó, o se está empezando. */
    bloqueada,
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
