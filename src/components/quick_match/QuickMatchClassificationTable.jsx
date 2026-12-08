import { useTranslation } from 'react-i18next';
import StablefordCalculator from '../../domain/services/StablefordCalculator';
import MatchPlayStrokeAllocator from '../../domain/services/MatchPlayStrokeAllocator';
import PersonalRoundCalculator from '../../domain/services/PersonalRoundCalculator';
import { cuentaElMatchPlay } from '../../domain/services/matchPlayQueCuenta';
import {
  ScoringFormat,
  isFreePlay as esJuegoLibre,
} from '../../domain/value_objects/ScoringFormat';

import { Team } from '../../domain/value_objects/Team';
import { PlayModeType } from '../../domain/value_objects/HandicapSettings';

// Mirrors the backend's ScoringService._compute_standing SINGLES fallback:
// team is only set for FOURBALL/FOURSOMES, so a 2-participant match without
// team assignments is resolved positionally (first participant is "team A").
const resolveMatchTeams = (participants) => {
  const teamA = participants.filter((p) => (p.team ?? Team.A) === Team.A);
  const teamB = participants.filter((p) => p.team === Team.B);
  if (teamB.length === 0 && participants.length === 2) {
    return { teamA: [participants[0]], teamB: [participants[1]] };
  }
  return { teamA, teamB };
};

/**
 * Match-play standing (SINGLES/FOURBALL/FOURSOMES): there's no individual
 * points/strokes ranking to show, just who's up and by how much, mirroring
 * the backend's already-computed `standing` (GetQuickMatchUseCase._compute_standing).
 *
 * Terminada dice quién ganó, con el marcador del historial (2UP, 3&2 o
 * «Empate»); cancelada no tiene ganador: el marcador como quedó y nada más.
 * Terminada sin que cuente (pocos hoyos, sin decidir) dice «sin terminar»,
 * como Actividad (Agustín, 24 oct 2026).
 */
const MatchStandingSummary = ({
  participants,
  standing,
  holeScores = [],
  matchFormat = null,
  terminada = false,
  cancelada = false,
}) => {
  const { t } = useTranslation('quickMatch');

  if (!standing && terminada && holeScores.length > 0) {
    // Hubo partida, pero ningún hoyo lo anotaron los dos bandos: como Actividad
    return (
      <p
        className="text-sm text-tinta-suave text-center py-6"
        data-testid="quick-match-standing-unfinished"
      >
        {t('scoring.classification.unfinished')}
      </p>
    );
  }

  if (!standing) {
    return (
      <p
        className="text-sm text-tinta-suave text-center py-6"
        data-testid="quick-match-standing-empty"
      >
        {t('scoring.classification.noHolesYet')}
      </p>
    );
  }

  const { teamA, teamB } = resolveMatchTeams(participants);
  const lead = standing.leadingTeam ? parseInt(standing.status, 10) : 0;
  const leaders = standing.leadingTeam === Team.A ? teamA : teamB;
  const leaderNames = leaders.map((p) => p.name).join(' & ');
  const sinTerminar =
    terminada &&
    !cuentaElMatchPlay({
      holeScores,
      teamA,
      teamB,
      matchFormat,
      decididaAntes: standing.isDecided && standing.holesRemaining > 0,
    });
  const conGanador = terminada && !sinTerminar;

  let resultLabel;
  if (!standing.leadingTeam) {
    resultLabel = t(
      conGanador
        ? 'scoring.classification.halved'
        : 'scoring.classification.allSquare',
    );
  } else if (standing.isDecided && standing.holesRemaining > 0) {
    resultLabel = t('scoring.classification.decidedResult', {
      lead,
      remaining: standing.holesRemaining,
    });
  } else if (conGanador) {
    resultLabel = t('scoring.classification.wonUp', { count: lead });
  } else {
    resultLabel = t('scoring.classification.holesUp', { count: lead });
  }

  let quien = null;
  if (sinTerminar) {
    quien = t('scoring.classification.unfinished');
  } else if (standing.leadingTeam && conGanador) {
    quien = t('scoring.classification.won', {
      name: leaderNames,
      count: leaders.length,
    });
  } else if (standing.leadingTeam && !cancelada && !terminada) {
    quien = t('scoring.classification.leads', {
      name: leaderNames,
      count: leaders.length,
    });
  }

  return (
    <div className="text-center py-6" data-testid="quick-match-standing">
      <p className="text-2xl font-bold text-tinta">{resultLabel}</p>
      {quien && <p className="text-sm text-tinta-suave mt-1">{quien}</p>}
      <p className="text-xs text-tinta-suave mt-2">
        {t('scoring.classification.holesPlayed', {
          count: standing.holesPlayed,
        })}
      </p>
    </div>
  );
};

