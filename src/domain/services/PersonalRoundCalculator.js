import StablefordCalculator from './StablefordCalculator';
import MatchPlayStrokeAllocator from './MatchPlayStrokeAllocator';
import {
  entryAtOf,
  groupParticipantsBySide,
  sideCardHolder,
} from './FoursomesSides';
import { defaultAllowanceFor } from './defaultAllowance';
import { MatchFormat } from '../value_objects/MatchFormat';
import { PlayModeType } from '../value_objects/HandicapSettings';
import { permiteLaRaya } from './permiteLaRaya';

// La segunda cifra de la clasificación, «Con tu hándicap entero» (8 dic 2026).
// «Tu vuelta» es siempre la real de la partida, con su allowance (24 oct 2026).
const PERSONAL_ROUND_ALLOWANCE = 100;

/**
 * Golpes brutos del BANDO en foursomes: una bola por hoyo, la anote quien la
 * anote.
 *
 * Contarlos con `computeParticipantTotals(me, ...)` daba los golpes de quien
 * mira la pantalla bajo la etiqueta «Del equipo»: con la tarjeta llevada como
 * se juega —cada hoyo a nombre de quien golpeó— se perdían todos los hoyos del
 * compañero. Ver FE #420.
 *
 * Se toma UN score por hoyo y **nunca se suman los dos compañeros**: antes de
 * ese cambio ambos anotaban el mismo golpe, así que sumarlos duplicaría el
 * total de las vueltas ya jugadas.
 *
 * Sin `team` —partidas viejas, o un dato incompleto— el bando es el propio
 * jugador: se vuelve al comportamiento anterior en vez de mezclar a los cuatro.
 *
 * Cuál es la nota del bando lo decide `sideEntryOf`, la misma regla que usan la
 * pantalla de anotación y la tarjeta: aquí se recorrían los golpes anotados en
 * el orden del backend y allí los jugadores, así que con dos anotaciones del
 * mismo hoyo el total podía no cuadrar con lo que enseñaba la tarjeta.
 *
 * Un hoyo RECOGIDO cuenta: está jugado, y el resultado del partido lo trata
 * como cualquier otro. Vale su doble bogey NETO, `par + 2 + golpes recibidos`
 * (Agustín, 23 oct 2026). Es la misma cuenta que hace `_foursomes_side_strokes`
 * en el backend, del que este total tiene que seguir sin separarse.
 */

// Los parámetros de `compute` y `runningResult`, con sus valores por defecto.
// Como en un parámetro por defecto, solo se rellena lo que llega `undefined`
/** @type {Readonly<{me: Object|null, participants: Array<Object>, holes: Array<Object>, holeScores: Array<Object>, tees: Array<Object>, participantStrokes: Array<Object>, matchFormat: ?string, scoringFormat: ?string, allowancePercentage: ?number, playMode: string}>} */
const PARAMETROS_POR_DEFECTO = Object.freeze({
  me: null,
  participants: [],
  holes: [],
  holeScores: [],
  tees: [],
  participantStrokes: [],
  matchFormat: null,
  scoringFormat: null,
  allowancePercentage: null,
  playMode: PlayModeType.HANDICAP,
});

// «Tu vuelta» cuenta cada hoyo como mucho doble bogey NETO donde se puede
// recoger —Stableford y match play—: escribir un 9 donde la raya vale 7 no
// puede salir peor que la raya (Agustín, 8 dic 2026). En Medal cuenta cada
// golpe; sin formato conocido, tampoco hay tope. Solo el neto: el bruto es el
// que se escribió. Gemelo en la API: `cap_at_net_double_bogey` de
// `ComebackGolfApi/src/shared/domain/services/stroke_play_scoring.py`, que en
// las estadísticas topa siempre, también en Medal (diferencia a propósito)
const opcionesDeLaVuelta = ({ scoringFormat, matchFormat }) => ({
  capAtNetDoubleBogey: permiteLaRaya({ scoringFormat, matchFormat }),
});

const conDefectos = (params = {}) => ({
  ...PARAMETROS_POR_DEFECTO,
  ...Object.fromEntries(
    Object.entries(params).filter(([, valor]) => valor !== undefined),
  ),
});

// Sin allowance conocido, el WHS por defecto del formato —95% en partido libre,
// 90% en fourball…—, el mismo que aplica el backend; no el 100% a ciegas
const allowanceDelPartido = ({ matchFormat, allowancePercentage }) =>
  allowancePercentage ?? defaultAllowanceFor(matchFormat);

