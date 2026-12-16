import QuickMatch from '../../domain/entities/QuickMatch';
import QuickMatchStatus from '../../domain/value_objects/QuickMatchStatus';
import {
  instanteDeLaApi,
  instanteSiEsValido,
} from '../../utils/instanteDeLaApi';

import { PlayModeType } from '../../domain/value_objects/HandicapSettings';

/**
 * QuickMatchMapper - Anti-Corruption Layer
 *
 * Converts API DTOs (snake_case) -> Domain Entities (camelCase).
 * Handles both the base response (creation/actions) and the detail response
 * (hole scores + standing + scoring assignments), since the latter simply
 * adds optional fields on top of the former.
 */
class QuickMatchMapper {
  /**
   * Convert an API DTO to a domain entity
   *
   * @param {Object} apiData - API response data (snake_case)
   * @returns {QuickMatch} Domain entity
   */
  static toDomain(apiData) {
    if (!apiData) {
      throw new Error('QuickMatchMapper.toDomain: apiData is required');
    }

    if (
      !apiData.id ||
      !apiData.creator_id ||
      !apiData.golf_course_id ||
      !apiData.status
    ) {
      throw new Error(
        'QuickMatchMapper.toDomain: Missing required fields (id, creator_id, golf_course_id, status)',
      );
    }

    const participants = (apiData.participants || []).map((p) => ({
      participantId: p.participant_id,
      userId: p.user_id ?? null,
      name: p.name,
      // Solo los invitados: para repetir la partida sin partir `name` (FE #1021)
      firstName: p.first_name ?? null,
      lastName: p.last_name ?? null,
      handicap: p.handicap ?? null,
      team: p.team ?? null,
      isGuest: !!p.is_guest,
      // La API lo llama `tee_color`; el dominio, `color`. Leerlo de `p.color`
      // dejaba la salida siempre en null, y con ella nula
      // `StablefordCalculator.resolveStrokesBasis` devuelve el hándicap bruto
      // en vez del de juego: las tarjetas repartían golpes sin ajustar por
      // slope, course rating ni allowance.
      color: p.tee_color ?? null,
      teeGender: p.tee_gender ?? null,
      // Los huecos del enlace de WhatsApp (ADR-066): reservado sin ocupar, el
      // que alguien ocupó (y cómo se llamaba) y quien entró sin equipo
      reservedForLink: !!p.reserved_for_link,
      claimed: !!p.claimed,
      slotName: p.slot_name ?? null,
      // El id del sitio que ocupó por su enlace (solo lo ve el creador): con
      // él se libera y se saca otro enlace de ESE sitio, no de su cuenta
      slotId: p.slot_id ?? null,
      // Un sitio libre que alguien ocupó con su enlace y volvió a quedar libre
      // (liberado, quitado o se fue), mientras se puede ocupar; solo lo ve el
      // creador. Su `participant_id` es el del sitio
      // Sin el campo (una API anterior), null: entonces vale lo liberado en
      // esta visita
      released: typeof p.released === 'boolean' ? p.released : null,
      teamPending: !!p.team_pending,
      // Si entró por el enlace (solo lo ve el creador): al repetir, no «ya no
      // es tu amigo» de quien nunca lo fue
      joinedViaLink: !!p.joined_via_link,
    }));

    const holeScores = (apiData.hole_scores || []).map((hs) => ({
      holeNumber: hs.hole_number,
      participantId: hs.participant_id,
      score: hs.score,
      recordedByParticipantId: hs.recorded_by_participant_id,
    }));

    const standing = apiData.standing
      ? {
          status: apiData.standing.status,
          leadingTeam: apiData.standing.leading_team ?? null,
          holesPlayed: apiData.standing.holes_played,
          holesRemaining: apiData.standing.holes_remaining,
          isDecided: !!apiData.standing.is_decided,
        }
      : null;

    // Los golpes que el backend ha usado para decidir cada hoyo. Solo vienen en
    // el detalle; en la respuesta base la lista llega vacía y el reparto se
    // recalcula en el cliente (que es lo que permite anotar sin conexión).
    const participantStrokes = (apiData.participant_strokes || []).map(
      (ps) => ({
        participantId: ps.participant_id,
        playingHandicap: ps.playing_handicap,
        // Número de hoyo -> golpes, con signo: negativo si los cede (hándicap plus).
        // Las claves llegan como texto en JSON; se normalizan a número para poder
        // indexar por `holeNumber` sin convertir en cada consulta.
        strokesByHole: Object.fromEntries(
          Object.entries(ps.strokes_by_hole || {}).map(([hole, count]) => [
            Number(hole),
            count,
          ]),
        ),
      }),
    );

    const scoringAssignments = (apiData.scoring_assignments || []).map(
      (sa) => ({
        scorerParticipantId: sa.scorer_participant_id,
        scorerName: sa.scorer_name,
        coveredParticipantIds: sa.covered_participant_ids || [],
      }),
    );

    return QuickMatch.fromPersistence({
      id: apiData.id,
      creatorId: apiData.creator_id,
      golfCourseId: apiData.golf_course_id,
      matchFormat: apiData.match_format ?? null,
      scoringFormat: apiData.scoring_format ?? null,
      allowancePercentage: apiData.allowance_percentage ?? null,
      effectiveAllowance: apiData.effective_allowance ?? 100,
      playMode: apiData.play_mode ?? PlayModeType.HANDICAP,
      status: QuickMatchStatus.fromString(apiData.status),
      name: apiData.name ?? null,
      participants,
      scorerIds: apiData.scorer_ids || [],
      holeScores,
      standing,
      scoringAssignments,
      participantStrokes,
      excludedFromStats: apiData.excluded_from_stats ?? false,
      createdAt: apiData.created_at && instanteDeLaApi(apiData.created_at),
      updatedAt: apiData.updated_at && instanteDeLaApi(apiData.updated_at),
      playedAt: instanteSiEsValido(apiData.played_at),
      // Reabrir (web #146; API ADR-065). Las fechas se leen aquí, como
      // `playedAt`; qué vale como «puede» lo decide la entidad
      finishedAt: instanteSiEsValido(apiData.finished_at),
      reopenedAt: instanteSiEsValido(apiData.reopened_at),
      reopenUntil: instanteSiEsValido(apiData.reopen_until),
      // Hasta cuándo se ocupa o libera un hueco de la terminada (API #164)
      // Sin el campo (API de antes), undefined: la ventana cae a `reopenUntil`
      slotsClaimableUntil:
        'slots_claimable_until' in apiData
          ? instanteSiEsValido(apiData.slots_claimable_until)
          : undefined,
      canReopen: apiData.can_reopen,
      reopensLeft: apiData.reopens_left,
      canCancel: apiData.can_cancel,
    });
  }

  /**
   * Convert multiple API DTOs to domain entities
   *
   * @param {Array<Object>} apiDataArray - Array of API response data
   * @returns {Array<QuickMatch>} Array of domain entities
   */
  static toDomainMany(apiDataArray) {
    if (!Array.isArray(apiDataArray)) {
      throw new Error(
        'QuickMatchMapper.toDomainMany: apiDataArray must be an array',
      );
    }

    return apiDataArray.map((apiData) => QuickMatchMapper.toDomain(apiData));
  }
}

export default QuickMatchMapper;
