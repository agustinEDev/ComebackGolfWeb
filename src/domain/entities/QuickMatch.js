import QuickMatchStatus from '../value_objects/QuickMatchStatus';
import { isValidMatchFormat } from '../value_objects/MatchFormat';
import { isValidScoringFormat } from '../value_objects/ScoringFormat';
import { PlayModeType } from '../value_objects/HandicapSettings';

const MAX_NAME_LENGTH = 100;

/**
 * Entity: QuickMatch
 *
 * Represents an informal match between friends, without a full tournament.
 * Participants are embedded plain data (registered friends or guests without
 * an account), matching the backend's read model (no separate aggregate).
 *
 * Immutability: All state-changing methods return a NEW instance.
 */
class QuickMatch {
  #id;
  #creatorId;
  #golfCourseId;
  #matchFormat;
  #scoringFormat;
  #allowancePercentage;
  #effectiveAllowance;
  #playMode;
  #participantStrokes;
  #status;
  #name;
  #participants;
  #scorerIds;
  #holeScores;
  #standing;
  #scoringAssignments;
  #excludedFromStats;
  #createdAt;
  // Cuando se jugó (H5): al empezar, o al crearla si no empezó. Nulo con un backend viejo
  #playedAt;
  #updatedAt;
  // Reabrir (web #146; API ADR-065). Los de «puede» los resuelve el servidor
  // para quien pregunta: aquí no se recalcula la regla de los 7 días ni el
  // tope de 3 reaperturas
  #finishedAt;
  #reopenedAt;
  #reopenUntil;
  // Hasta cuándo se ocupa o libera un hueco de la terminada (48 h, API #164)
  #slotsClaimableUntil;
  #canReopen;
  #reopensLeft;
  // null: no se sabe (backend viejo o copia guardada), y cancelar sigue como hoy
  #canCancel;

  constructor({
    id,
    creatorId,
    golfCourseId,
    matchFormat = null,
    scoringFormat = null,
    allowancePercentage = null,
    effectiveAllowance = 100,
    playMode = PlayModeType.HANDICAP,
    participantStrokes = [],
    status,
    name = null,
    participants = [],
    scorerIds = [],
    holeScores = [],
    standing = null,
    scoringAssignments = [],
    excludedFromStats = false,
    createdAt = null,
    updatedAt = null,
    playedAt = null,
    finishedAt = null,
    reopenedAt = null,
    reopenUntil = null,
    slotsClaimableUntil,
    canReopen = false,
    reopensLeft = null,
    canCancel = null,
  }) {
    if (!id || typeof id !== 'string') {
      throw new TypeError('id must be a non-empty string');
    }
    if (!creatorId || typeof creatorId !== 'string') {
      throw new TypeError('creatorId must be a non-empty string');
    }
    if (!golfCourseId || typeof golfCourseId !== 'string') {
      throw new TypeError('golfCourseId must be a non-empty string');
    }
    if ((matchFormat == null) === (scoringFormat == null)) {
      throw new TypeError(
        'Exactly one of matchFormat or scoringFormat must be provided',
      );
    }
    if (matchFormat != null && !isValidMatchFormat(matchFormat)) {
      throw new TypeError(`Invalid matchFormat: ${matchFormat}`);
    }
    if (scoringFormat != null && !isValidScoringFormat(scoringFormat)) {
      throw new TypeError(`Invalid scoringFormat: ${scoringFormat}`);
    }
    if (
      name != null &&
      (typeof name !== 'string' || name.length > MAX_NAME_LENGTH)
    ) {
      throw new TypeError(
        `name must be a string of at most ${MAX_NAME_LENGTH} characters`,
      );
    }
    if (!(status instanceof QuickMatchStatus)) {
      throw new TypeError('status must be a QuickMatchStatus instance');
    }

    this.#id = id;
    this.#creatorId = creatorId;
    this.#golfCourseId = golfCourseId;
    this.#matchFormat = matchFormat;
    this.#scoringFormat = scoringFormat;
    this.#allowancePercentage = allowancePercentage;
    this.#effectiveAllowance = effectiveAllowance;
    this.#playMode = playMode;
    this.#participantStrokes = participantStrokes;
    this.#status = status;
    this.#name = name;
    this.#participants = participants;
    this.#scorerIds = scorerIds;
    this.#holeScores = holeScores;
    this.#standing = standing;
    this.#scoringAssignments = scoringAssignments;
    this.#excludedFromStats = excludedFromStats;
    this.#createdAt = createdAt ? new Date(createdAt) : new Date();
    this.#updatedAt = updatedAt ? new Date(updatedAt) : new Date();
    this.#playedAt = playedAt ? new Date(playedAt) : null;
    this.#finishedAt = finishedAt ? new Date(finishedAt) : null;
    this.#reopenedAt = reopenedAt ? new Date(reopenedAt) : null;
    this.#reopenUntil = reopenUntil ? new Date(reopenUntil) : null;
    // undefined (no se sabe) se conserva; null es «sin huecos»
    this.#slotsClaimableUntil =
      slotsClaimableUntil && new Date(slotsClaimableUntil);
    // Lo que no llega, o no es lo que debe, no abre ninguna puerta
    this.#canReopen = canReopen === true;
    this.#reopensLeft = Number.isInteger(reopensLeft) ? reopensLeft : null;
    this.#canCancel = typeof canCancel === 'boolean' ? canCancel : null;
  }

  // === Factory Methods ===

  static fromPersistence(props) {
    return new QuickMatch(props);
  }