/**
 * La vuelta propia, en sus dos lecturas: cómo jugó el jugador (hándicap de
 * juego entero) y, si sale distinto, cómo contó en el partido. El marcador de
 * arriba dice quién gana; esto dice cómo jugó uno, que no es lo mismo y hasta
 * ahora no se veía en ninguna parte.
 */
const PersonalRound = ({ round, className = '' }) => {
  const { t } = useTranslation('quickMatch');

  // En foursomes el calculador devuelve solo los golpes brutos del equipo, sin
  // ninguna de las dos lecturas: ahí no hay vuelta que enseñar.
  //
  // El contenedor con el hueco lo pinta este componente, no quien lo llama: con
  // el hueco fuera, un foursomes —o un espectador, o cualquiera antes de anotar
  // su primer hoyo— se comía el `padding` de una línea que no existe.
  if (!round?.personalToPar) return null;

  return (
    <div className={`text-center ${className}`}>
      <p
        className="text-sm text-tinta-suave mt-3"
        data-testid="quick-match-my-round"
      >
        {t('scoring.classification.yourRound')}{' '}
        <span className="font-bold text-tinta">{round.personalToPar}</span>
        {round.matchToPar && (
          <span
            className="text-tinta-suave"
            data-testid="quick-match-my-round-in-match"
          >
            {' '}
            {t('personalRound.inMatch', { value: round.matchToPar })}
          </span>
        )}
      </p>
    </div>
  );
};

/**
 * Quick match classification: ranked by Stableford points (or net strokes for
 * Medal) in free play, no team columns — quick match is single-entry,
 * individual. Match-play formats (SINGLES/FOURBALL/FOURSOMES) show the match
 * standing instead — an individual points ranking doesn't mean anything there.
 * Split out of the hole-by-hole scorecard so each lives in its own tab.
 */
// El texto lo decide el estado: «finalizada» en una partida terminada y
// «cancelada» en una que se abandono. Con un solo texto, un lector de pantalla
// leia «Partida finalizada» en cada celda de una vuelta que la propia pantalla
// estaba marcando como CANCELADA.
const FinishedBadge = ({ t, isCancelled = false }) => {
  const clave = isCancelled ? 'cancelled' : 'finished';
  return (
    <span
      className="ml-1 text-[10px] font-bold text-tinta-suave align-super"
      title={t(`scoring.classification.${clave}Tooltip`)}
      aria-label={t(`scoring.classification.${clave}Tooltip`)}
    >
      {t(`scoring.classification.${clave}Badge`)}
    </span>
  );
};

