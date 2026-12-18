import { useRef, useState } from 'react';
import {
  createAndStartQuickMatchUseCase,
  getQuickMatchUseCase,
} from '../../composition';
import { esNoEncontrada } from '../../utils/noEncontrada';
import { esFalloDeRed, motivoDelError } from '../../utils/sinCobertura';
import { idAleatorio } from '../../utils/idAleatorio';
import customToast from '../../utils/toast';
import { QuickMatchStartError } from '../../domain/value_objects/QuickMatchStartError';

// Por qué no se pudo empezar, por el código del servidor (FE #848): todo se
// comprueba al confirmar, así que el motivo se dice en el resumen
const MOTIVO_POR_CODIGO = {
  403: 'create.errors.notFriends',
  404: 'create.errors.notFound',
  409: 'create.errors.conflict',
  422: 'create.errors.invalid',
};

// Pudo llegar: sin red, cortada por tiempo o un 5xx. Un fallo en el propio
// móvil antes de mandar nada (o un 4xx) dice que no se creó
const pudoLlegar = (err) =>
  esFalloDeRed(err) || err?.name === 'AbortError' || err?.status >= 500;

// El aviso de un fallo al empezar. Los nuestros, por clave (cambian de idioma
// con la página); solo el motivo que manda el servidor va como texto (revisor)
// Los de empezar la partida guardada para WhatsApp (ADR-067), por su código
const MOTIVO_POR_ERROR = {
  [QuickMatchStartError.PLAYERS_BLOCKED]: 'create.errors.playersBlocked',
  [QuickMatchStartError.SLOT_NOT_CONFIRMED]: 'create.errors.slotNotConfirmed',
  [QuickMatchStartError.PENDING_SETTINGS_CHANGED]:
    'create.errors.settingsChanged',
};

const avisoDelFallo = (err) => {
  const motivo =
    MOTIVO_POR_ERROR[err?.errorCode] ?? MOTIVO_POR_CODIGO[err?.status];
  if (motivo) return { clave: motivo };
  const deLaRegla = motivoDelError(err);
  if (deLaRegla === 'sinConexion')
    return { clave: 'sinConexion.mensaje', comun: true };
  if (deLaRegla === 'generico') return { clave: 'create.errors.generic' };
  return { texto: deLaRegla.delServidor };
};

/**
 * «Confirmar e iniciar» del asistente de partida rápida: crea, inicia y fija
 * los hándicaps en una sola petición, con un id por intento para no crear dos.
 *
 * @param {Object} opciones
 * @param {() => Object} opciones.armaLaPeticion - El cuerpo, sin el id; se
 *   llama al confirmar (si lanza, es un fallo más)
 * @param {(id: string) => void} opciones.onStarted - Con la partida empezada
 * @param {Function} opciones.t - El de quickMatch
 * @param {Function} opciones.ponElAviso - Pone el aviso tal cual
 * @param {string|null} [opciones.idFijo] - El de la partida ya guardada para
 *   WhatsApp (ADR-067): se empieza esa
 * @param {() => Promise<unknown>} [opciones.antesDeEmpezar] - Lo que hay que
 *   esperar antes (las confirmaciones de los sitios de WhatsApp), con el
 *   botón ya esperando
 * @param {(err: any) => Promise<boolean>} [opciones.reintentaSi] - Si tras ese
 *   fallo se puede arreglar algo y reintentar, una vez
 * @param {() => void} [opciones.quizaEmpezo] - Con `idFijo`, si falló sin
 *   respuesta: pudo empezar, y la guardada no se borra
 * @param {() => void} [opciones.empieza] - Con `idFijo`, justo antes de
 *   mandarla: hasta saber cómo acaba, no se borra
 * @param {() => void} [opciones.noEmpezo] - Con `idFijo`, si el servidor dijo
 *   que no: se puede borrar otra vez
 * @returns {{ isProcessing: boolean, handleStart: () => Promise<void> }}
 */
