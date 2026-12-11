import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getMyInviteLinkUseCase,
  rotateInviteLinkUseCase,
  setInviteLinkApprovalUseCase,
} from '../../composition/enlacesDeInvitacion';
import { InviteLinkProblem } from '../../domain/value_objects/InviteLink';
import { esFalloDeRed } from '../../utils/sinCobertura';

// Lo que tiene su texto en `organiser.errors`; lo demás, el genérico
const CON_SU_TEXTO = new Set([
  InviteLinkProblem.LIMIT_REACHED,
  InviteLinkProblem.TOO_MANY_REQUESTS,
  InviteLinkProblem.APPROVAL_NOT_SUPPORTED,
  InviteLinkProblem.SESSION_EXPIRED,
  InviteLinkProblem.RELOAD,
]);

/**
 * La clave del texto de un fallo del enlace del creador. Sin red, se dice
 * así (el error del repositorio lleva el de `apiRequest` en `cause`).
 * @param {any} error
 * @returns {string}
 */
export const claveDelFallo = (error) => {
  if (CON_SU_TEXTO.has(error?.problem))
    return `organiser.errors.${error.problem}`;
  if (esFalloDeRed(error) || esFalloDeRed(error?.cause))
    return 'organiser.errors.offline';
  return 'organiser.errors.generic';
};

/**
 * El enlace de invitación del creador de un torneo o una partida (ADR-066):
 * se pide al montar (la API lo crea si no hay) para tenerlo ya cuando se pulse
 * «Invitar por WhatsApp», que la hoja de compartir sale del mismo toque. Y
 * sacar otro y la aprobación de cada entrada.
 *
 * Una respuesta solo se pinta si sigue hablando del enlace de la pantalla:
 * la de la aprobación de uno que ya se cambió por otro (o una más vieja que
 * otra aprobación posterior) no pisa nada.
 *
 * @param {{targetKind: string, targetId: string}} destino
 */
export const useEnlaceDelCreador = ({ targetKind, targetId }) => {
  const [enlace, setEnlace] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [falloAlCargar, setFalloAlCargar] = useState(null);
  // Un aviso corto: el enlace se había anulado en otro sitio y hay otro
  const [aviso, setAviso] = useState(null);
  const vigente = useRef(0);
  // El enlace de la pantalla, para comparar lo que llega con él
  const actual = useRef(null);
  const ultimaAprobacion = useRef(0);

  const ponElEnlace = (nuevo) => {
    actual.current = nuevo;
    setEnlace(nuevo);
  };

  // Pedirlo: el estado solo cambia al llegar la respuesta, y solo si sigue
  // siendo lo de la pantalla
  const pedir = useCallback(() => {
    const turno = ++vigente.current;
    const vale = () => turno === vigente.current;
    return getMyInviteLinkUseCase
      .execute(targetKind, targetId)
      .then(
        (mio) => {
          if (!vale()) return;
          actual.current = mio;
          setEnlace(mio);
        },
        (error) => {
          if (vale()) setFalloAlCargar(claveDelFallo(error));
        },
      )
      .finally(() => {
        if (vale()) setCargando(false);
      });
  }, [targetKind, targetId]);

  // Al montar ya está «cargando»; otro destino es otra pieza (va con su `key`)
  useEffect(() => {
    pedir();
    return () => {
      vigente.current += 1;
    };
  }, [pedir]);

  // «Reintentar»
  const cargar = () => {
    setCargando(true);
    setFalloAlCargar(null);
    pedir();
  };

  // Si lo que llega es del enlace que sigue en pantalla
  const esDelDeAhora = (id) => actual.current?.id === id;

  const rotar = async () => {
    const id = actual.current.id;
    const nuevo = await rotateInviteLinkUseCase.execute(id);
    if (esDelDeAhora(id)) {
      ponElEnlace(nuevo);
      setAviso(null);
    }
    return nuevo;
  };

  /**
   * Cambia la aprobación. Si el enlace estaba anulado (otra pestaña), pide
   * el vivo, lo enseña con un aviso y devuelve `null`: no cambió nada. También
   * `null` si la respuesta llega superada.
   */
  const cambiarLaAprobacion = async (valor) => {
    const id = actual.current.id;
    const turno = ++ultimaAprobacion.current;
    const sigueSiendoEsta = () =>
      esDelDeAhora(id) && turno === ultimaAprobacion.current;
    try {
      const resultado = await setInviteLinkApprovalUseCase.execute(id, valor);
      // Superada (otro enlace u otra aprobación después): ni se pinta ni
      // cuenta, para que nadie relea ni diga cuántas entraron
      if (!sigueSiendoEsta()) return null;
      ponElEnlace(resultado);
      return resultado;
    } catch (error) {
      if (error?.problem !== InviteLinkProblem.REVOKED) throw error;
      const vivo = await getMyInviteLinkUseCase.execute(targetKind, targetId);
      if (sigueSiendoEsta()) {
        ponElEnlace(vivo);
        setAviso('organiser.renewed');
      }
      return null;
    }
  };

  return {
    enlace,
    cargando,
    falloAlCargar,
    aviso,
    cargar,
    rotar,
    cambiarLaAprobacion,
  };
};
