import PersonalRoundCalculator from './PersonalRoundCalculator';
import MatchPlayStrokeAllocator from './MatchPlayStrokeAllocator';
import { MatchFormat } from '../value_objects/MatchFormat';

/**
 * «Tu vuelta» en la tarjeta propia de un torneo (Agustín, 8 dic 2026): la de la
 * ronda que se ve, con lo que ya trae su vista de anotación, sin pedir nada más
 * a la API. Nunca su `to_par_net`, que no lleva el tope de doble bogey neto.
 *
 * - Sus golpes: los que ÉL anotó (enviados; sin número es la raya). Lo que solo
 *   puso el marcador no es su vuelta.
 * - Los que recibe: en stroke play, los de cada hoyo de su tarjeta (su hándicap
 *   de juego en la competición). En la Ryder, SOLO en individual: su hándicap
 *   de juego repartido por los índices de su barra, como en la partida rápida,
 *   no los del partido, que van por diferencia. En fourball la API manda como
 *   `playing_handicap` el diferencial del partido, no el suyo (revisión del 8
 *   dic 2026, Agustín = A), y en foursomes la bola es del bando: no sale. Sin
 *   hándicap de juego no se inventa nada. El reparto por índice es el gemelo de
 *   `allocate_strokes` en
 *   `ComebackGolfApi/src/shared/domain/services/stroke_play_scoring.py`.
 * - El formato: el tipo de torneo en stroke play (tope en Stableford, no en
 *   Medal); en la Ryder individual, match play (tope).
 *
 * @param {{ scoringView: ?Object, scores?: Array<Object>, userId: ?string }} p
 *   `scores`: los que se ven (con la cola de este móvil); por defecto, los de
 *   la vista
 * @returns {?{toPar: number, toParLabel: string, holesPlayed: number}}
 */
export const vueltaDeLaTarjeta = ({ scoringView, scores, userId }) => {
  if (!scoringView || !userId) return null;
  const yo = scoringView.players?.find((p) => p.userId === userId);
  if (!yo) return null;

  const strokePlay = scoringView.strokePlay ?? null;
  if (!strokePlay && scoringView.matchFormat !== MatchFormat.SINGLES)
    return null;
  const tarjeta = yo.holeCard?.some((h) => Number.isFinite(h.par))
    ? yo.holeCard
    : (scoringView.holes ?? []);
  const misGolpes = (scores ?? scoringView.scores ?? [])
    .map((s) => ({
      holeNumber: s.holeNumber,
      mio: s.playerScores?.find((p) => p.userId === userId) ?? null,
    }))
    .filter((s) => s.mio);

  let strokesByHole;
  if (strokePlay) {
    strokesByHole = Object.fromEntries(
      misGolpes
        .filter((s) => s.mio.strokesReceivedThisHole)
        .map((s) => [s.holeNumber, s.mio.strokesReceivedThisHole]),
    );
  } else {
    if (!Number.isFinite(yo.playingHandicap)) return null;
    strokesByHole = MatchPlayStrokeAllocator.ownStrokes(
      {},
      tarjeta,
      [],
      yo.playingHandicap,
    ).strokesByHole;
  }

  return PersonalRoundCalculator.vueltaConSusGolpes({
    holes: tarjeta,
    holeScores: misGolpes
      .filter((s) => s.mio.ownSubmitted)
      .map((s) => ({ holeNumber: s.holeNumber, score: s.mio.ownScore })),
    strokesByHole,
    scoringFormat: strokePlay?.tournamentType ?? null,
    matchFormat: strokePlay ? null : (scoringView.matchFormat ?? null),
  });
};
