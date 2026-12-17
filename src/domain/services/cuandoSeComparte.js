import { CompetitionStatusEnum } from '../value_objects/CompetitionStatus';
import MatchStatus from '../value_objects/MatchStatus';
import { MatchFormat } from '../value_objects/MatchFormat';
import { ValidationStatus } from '../value_objects/ValidationStatus';
import {
  MIN_HOYOS_QUE_CUENTAN,
  bandosDelMatchPlay,
  cuentaElMatchPlay,
} from './matchPlayQueCuenta';

/**
 * Cuándo se ofrece «Compartir» por WhatsApp (ADR-068, casos F): solo donde la API
 * no lo rechazaría. Sin empezar, sin terminar (la partida rápida) o sin hoyos, no.
 */

const GENERAL_COMPARTIBLE = new Set([
  CompetitionStatusEnum.IN_PROGRESS,
  CompetitionStatusEnum.COMPLETED,
]);

/** La general de un torneo: en juego o terminado. */
export const sePuedeCompartirLaGeneral = (status) =>
  GENERAL_COMPARTIBLE.has(status);

/**
 * Un partido de la Ryder: en juego con algún hoyo decidido (`standing`), o
 * terminado con resultado. Uno ganado sin jugar o concedido no tiene resultado.
 */
export const sePuedeCompartirElPartido = (partido) =>
  (partido?.status === MatchStatus.IN_PROGRESS && Boolean(partido.standing)) ||
  (partido?.status === MatchStatus.COMPLETED && Boolean(partido.result));

/** La general de una Ryder: con algún partido con marcador o resultado. */
export const sePuedeCompartirLaGeneralDeLaRyder = (partidos) =>
  (partidos ?? []).some((p) => Boolean(p.standing || p.result));

/** La tarjeta de un jugador de torneo: con algún hoyo validado. */
export const tieneHoyosValidados = (scores, userId) =>
  (scores ?? []).some((hoyo) =>
    hoyo.playerScores?.some(
      (golpe) =>
        golpe.userId === userId &&
        golpe.validationStatus === ValidationStatus.MATCH,
    ),
  );

/** La tarjeta de un participante de una partida rápida: con algún hoyo anotado. */
export const tieneHoyosAnotados = (holeScores, participantId) =>
  (holeScores ?? []).some((hoyo) => hoyo.participantId === participantId);

/**
 * La clasificación de una partida rápida terminada, con la regla de Actividad: en
 * match play, que el resultado cuente (decidido antes del 18, o los dos bandos con
 * los mismos hoyos y al menos nueve); si no, alguien con nueve hoyos DISTINTOS.
 */
export const sePuedeCompartirLaRapida = (partida) => {
  // La de la pantalla (`QuickMatchAssembler.toSimpleDTO`): `isCompleted` es un sí o no
  if (partida?.isCompleted !== true) return false;
  const holeScores = partida.holeScores ?? [];
  if (partida.matchFormat) {
    const { standing } = partida;
    if (!standing?.status) return false;
    return cuentaElMatchPlay({
      holeScores,
      ...bandosDelMatchPlay(partida.participants ?? []),
      matchFormat: partida.matchFormat,
      decididaAntes: Boolean(standing.isDecided) && standing.holesRemaining > 0,
    });
  }
  const porJugador = new Map();
  for (const { participantId, holeNumber } of holeScores) {
    if (!porJugador.has(participantId))
      porJugador.set(participantId, new Set());
    porJugador.get(participantId).add(holeNumber);
  }
  return [...porJugador.values()].some(
    (hoyos) => hoyos.size >= MIN_HOYOS_QUE_CUENTAN,
  );
};

/** Las estadísticas propias: con alguna vuelta. */
export const sePuedenCompartirLasEstadisticas = (estadisticas) =>
  (estadisticas?.roundsPlayed ?? 0) > 0;

/**
 * Las tarjetas que se comparten de un partido de la Ryder: la de cada jugador con
 * algún hoyo validado; en foursomes, una por pareja (juegan una bola: las dos darían
 * la misma), a nombre de los dos.
 * @returns {Array<{id: string, nombre: string}>}
 */
export const tarjetasDelPartido = (jugadores, scores, matchFormat) => {
  const todos = jugadores ?? [];
  if (matchFormat !== MatchFormat.FOURSOMES)
    return todos
      .filter((j) => tieneHoyosValidados(scores, j.userId))
      .map((j) => ({ id: j.userId, nombre: j.userName }));
  const equipos = [...new Set(todos.map((j) => j.team))];
  return equipos.flatMap((equipo) => {
    const pareja = todos.filter((j) => j.team === equipo);
    if (!pareja.some((j) => tieneHoyosValidados(scores, j.userId))) return [];
    return [
      {
        id: pareja[0].userId,
        nombre: pareja.map((j) => j.userName).join(' / '),
      },
    ];
  });
};
