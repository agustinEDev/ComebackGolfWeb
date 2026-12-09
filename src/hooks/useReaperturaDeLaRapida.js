import { useEffect, useRef, useState } from 'react';
import { reaperturaDeLaRapida } from '../utils/estadoDeLaAnotacionRapida';
import { claveDeFalloAlReabrir } from '../utils/textosDePartidaRapida';
import { customToast } from '../utils/toast';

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
 * @param {{
 *   t: Function,
 *   quickMatch: any,
 *   isCreator: boolean,
 *   reopenMatch: () => Promise<{ok: boolean, error?: any}>,
 *   refetch: () => void,
 *   ahora?: Date,
 * }} datos
 */
export const useReaperturaDeLaRapida = ({
  t,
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

  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
    };
  }, []);

  const permitida = reaperturaDeLaRapida(quickMatch, ahora ?? new Date());
  const visible = Boolean(isCreator) && permitida.visible;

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
    setEnviando(true);
    setClaveDelFallo(null);
    const { ok, error } = (await reopenMatch?.()) ?? {};
    if (!montadoRef.current) return;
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
    claveDelFallo,
    abre,
    cierra,
    reabre,
  };
};