  // === Getters ===

  get id() {
    return this.#id;
  }

  get creatorId() {
    return this.#creatorId;
  }

  get golfCourseId() {
    return this.#golfCourseId;
  }

  get matchFormat() {
    return this.#matchFormat;
  }

  get scoringFormat() {
    return this.#scoringFormat;
  }

  get allowancePercentage() {
    return this.#allowancePercentage;
  }

  get effectiveAllowance() {
    return this.#effectiveAllowance;
  }

  /** 'SCRATCH' (golpes brutos) o 'HANDICAP' (reparto WHS). */
  get playMode() {
    return this.#playMode;
  }

  /**
   * Reparto de golpes ya resuelto por el backend, cuando viene el detalle.
   *
   * Es el dato bueno mientras haya red: son los mismos golpes con los que se ha
   * decidido cada hoyo. Sin conexión, `MatchPlayStrokeAllocator` lo recalcula.
   */
  get participantStrokes() {
    return this.#participantStrokes;
  }

  usesHandicap() {
    return this.#playMode !== PlayModeType.SCRATCH;
  }

  get status() {
    return this.#status;
  }

  get name() {
    return this.#name;
  }

  get participants() {
    return this.#participants;
  }

  get scorerIds() {
    return this.#scorerIds;
  }

  /**
   * True si QUIEN pide la partida la ha dejado fuera de sus estadísticas.
   *
   * Es una marca por usuario, no un estado de la partida: la misma cuenta para
   * un jugador y no para otro. La resuelve el servidor contra quien pregunta.
   */
  get excludedFromStats() {
    return this.#excludedFromStats;
  }

  get holeScores() {
    return this.#holeScores;
  }

  get standing() {
    return this.#standing;
  }

  get scoringAssignments() {
    return this.#scoringAssignments;
  }

  get createdAt() {
    return this.#createdAt;
  }

  get updatedAt() {
    return this.#updatedAt;
  }

  get playedAt() {
    return this.#playedAt;
  }

  /** Cuándo se terminó por última vez; nulo en juego o si no se sabe. */
  get finishedAt() {
    return this.#finishedAt;
  }

  /** Cuándo se reabrió; en juego y con él, es una partida reabierta. */
  get reopenedAt() {
    return this.#reopenedAt;
  }

  /** Hasta cuándo se puede reabrir, según el servidor. */
  get reopenUntil() {
    return this.#reopenUntil;
  }

  /** Hasta cuándo se ocupa o libera un hueco de la terminada, según el servidor. */
  get slotsClaimableUntil() {
    return this.#slotsClaimableUntil;
  }

  /** Si QUIEN pregunta puede reabrirla ahora (lo decide el servidor). */
  get canReopen() {
    return this.#canReopen;
  }

  /** Cuántas reaperturas quedan (de 3); nulo si no se sabe. */
  get reopensLeft() {
    return this.#reopensLeft;
  }

  /** Si QUIEN pregunta puede cancelarla; nulo si no se sabe. */
  get canCancel() {
    return this.#canCancel;
  }

  // === Query Methods ===

  isPending() {
    return this.#status.isPending();
  }

  isInProgress() {
    return this.#status.isInProgress();
  }

  isCompleted() {
    return this.#status.isCompleted();
  }

  isCancelled() {
    return this.#status.isCancelled();
  }

  isCreator(userId) {
    return this.#creatorId === userId;
  }

  isScorer(participantId) {
    return this.#scorerIds.includes(participantId);
  }

  findParticipant(participantId) {
    return (
      this.#participants.find((p) => p.participantId === participantId) || null
    );
  }

  findParticipantByUserId(userId) {
    return this.#participants.find((p) => p.userId === userId) || null;
  }

  // === Serialization ===

  toPersistence() {
    return {
      id: this.#id,
      creatorId: this.#creatorId,
      golfCourseId: this.#golfCourseId,
      matchFormat: this.#matchFormat,
      scoringFormat: this.#scoringFormat,
      allowancePercentage: this.#allowancePercentage,
      effectiveAllowance: this.#effectiveAllowance,
      playMode: this.#playMode,
      participantStrokes: this.#participantStrokes,
      status: this.#status.toString(),
      name: this.#name,
      participants: this.#participants,
      scorerIds: this.#scorerIds,
      excludedFromStats: this.#excludedFromStats,
      holeScores: this.#holeScores,
      standing: this.#standing,
      scoringAssignments: this.#scoringAssignments,
      createdAt: this.#createdAt.toISOString(),
      updatedAt: this.#updatedAt.toISOString(),
      playedAt: this.#playedAt ? this.#playedAt.toISOString() : null,
      finishedAt: this.#finishedAt ? this.#finishedAt.toISOString() : null,
      reopenedAt: this.#reopenedAt ? this.#reopenedAt.toISOString() : null,
      reopenUntil: this.#reopenUntil ? this.#reopenUntil.toISOString() : null,
      slotsClaimableUntil:
        this.#slotsClaimableUntil && this.#slotsClaimableUntil.toISOString(),
      canReopen: this.#canReopen,
      reopensLeft: this.#reopensLeft,
      canCancel: this.#canCancel,
    };
  }

  equals(other) {
    if (!(other instanceof QuickMatch)) {
      return false;
    }
    return this.#id === other.#id;
  }

  toString() {
    const format = this.#matchFormat ?? this.#scoringFormat;
    return `QuickMatch(${this.#id}, ${format}, ${this.#status.toString()})`;
  }
}

export default QuickMatch;