const QuickMatchClassificationTable = ({
  holes = [],
  holeScores = [],
  participants = [],
  currentParticipantId,
  // Quiénes anotamos nosotros: de esos sabemos lo último, porque sale de este
  // móvil. Del resto solo tenemos la última foto que dio el servidor
  participantesAlDia = null,
  scoringFormat = null,
  standing = null,
  tees = [],
  allowancePercentage = 100,
  playMode = PlayModeType.HANDICAP,
  participantStrokes = [],
  // Lo que tiene el servidor, sin la cola de este móvil: con eso dice
  // Actividad si una partida terminada cuenta. Sin él, lo que se pinta
  holeScoresDelServidor = null,
  // No es «esta terminada», es «pinta el distintivo de partida cerrada»: se le
  // pasa true tambien para una cancelada, y con el nombre viejo la siguiente
  // condicion que alguien colgara de el se activaria ahi sin querer.
  showFinalBadge = false,
  isCancelled = false,
  matchFormat = null,
}) => {
  const { t } = useTranslation('quickMatch');

  const isFreePlay = esJuegoLibre(scoringFormat);

  // La vuelta propia se enseña en los dos formatos. En juego libre la columna
  // "Resultado" va con el reparto del partido —el allowance WHS del 95%— y el
  // historial destacaba el de hándicap entero: dos números distintos para la
  // misma vuelta, uno en cada pantalla y sin nada que lo explicara, que es el
  // fallo que este servicio existe para cerrar.
  const myRound = PersonalRoundCalculator.compute({
    me:
      participants.find((p) => p.participantId === currentParticipantId) ??
      null,
    participants,
    holes,
    holeScores,
    tees,
    participantStrokes,
    matchFormat,
    scoringFormat,
    allowancePercentage,
    playMode,
  });

  if (!isFreePlay) {
    // La vuelta propia va FUERA del marcador: el backend deja el standing en
    // null mientras no haya un hoyo anotado por todos, así que dentro se perdía
    // la vuelta de quien sí había anotado la suya entera.
    return (
      <div data-testid="quick-match-classification-table">
        <MatchStandingSummary
          participants={participants}
          standing={standing}
          holeScores={holeScoresDelServidor ?? holeScores}
          matchFormat={matchFormat}
          terminada={showFinalBadge && !isCancelled}
          cancelada={isCancelled}
        />
        <PersonalRound round={myRound} className="pb-4" />
      </div>
    );
  }

  const isMedal = scoringFormat === ScoringFormat.MEDAL;
  // Exactamente el mismo reparto que pinta la tarjeta: el del servidor si hay
  // red, el local si no. Recalcularlo aquí por separado abría la puerta a que
  // las dos pestañas diesen puntos distintos para el mismo jugador, que es el
  // fallo que este trabajo viene a cerrar.
  const allocation = MatchPlayStrokeAllocator.resolve({
    participantStrokes,
    participants,
    holes,
    tees,
    matchFormat: null,
    allowancePercentage,
    playMode,
  });

  const rank = isMedal
    ? StablefordCalculator.rankParticipantsByMedal
    : StablefordCalculator.rankParticipants;
  // Con las salidas, para que cada uno puntúe contra el par de SU barra: sin
  // ellas esta tabla contaba contra la del campo mientras la tarjeta de al lado
  // ya usaba la propia. Ver FE #417.
  const ranking = rank(participants, holes, holeScores, allocation, tees);

  return (
    <div data-testid="quick-match-classification-table">
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-linea bg-tarjeta text-tinta-suave">
              <th className="px-2 py-1.5 text-left font-medium">#</th>
              <th className="px-2 py-1.5 text-left font-medium">
                {t('scoring.classification.player')}
              </th>
              {isMedal ? (
                <>
                  <th className="px-2 py-1.5 text-center font-medium">
                    {t('scoring.classification.result')}
                  </th>
                  <th className="px-2 py-1.5 text-center font-medium">
                    {t('scoring.classification.netStrokes')}
                  </th>
                </>
              ) : (
                <th className="px-2 py-1.5 text-center font-medium">
                  {t('scoring.classification.points')}
                </th>
              )}
              <th className="px-2 py-1.5 text-center font-medium">
                {t('scoring.classification.strokes')}
              </th>
              <th className="px-2 py-1.5 text-center font-medium">
                {t('scoring.classification.hole')}
              </th>
            </tr>
          </thead>
          <tbody>
            {ranking.map((row, index) => {
              const atrasado =
                participantesAlDia !== null &&
                !participantesAlDia.includes(row.participantId);
              return (
                <tr
                  key={row.participantId}
                  data-testid={`quick-match-clasificacion-fila-${row.participantId}`}
                  className={
                    row.participantId === currentParticipantId
                      ? 'bg-mejor-bola'
                      : index % 2 === 1
                        ? 'bg-tarjeta'
                        : ''
                  }
                >
                  {/* Sin puesto mientras falten datos: el orden mezclaría lo
                    nuestro al día con lo suyo de hace rato, y pondría un «1»
                    al lado de nuestro nombre solo porque a ellos no se les ha
                    contado lo que llevan hecho desde el corte */}
                  <td className="px-2 py-1.5 text-left text-tinta-suave">
                    {participantesAlDia === null ? (
                      // El puesto lo da el desempate por hándicap (H): a igual
                      // resultado y mismo hándicap exacto se comparte, «T2»,
                      // como en la clasificación del torneo
                      <span data-testid="quick-match-clasificacion-puesto">
                        {/* Sin hoyos anotados no hay puesto (va al final) */}
                        {row.position == null
                          ? '·'
                          : row.tied
                            ? `T${row.position}`
                            : row.position}
                      </span>
                    ) : (
                      '·'
                    )}
                  </td>
                  <td className="px-2 py-1.5 text-left font-medium text-tinta">
                    {row.name}
                    {row.participantId === currentParticipantId && (
                      <span className="ml-1 text-xs text-tinta">
                        ({t('scoring.classification.you')})
                      </span>
                    )}
                    {/* Con texto y no solo con un gris: al sol el texto apagado
                      no se lee, y un lector de pantalla no ve el color */}
                    {atrasado && (
                      <span className="ml-1 rounded border border-borde px-1 text-xs text-tinta-suave">
                        {t('scoring.classification.stale')}
                      </span>
                    )}
                  </td>
                  {isMedal ? (
                    <>
                      <td className="px-2 py-1.5 text-center font-bold text-tinta">
                        {row.holesPlayed
                          ? StablefordCalculator.formatToPar(
                              row.netStrokes - row.parPlayed,
                            )
                          : '-'}
                        {showFinalBadge && (
                          <FinishedBadge t={t} isCancelled={isCancelled} />
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-center text-tinta">
                        {row.holesPlayed ? row.netStrokes : '-'}
                        {showFinalBadge && (
                          <FinishedBadge t={t} isCancelled={isCancelled} />
                        )}
                      </td>
                    </>
                  ) : (
                    <td className="px-2 py-1.5 text-center font-bold text-tinta">
                      {row.stablefordPoints}
                      {showFinalBadge && (
                        <FinishedBadge t={t} isCancelled={isCancelled} />
                      )}
                    </td>
                  )}
                  <td className="px-2 py-1.5 text-center text-tinta">
                    {row.totalStrokes || '-'}
                    {showFinalBadge && (
                      <FinishedBadge t={t} isCancelled={isCancelled} />
                    )}
                  </td>
                  <td className="px-2 py-1.5 text-center text-tinta-suave">
                    {row.holesPlayed || '-'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {/* Fuera del contenedor con scroll: dentro, el `text-center` centraba
          sobre el ancho de la TABLA —unos 500px con cuatro jugadores— y en un
          móvil de 375px media línea quedaba fuera de pantalla, con scroll
          lateral para leer la vuelta de uno mismo.

          El paréntesis con la lectura del partido se enseña en los dos formatos
          libres. En MEDAL cuadra con la columna "Resultado", que va con el
          reparto del partido; en STABLEFORD no hay ninguna otra cifra al par en
          pantalla, pero el número sigue siendo el que decidió los puntos de la
          tabla de arriba, y es el que difiere del que destaca el historial. */}
      <PersonalRound round={myRound} className="py-3" />
    </div>
  );
};

export default QuickMatchClassificationTable;
