import { useCallback } from 'react';
import { getTeeWindowStandingsUseCase } from '../../composition';
import Clasificacion from './Clasificacion';

// Mientras la pestaña está abierta, cada cuánto se relee
const CADA = 30000;

/**
 * La clasificación de la franja, en la pestaña de la partida (FE #824, PR 7;
 * caso 11): la pieza común con lo que se pide.
 *
 * @param {Object} props
 * @param {string} props.roundId - La franja
 * @param {string} [props.userId] - Quién mira, destacado
 * @param {boolean} props.activa - Si la pestaña está abierta
 * @param {string} [props.competitionId] - Para abrir la tarjeta de un jugador
 * @param {string} [props.estaPartida] - La partida desde la que se mira: no se enlaza
 * @param {(fila: Object) => void} [props.alAbrir] - Justo antes de irse a una tarjeta
 */
const ClasificacionDeLaFranja = ({
  roundId,
  userId,
  activa,
  competitionId = null,
  estaPartida = null,
  alAbrir = null,
}) => {
  const pedir = useCallback(
    (categoria) => getTeeWindowStandingsUseCase.execute(roundId, categoria),
    [roundId],
  );
  // Cada vez que se abre la pestaña, si juego, me lleva a mi fila (14 oct 2026)
  return (
    <Clasificacion
      pedir={pedir}
      userId={userId}
      activa={activa}
      cada={CADA}
      centraEnMi="alAbrir"
      compartir={{ scope: 'ROUND', targetId: roundId }}
      competitionId={competitionId}
      estaPartida={estaPartida}
      alAbrir={alAbrir}
    />
  );
};

export default ClasificacionDeLaFranja;
