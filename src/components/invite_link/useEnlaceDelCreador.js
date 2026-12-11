import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getMyInviteLinkUseCase,
  revokeInviteLinkUseCase,
  rotateInviteLinkUseCase,
  setInviteLinkApprovalUseCase,
} from '../../composition/enlacesDeInvitacion';
import { InviteLinkProblem } from '../../domain/value_objects/InviteLink';

// Lo que tiene su texto en `organiser.errors`; lo demás, el genérico
const CON_SU_TEXTO = new Set([
  InviteLinkProblem.LIMIT_REACHED,
  InviteLinkProblem.TOO_MANY_REQUESTS,
  InviteLinkProblem.APPROVAL_NOT_SUPPORTED,
  InviteLinkProblem.REVOKED,
  InviteLinkProblem.SESSION_EXPIRED,
  InviteLinkProblem.RELOAD,
]);

/**
 * La clave del texto de un fallo del enlace del creador.
 * @param {unknown} error
 * @returns {string}
 */
export const claveDelFallo = (error) =>
  CON_SU_TEXTO.has(error?.problem)
    ? `organiser.errors.${error.problem}`
    : 'organiser.errors.generic';

/**
 * El enlace de invitación del creador de un torneo o una partida (ADR-066):
 * se pide al montar (la API lo crea si no hay) para tenerlo ya cuando se pulse
 * «Invitar por WhatsApp», que la hoja de compartir sale del mismo toque. Y
 * sacar otro, anularlo y la aprobación de cada entrada.
 *
 * Lo que llega de un destino que ya no es el de la pantalla no se pinta.
 *
 * @param {{targetKind: string, targetId: string}} destino
 */
export const useEnlaceDelCreador = ({ targetKind, targetId }) => {
  const [enlace, setEnlace] = useState(null);
  const [anulado, setAnulado] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [falloAlCargar, setFalloAlCargar] = useState(null);
  const vigente = useRef(0);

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
          setEnlace(mio);
          setAnulado(false);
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

  // Las acciones devuelven lo que pasó; el fallo lo trata quien llama (en
  // el modal, si sigue abierto; si no, flotando)
  const delMismoDestino =
    (accion) =>
    async (...args) => {
      const turno = vigente.current;
      const resultado = await accion(...args);
      return { resultado, sigue: turno === vigente.current };
    };

  const rotar = delMismoDestino(async () => {
    const nuevo = await rotateInviteLinkUseCase.execute(enlace.id);
    return nuevo;
  });
  const anular = delMismoDestino(() =>
    revokeInviteLinkUseCase.execute(enlace.id),
  );
  const aprobar = delMismoDestino((valor) =>
    setInviteLinkApprovalUseCase.execute(enlace.id, valor),
  );

  return {
    enlace,
    anulado,
    cargando,
    falloAlCargar,
    cargar,
    rotar: async () => {
      const { resultado, sigue } = await rotar();
      if (sigue) {
        setEnlace(resultado);
        setAnulado(false);
      }
      return resultado;
    },
    anular: async () => {
      const { sigue } = await anular();
      if (sigue) setAnulado(true);
    },
    cambiarLaAprobacion: async (valor) => {
      const { resultado, sigue } = await aprobar(valor);
      if (sigue) setEnlace(resultado);
      return resultado;
    },
  };
};
