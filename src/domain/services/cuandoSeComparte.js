import { CompetitionStatusEnum } from '../value_objects/CompetitionStatus';
import MatchStatus from '../value_objects/MatchStatus';
import { ValidationStatus } from '../value_objects/ValidationStatus';

/**
 * Cuándo se ofrece «Compartir» por WhatsApp (ADR-068, casos F): solo donde la API
 * no lo rechazaría. Sin empezar, sin terminar (la partida rápida) o sin hoyos, no.
 */

// Con menos hoyos la vuelta de una partida rápida no cuenta (la regla de Actividad)
const HOYOS_PARA_CONTAR = 9;

const GENERAL_COMPARTIBLE = new Set([
  CompetitionStatusEnum.IN_PROGRESS,
  CompetitionStatusEnum.COMPLETED,
]);

/** La general de un torneo: en juego o terminado. */
export const sePuedeCompartirLaGeneral = (status) =>
  GENERAL_COMPARTIBLE.has(status);

/**
 * Un partido de la Ryder: en juego, o terminado con resultado. Uno ganado sin
 * jugar o concedido no tiene resultado que enseñar.
 */
export const sePuedeCompartirElPartido = (partido) =>
  partido?.status === MatchStatus.IN_PROGRESS ||
  (partido?.status === MatchStatus.COMPLETED && Boolean(partido.result));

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
 * La clasificación de una partida rápida: terminada, y con resultado (match play)
 * o con alguien que llegue a los nueve hoyos.
 */
export const sePuedeCompartirLaRapida = (partida) => {
  // La de la pantalla (`QuickMatchAssembler.toSimpleDTO`): `isCompleted` es un sí o no
  if (partida?.isCompleted !== true) return false;
  if (partida.matchFormat) return Boolean(partida.standing?.status);
  const porJugador = new Map();
  for (const { participantId } of partida.holeScores ?? [])
    porJugador.set(participantId, (porJugador.get(participantId) ?? 0) + 1);
  return [...porJugador.values()].some((n) => n >= HOYOS_PARA_CONTAR);
};

/** Las estadísticas propias: con alguna vuelta. */
export const sePuedenCompartirLasEstadisticas = (estadisticas) =>
  (estadisticas?.roundsPlayed ?? 0) > 0;