export const useEnvioDelBorrador = ({
  armaLaPeticion,
  onStarted,
  t,
  ponElAviso,
  idFijo = null,
  antesDeEmpezar = null,
  reintentaSi = null,
  quizaEmpezo = null,
  empieza = null,
  noEmpezo = null,
}) => {
  // El id del último intento y lo que se mandó: reintentar LO MISMO tras un
  // fallo reusa el id —si la respuesta se perdió, el servidor devuelve la que
  // ya creó—; un cambio en el borrador estrena uno, salvo que la partida
  // pudiera haberse creado ya (`idDelIntento`)
  const ultimoIntento = useRef(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // Tras un fallo SIN respuesta (sin red, 5xx, tiempo agotado) la partida
  // pudo crearse: el id se conserva aunque cambie el borrador, y el servidor
  // devuelve la que ya hay en vez de crear otra. Tras un rechazo claro (4xx)
  // no se creó nada, y un borrador distinto estrena id, salvo que un intento
  // anterior ya dejara la duda: esa solo se va al salir bien
  const idDelIntento = (peticion) => {
    const firma = JSON.stringify(peticion);
    const previo = ultimoIntento.current;
    if (!previo || (previo.firma !== firma && !previo.quizaCreada)) {
      ultimoIntento.current = { firma, id: idAleatorio(), quizaCreada: false };
    }
    return ultimoIntento.current.id;
  };

  const handleStart = async () => {
    setIsProcessing(true);
    ponElAviso(null);
    try {
      if (antesDeEmpezar) await antesDeEmpezar();
      await intenta(true);
    } finally {
      setIsProcessing(false);
    }
  };

  /**
   * Antes de empezar la guardada: un intento normal anterior que quizá se
   * creó se resuelve releyéndolo por su id. Si existe, valió aquel (se dice,
   * como con el borrador cambiado) y no se empieza otra. Devuelve si sigue.
   */
  const resuelveElIntentoDudoso = async () => {
    const previo = ultimoIntento.current;
    if (!idFijo || !previo?.quizaCreada) return true;
    try {
      const ya = await getQuickMatchUseCase.execute(previo.id);
      ultimoIntento.current = null;
      customToast.info(t('create.alreadyCreated'));
      onStarted(ya?.id ?? previo.id, { deOtroIntento: true });
      return false;
    } catch (err) {
      if (!esNoEncontrada(err)) {
        ponElAviso(avisoDelFallo(err));
        return false;
      }
      // No se creó: ya no hay duda, y se empieza la guardada
      ultimoIntento.current = null;
      return true;
    }
  };

  const intenta = async (puedeReintentar) => {
    if (!(await resuelveElIntentoDudoso())) return;
    try {
      const peticion = armaLaPeticion();
      const quickMatchId = idFijo ?? idDelIntento(peticion);
      // Con el id de un intento que quizá se creó y el borrador cambiado, el
      // servidor devuelve la que ya hay: se dice que valió lo de antes
      // La guardada para WhatsApp no tiene esa duda: su id es siempre el mismo
      const intento = idFijo ? null : ultimoIntento.current;
      const cambiado =
        Boolean(intento?.quizaCreada) &&
        intento.firma !== JSON.stringify(peticion);
      if (idFijo) empieza?.();
      const started = await createAndStartQuickMatchUseCase.execute({
        quickMatchId,
        ...peticion,
      });
      // Ya existe: si lo de después falla, reintentar no puede crear otra
      if (intento) intento.quizaCreada = true;
      if (cambiado) customToast.info(t('create.alreadyCreated'));
      onStarted(started.id);
      // Todo bien: ya no hay duda que arrastrar (la de la guardada es suya)
      if (!idFijo) ultimoIntento.current = null;
    } catch (err) {
      // La duda no se borra con un fallo posterior: un 4xx o un fallo en el
      // móvil hablan de ESTE intento, no de si se creó uno anterior
      // La guardada lleva su propia duda (no se borra y se reintenta con ella)
      if (idFijo) {
        if (pudoLlegar(err)) quizaEmpezo?.();
        else noEmpezo?.();
      } else if (ultimoIntento.current)
        ultimoIntento.current.quizaCreada ||= pudoLlegar(err);
      if (puedeReintentar && reintentaSi && (await reintentaSi(err))) {
        await intenta(false);
        return;
      }
      ponElAviso(avisoDelFallo(err));
    }
  };

  return { isProcessing, handleStart };
};