// El reparto del partido: el que guardó el backend si lo hay, el local si no
const repartoDelPartido = (p) =>
  MatchPlayStrokeAllocator.resolve({
    participantStrokes: p.participantStrokes,
    participants: p.participants,
    holes: p.holes,
    tees: p.tees,
    matchFormat: p.matchFormat,
    allowancePercentage: allowanceDelPartido(p),
    playMode: p.playMode,
  });

const sideTotals = (
  me,
  participants,
  holes,
  holeScores,
  tees = [],
  allocation = {},
) => {
  const members = groupParticipantsBySide(participants).find((side) =>
    side.some((p) => p.participantId === me.participantId),
  ) ?? [me];

  const entryAt = entryAtOf(holeScores);
  // El par de la raya sale de la tarjeta del PRIMERO del bando —a cuyo nombre se
  // guarda la bola—, no de `holes`, que es la de la primera barra del campo: en
  // 25 de los 800 campos federados el par cambia entre barras, y ahí el bruto de
  // aquí y el del historial se separaban por un golpe. `_side_pars` en el
  // backend resuelve la misma barra.
  const sideCard = MatchPlayStrokeAllocator.holeCardFor(
    members[0],
    holes,
    tees,
  );
  const parAt = (holeNumber) =>
    sideCard.find((h) => h.holeNumber === holeNumber)?.par ??
    holes.find((h) => h.holeNumber === holeNumber)?.par ??
    null;

  let totalStrokes = 0;
  let holesPlayed = 0;

  for (const hole of holes) {
    const entries = members
      .map((member) => entryAt(hole.holeNumber)(member.participantId))
      .filter(Boolean);
    // Sin ninguna anotación el hoyo está por jugar y no cuenta.
    if (entries.length === 0) continue;

    // Con dos anotaciones del mismo hoyo manda el MENOR de los números, que es
    // con el que `ScoringService._best_ball` adjudica el hoyo: contar aquí uno
    // y resolver el partido con otro dejaría unos golpes que no explican su
    // resultado. Ojo, no es la regla de la tarjeta —allí manda el primero del
    // bando, para que todas las pantallas pinten la misma bola—; aquí lo que se
    // persigue es cuadrar con el resultado.
    const numbers = entries
      .map((entry) => entry.score)
      .filter((score) => score != null);
    if (numbers.length > 0) {
      totalStrokes += Math.min(...numbers);
      holesPlayed += 1;
      continue;
    }

    // Solo rayas: el bando recogió. Sin el par de su barra no hay con qué
    // contarlo, y antes que inventar un número se deja el hoyo fuera, igual que
    // hace `_foursomes_side_strokes`. Vale su doble bogey neto con los golpes
    // del bando en el partido: comparten bola y reparto, el del titular
    // (`sideCardHolder`, el mismo que la tarjeta).
    const par = parAt(hole.holeNumber);
    if (par == null) continue;
    totalStrokes += StablefordCalculator.netDoubleBogey(
      par,
      StablefordCalculator.strokesOnHole(
        allocation,
        sideCardHolder(members).participantId,
        hole.holeNumber,
      ),
    );
    holesPlayed += 1;
  }

  return { totalStrokes, holesPlayed };
};

/**
 * «Tu vuelta»: cómo va o cómo jugó uno su vuelta, neto contra el par.
 *
 * El número es UNO en todas partes (Agustín, 24 oct y 8 dic 2026, opción B):
 * su hándicap de juego en la partida —con el allowance del formato— repartido
 * por los índices de su barra. Lo enseñan la anotación (`runningResult`), el
 * historial (`vueltaDelHistorial`) y la clasificación (`compute`). La
 * clasificación añade, solo cuando sale distinto, el mismo cálculo con su
 * hándicap de juego ENTERO (100 %), que es el que se compara con cualquier
 * otra vuelta suya.
 *
 * La lectura con el reparto del partido —por diferencia en match play, donde
 * el de hándicap más bajo no recibe ninguno— ya no se enseña: la clasificación
 * de arriba dice quién gana, y esa cifra no decía cómo jugó nadie.
 *
 * En Stableford y match play cada hoyo cuenta como mucho doble bogey neto
 * (`opcionesDeLaVuelta`), en las dos cifras.
 *
 * La del hándicap entero se calcula aquí contra el CR/SR que tenga la barra
 * hoy: el backend no guarda ningún reparto al 100 %. Corregir la valoración de
 * una barra la cambia en partidas ya jugadas.
 */
