import { useEffect, useRef, useState } from 'react';
import { reaperturaDeLaRapida } from '../utils/estadoDeLaAnotacionRapida';
import { claveDeFalloAlReabrir } from '../utils/textosDePartidaRapida';
import { customToast } from '../utils/toast';

// `setTimeout` no espera más de ~24,8 días; si falta más, vuelve a mirar
const TOPE_DEL_TEMPORIZADOR_MS = 2 ** 31 - 1;

/** El límite para reabrir que mandó el servidor, en ms, o `null`. */
const limiteDe = (quickMatch) => {
  if (!quickMatch?.reopenUntil) return null;
  const ms = new Date(quickMatch.reopenUntil).getTime();
  return Number.isNaN(ms) ? null : ms;
};

/**
 * Reabrir la partida rápida terminada (web #146; API ADR-065): si se ofrece,
 * el aviso de confirmación y la petición. Vive en la PÁGINA y no en la
 * pestaña Anotar, que es donde está el botón: si se cierra el aviso con la
 * petición en vuelo («Se reabrirá igualmente…») y se cambia de pestaña, Anotar
 * se desmonta, y la respuesta tiene que seguir teniendo quien la atienda —el
 * aviso flotante y la recarga—. Solo saliendo de la pantalla entera se calla.
 *
 * Quién lo ve lo decide el servidor (`canReopen`, ver `reaperturaDeLaRapida`),
 * y además hace falta haberla creado. Reabrir es el `reopenMatch` del hook de
 * la anotación, gemelo de terminar.
 *
 * Es de UNA partida (`quickMatchId`): la ruta no lleva `key`, y si la pantalla
 * pasa a otra, el aviso se cierra y lo que conteste la anterior no se enseña
 * aquí. Y cuando vence el plazo que mandó el servidor (incluido), se vuelve a
 * mirar: con el aviso abierto, «Reabrir» se desactiva con su texto, y al
 * pulsarlo se mira otra vez antes de enviar. Quien decide sigue siendo el
 * servidor; esto solo evita enviar lo que este móvil ya sabe vencido.
 *
 * @param {{
 *   t: Function,
 *   quickMatchId?: string,
 *   quickMatch: any,
 *   isCreator: boolean,
 *   reopenMatch: () => Promise<{ok: boolean, error?: any}>,
 *   refetch: () => void,
 *   ahora?: Date,
 * }} datos
 */
export const useReaperturaDeLaRapida = ({
  t,
  quickMatchId,
  quickMatch,
  isCreator,
  reopenMatch,
  refetch,
  ahora,
}) => {
  const [abierto, setAbierto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [claveDelFallo, setClaveDelFallo] = useState(null);
  // Si el aviso sigue abierto cuando llega la respuesta (si no, el fallo sale
  // flotando), y si la pantalla sigue ahí (si no, en ningún sitio)
  const abiertoRef = useRef(false);
  const montadoRef = useRef(true);
  // De qué partida es lo que se está haciendo
  const [deLaPartida, setDeLaPartida] = useState(quickMatchId);
  const partidaRef = useRef(quickMatchId);
  // Solo para volver a pintar cuando vence el plazo
  const [vuelta, setVuelta] = useState(0);

  // Otra partida en la misma pantalla: de cero, en el mismo pintado (sin
  // enseñar un instante el aviso de la anterior)
  if (deLaPartida !== quickMatchId) {
    setDeLaPartida(quickMatchId);
    setAbierto(false);
    setEnviando(false);
  }
  useEffect(() => {
    partidaRef.current = quickMatchId;
    abiertoRef.current = false;
  }, [quickMatchId]);

  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
    };
  }, []);

  const reloj = () => ahora ?? new Date();
  const limite = limiteDe(quickMatch);
  const vencidaEn = (instante) =>
    limite !== null && limite < instante.getTime();
  const permitida = reaperturaDeLaRapida(quickMatch, reloj());
  const visible = Boolean(isCreator) && permitida.visible;
  const vencida = vencidaEn(reloj());

  // Un pintado justo después del límite (incluido): sin él, un aviso abierto
  // seguiría ofreciendo «Reabrir» con el plazo ya vencido. Con un reloj fijo
  // (`ahora`, para las pruebas) no hay nada que esperar
  useEffect(() => {
    if (ahora || limite === null) return undefined;
    const falta = limite - Date.now();
    if (falta < 0) return undefined;
    const temporizador = setTimeout(
      () => setVuelta((n) => n + 1),
      Math.min(falta + 1, TOPE_DEL_TEMPORIZADOR_MS),
    );
    return () => clearTimeout(temporizador);
    // `vuelta`: tras un tope de `setTimeout` alcanzado, se vuelve a programar
  }, [ahora, limite, vuelta]);

  const abre = () => {
    abiertoRef.current = true;
    setClaveDelFallo(null);
    setAbierto(true);
  };
  const cierra = () => {
    abiertoRef.current = false;
    setClaveDelFallo(null);
    setAbierto(false);
  };

  const reabre = async () => {
    if (enviando) return;
    // Se mira otra vez al pulsar: el reloj puede haber pasado el límite sin
    // que se haya vuelto a pintar
    if (vencidaEn(reloj())) {
      setVuelta((n) => n + 1);
      setClaveDelFallo('scoring.reopen.errors.windowClosed');
      return;
    }
    const deQuien = quickMatchId;
    setEnviando(true);
    setClaveDelFallo(null);
    const { ok, error } = (await reopenMatch?.()) ?? {};
    // Fuera de la pantalla, o ya en otra partida: no se enseña nada
    if (!montadoRef.current || partidaRef.current !== deQuien) return;
    setEnviando(false);
    if (ok) {
      cierra();
      return;
    }
    const clave = claveDeFalloAlReabrir(error);
    // Sin cobertura, recargar tampoco llega; y no se guarda para después
    if (clave !== 'scoring.reopen.errors.offline') refetch?.();
    // Ya no estaba terminada (doble toque u otro dispositivo): la recarga la
    // trae en juego, y no hay nada que decir
    if (clave === null) {
      cierra();
      return;
    }
    if (abiertoRef.current) setClaveDelFallo(clave);
    else customToast.error(t(clave));
  };

  return {
    visible,
    hasta: visible ? permitida.hasta : null,
    quedan: visible ? permitida.quedan : null,
    abierto,
    enviando,
    vencida,
    claveDelFallo,
    abre,
    cierra,
    reabre,
  };
};