class PersonalRoundCalculator {
  /**
   * @param {Object} params Lo que no llegue (o llegue `undefined`) toma el valor de PARAMETROS_POR_DEFECTO
   * @param {Object|null} [params.me] Participante del que es la vuelta
   * @param {Array<Object>} [params.participants] Todos los participantes
   * @param {Array<Object>} [params.holes] Tarjeta de referencia del campo
   * @param {Array<Object>} [params.holeScores] Golpes anotados
   * @param {Array<Object>} [params.tees] Salidas del campo
   * @param {Array<Object>} [params.participantStrokes] Reparto que mandó el backend
   * @param {?string} [params.matchFormat] SINGLES/FOURBALL/FOURSOMES, o null en juego libre
   * @param {?string} [params.scoringFormat] STABLEFORD/MEDAL en juego libre: con
   *   Stableford (o match play) cada hoyo cuenta como mucho doble bogey neto
   * @param {?number} [params.allowancePercentage] Allowance efectivo del partido
   * @param {string} [params.playMode] HANDICAP o SCRATCH
   * @returns {?{personalToPar: ?string, fullHandicapToPar: ?string, totalStrokes: number}}
   *   `personalToPar`, «Tu vuelta»: el mismo número que la anotación y el
   *   historial. `fullHandicapToPar`, con el hándicap de juego entero, o null
   *   si coincide: repetir el mismo número solo es ruido. En foursomes las DOS
   *   son null y solo quedan los golpes brutos del equipo, así que quien lo
   *   pinte tiene que mirar `personalToPar` y no si el objeto es null.
   *   `totalStrokes` son los golpes brutos.
   */
  static compute(params) {
    const p = conDefectos(params);
    const { me, participants, holes, holeScores, tees, matchFormat, playMode } =
      p;
    if (!me) return null;

    // En foursomes se juega a golpes alternos con una sola bola: lo anotado es
    // del equipo, así que no hay vuelta propia que enseñar y las dos lecturas
    // salen a null. Los golpes brutos sí son un hecho del equipo, y sin ellos
    // la tarjeta del historial se quedaba entera en blanco. La regla vive AQUÍ
    // y no en cada pantalla.
    if (matchFormat === MatchFormat.FOURSOMES) {
      // Las salidas y el reparto del partido hacen falta para la raya: su par
      // es el de la barra del bando y vale su doble bogey neto
      const teamTotals = sideTotals(
        me,
        participants,
        holes,
        holeScores,
        tees,
        repartoDelPartido(p),
      );
      if (!teamTotals.holesPlayed) return null;
      return {
        personalToPar: null,
        fullHandicapToPar: null,
        totalStrokes: teamTotals.totalStrokes,
      };
    }

    // El par sale de la barra del jugador (`computeParticipantTotals`), todo o
    // nada como el backend (FE #417, BE #215)
    const totals = totalesDeLaPartida(p);
    if (!totals?.holesPlayed) return null;

    const fullTotals = StablefordCalculator.computeParticipantTotals(
      me,
      holes,
      holeScores,
      MatchPlayStrokeAllocator.allocate({
        participants,
        holes,
        tees,
        matchFormat: null,
        allowancePercentage: PERSONAL_ROUND_ALLOWANCE,
        playMode,
      }),
      tees,
      opcionesDeLaVuelta(p),
    );

    const personalToPar = StablefordCalculator.formatToPar(
      totals.netStrokes - totals.parPlayed,
    );
    const fullHandicapToPar = StablefordCalculator.formatToPar(
      fullTotals.netStrokes - fullTotals.parPlayed,
    );

    return {
      personalToPar,
      fullHandicapToPar:
        fullHandicapToPar === personalToPar ? null : fullHandicapToPar,
      totalStrokes: totals.totalStrokes,
    };
  }

  /**
   * «Tu vuelta» en la tarjeta propia de un torneo (Agustín, 8 dic 2026): la de
   * la ronda que se ve, con los golpes que recibe en ella ya resueltos por
   * quien llama. El mismo cálculo que la partida rápida: con tope de doble
   * bogey neto en Stableford y match play, sin él en Medal. Nunca el
   * `to_par_net` de la API, que no lleva tope.
   *
   * @param {{
   *   holes: Array<Object>,
   *   holeScores: Array<{holeNumber: number, score: ?number}>,
   *   strokesByHole: Object<number, number>,
   *   scoringFormat?: ?string,
   *   matchFormat?: ?string,
   * }} params `holeScores`: solo los hoyos que anotó (null es la raya)
   * @returns {?{toPar: number, toParLabel: string, holesPlayed: number}}
   *   null en foursomes (una bola por bando) o sin hoyos anotados
   */
  static vueltaConSusGolpes({
    holes = [],
    holeScores = [],
    strokesByHole = {},
    scoringFormat = null,
    matchFormat = null,
  }) {
    if (matchFormat === MatchFormat.FOURSOMES) return null;
    const yo = { participantId: 'yo', handicap: 0 };
    const totals = StablefordCalculator.computeParticipantTotals(
      yo,
      holes.filter((h) => Number.isFinite(h.par)),
      holeScores.map((h) => ({ ...h, participantId: 'yo' })),
      { yo: { strokesByHole } },
      [],
      opcionesDeLaVuelta({ scoringFormat, matchFormat }),
    );
    if (!totals.holesPlayed) return null;
    const toPar = totals.netStrokes - totals.parPlayed;
    return {
      toPar,
      toParLabel: StablefordCalculator.formatToPar(toPar),
      holesPlayed: totals.holesPlayed,
    };
  }

  /**
   * «Tu vuelta» mientras se anota: el acumulado neto contra el par de quien
   * anota, sobre los hoyos ya anotados.
   *
   * Se mide con su hándicap de juego PROPIO —el «Hcp de juego» de su tarjeta:
   * su hándicap con el allowance del formato— repartido por los índices de SU
   * barra. No con el reparto del partido: en match play ese es la diferencia y
   * el de hándicap más bajo no recibiría ningún golpe. Tampoco con el 100% de
   * `compute`: aquí se quiere el número del juego que se está jugando.
   *
   * El hándicap de juego sale de `resolve`, el mismo sitio del que lo lee la
   * tarjeta: el del backend si lo hay, el local si no. Si el backend manda un
   * reparto en el que falta quien anota, su hándicap de juego local con el
   * allowance del partido, no 0: con 0 «Tu vuelta» saldría a bruto.
   *
   * Solo el neto: los puntos Stableford se ven en la clasificación (22 oct).
   *
   * @param {Object} params Los de `compute`
   * @returns {?{toPar: ?number, toParLabel: ?string, holesPlayed: number}}
   *   null en foursomes —una bola por bando, no hay vuelta propia— o sin
   *   jugador. Sin hoyos anotados, `toPar` y `toParLabel` son null.
   */
  static runningResult(params) {
    const totals = totalesDeLaPartida(params);
    if (!totals) return null;

    const toPar = totals.holesPlayed
      ? totals.netStrokes - totals.parPlayed
      : null;
    return {
      toPar,
      toParLabel:
        toPar === null ? null : StablefordCalculator.formatToPar(toPar),
      holesPlayed: totals.holesPlayed,
    };
  }

  /**
   * «Tu vuelta» en el historial de partidas rápidas: la real de la partida, la
   * misma que se ve al anotar (Agustín, 24 oct 2026; deshace el 100 % del 18
   * ago). Con la forma de `compute`, para pintarla igual; sin la cifra del
   * partido al lado, que ya es esta. En foursomes, los golpes del bando.
   *
   * @param {Object} params Los de `compute`
   * @returns {?{personalToPar: ?string, fullHandicapToPar: ?string, totalStrokes: number}}
   *   `fullHandicapToPar` llega siempre null: aquí no se calcula, y en foursomes
   *   `compute` también lo deja en null
   */
  static vueltaDelHistorial(params) {
    if (params?.matchFormat === MatchFormat.FOURSOMES)
      return PersonalRoundCalculator.compute(params);
    const totals = totalesDeLaPartida(params);
    if (!totals?.holesPlayed) return null;
    return {
      personalToPar: StablefordCalculator.formatToPar(
        totals.netStrokes - totals.parPlayed,
      ),
      fullHandicapToPar: null,
      totalStrokes: totals.totalStrokes,
    };
  }
}

/**
 * Los totales de la vuelta con el hándicap de juego de la partida, repartido
 * por los índices de su barra: lo que miden «Tu vuelta» al anotar y en el
 * historial. Null en foursomes o sin jugador.
 */
function totalesDeLaPartida(params) {
  const p = conDefectos(params);
  const { me, holes, holeScores, tees, matchFormat, playMode } = p;
  if (!me || matchFormat === MatchFormat.FOURSOMES) return null;

  // En SCRATCH nadie recibe golpes, diga lo que diga un reparto viejo
  const playingHandicap =
    playMode === PlayModeType.SCRATCH
      ? 0
      : (repartoDelPartido(p)[me.participantId]?.playingHandicap ??
        MatchPlayStrokeAllocator.playingHandicap(
          me,
          holes,
          tees,
          allowanceDelPartido(p),
        ));

  return StablefordCalculator.computeParticipantTotals(
    me,
    holes,
    holeScores,
    {
      [me.participantId]: MatchPlayStrokeAllocator.ownStrokes(
        me,
        holes,
        tees,
        playingHandicap,
      ),
    },
    tees,
    opcionesDeLaVuelta(p),
  );
}

export default PersonalRoundCalculator;
