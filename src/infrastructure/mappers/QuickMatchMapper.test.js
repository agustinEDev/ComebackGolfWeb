import { describe, it, expect } from 'vitest';
import QuickMatchMapper from './QuickMatchMapper';
import QuickMatch from '../../domain/entities/QuickMatch';

const baseApiData = () => ({
  id: 'qm-1',
  creator_id: 'user-1',
  golf_course_id: 'course-1',
  match_format: 'SINGLES',
  status: 'PENDING',
  participants: [
    {
      participant_id: 'p-1',
      user_id: 'user-1',
      name: 'Creator',
      handicap: 10,
      team: null,
      is_guest: false,
    },
  ],
  scorer_ids: ['p-1'],
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
});

describe('QuickMatchMapper', () => {
  describe('toDomain', () => {
    it('reads the guest first and last name apart; null for a registered player (FE #1021)', () => {
      const quickMatch = QuickMatchMapper.toDomain({
        ...baseApiData(),
        participants: [
          ...baseApiData().participants,
          {
            participant_id: 'p-2',
            user_id: null,
            name: 'María José de la Fuente',
            first_name: 'María José',
            last_name: 'de la Fuente',
            is_guest: true,
          },
        ],
      });
      expect(
        quickMatch.participants.map((p) => [p.firstName, p.lastName]),
      ).toEqual([
        [null, null],
        ['María José', 'de la Fuente'],
      ]);
    });

    it('reads a created_at with no timezone as UTC (FE #710)', () => {
      const quickMatch = QuickMatchMapper.toDomain({
        ...baseApiData(),
        created_at: '2026-09-23T23:55:00',
        updated_at: '2026-09-23T23:56:00.5',
      });
      expect(quickMatch.createdAt.toISOString()).toBe(
        '2026-09-23T23:55:00.000Z',
      );
      expect(quickMatch.updatedAt.toISOString()).toBe(
        '2026-09-23T23:56:00.500Z',
      );
    });

    it('should convert a base API response to a QuickMatch entity', () => {
      const quickMatch = QuickMatchMapper.toDomain(baseApiData());
      expect(quickMatch).toBeInstanceOf(QuickMatch);
      expect(quickMatch.participants[0]).toEqual({
        participantId: 'p-1',
        userId: 'user-1',
        name: 'Creator',
        firstName: null,
        lastName: null,
        handicap: 10,
        team: null,
        isGuest: false,
        color: null,
        teeGender: null,
        reservedForLink: false,
        claimed: false,
        slotName: null,
        slotId: null,
        // Sin el campo (una API anterior): null, no false
        released: null,
        teamPending: false,
        joinedViaLink: false,
      });
    });

    // Los huecos del enlace de WhatsApp (ADR-066): el reservado sin ocupar,
    // el que alguien ocupó (con el nombre del hueco) y quien entró sin equipo
    it('lleva lo de los huecos reservados y el equipo pendiente', () => {
      const quickMatch = QuickMatchMapper.toDomain({
        ...baseApiData(),
        participants: [
          {
            participant_id: 'p-2',
            name: 'Juan',
            first_name: 'Juan',
            is_guest: true,
            reserved_for_link: true,
            released: true,
          },
          {
            participant_id: 'p-3',
            user_id: 'user-3',
            name: 'Juan Pérez',
            claimed: true,
            slot_name: 'Juan P.',
            slot_id: 'sitio-3',
            released: false,
          },
          {
            participant_id: 'p-4',
            user_id: 'user-4',
            name: 'Eva',
            team_pending: true,
            joined_via_link: true,
          },
        ],
      });
      expect(
        quickMatch.participants.map((p) => [
          p.reservedForLink,
          p.claimed,
          p.slotName,
          p.slotId,
          p.released,
          p.teamPending,
          p.joinedViaLink,
        ]),
      ).toEqual([
        // Liberado: alguien lo ocupó y volvió a quedar libre (solo el creador)
        [true, false, null, null, true, false, false],
        // El id de su sitio (solo para el creador), no el de su cuenta
        [false, true, 'Juan P.', 'sitio-3', false, false, false],
        // Sin el campo: null
        [false, false, null, null, null, true, true],
      ]);
    });

    it('should convert detail-only fields (hole_scores, standing, scoring_assignments)', () => {
      const apiData = {
        ...baseApiData(),
        hole_scores: [
          {
            hole_number: 1,
            participant_id: 'p-1',
            score: 4,
            recorded_by_participant_id: 'p-1',
          },
        ],
        standing: {
          status: 'AS',
          leading_team: null,
          holes_played: 1,
          holes_remaining: 17,
          is_decided: false,
        },
        scoring_assignments: [
          {
            scorer_participant_id: 'p-1',
            scorer_name: 'Creator',
            covered_participant_ids: ['p-2'],
          },
        ],
      };

      const quickMatch = QuickMatchMapper.toDomain(apiData);
      expect(quickMatch.holeScores).toEqual([
        {
          holeNumber: 1,
          participantId: 'p-1',
          score: 4,
          recordedByParticipantId: 'p-1',
        },
      ]);
      expect(quickMatch.standing).toEqual({
        status: 'AS',
        leadingTeam: null,
        holesPlayed: 1,
        holesRemaining: 17,
        isDecided: false,
      });
      expect(quickMatch.scoringAssignments).toEqual([
        {
          scorerParticipantId: 'p-1',
          scorerName: 'Creator',
          coveredParticipantIds: ['p-2'],
        },
      ]);
    });

    it('should default name to null when absent', () => {
      const quickMatch = QuickMatchMapper.toDomain(baseApiData());
      expect(quickMatch.name).toBeNull();
    });

    it('should carry over the name when present', () => {
      const quickMatch = QuickMatchMapper.toDomain({
        ...baseApiData(),
        name: 'Viernes con Rafa',
      });
      expect(quickMatch.name).toBe('Viernes con Rafa');
    });

    it('should map participant color/tee_gender and allowance fields', () => {
      const apiData = {
        ...baseApiData(),
        allowance_percentage: 90,
        effective_allowance: 90,
        participants: [
          {
            participant_id: 'p-1',
            user_id: 'user-1',
            name: 'Creator',
            handicap: 10,
            team: null,
            is_guest: false,
            // La API manda `tee_color`. Este test usaba `color`, un campo que
            // no existe en la respuesta, así que daba por bueno un mapeo roto
            tee_color: 'YELLOW',
            tee_gender: 'MALE',
          },
        ],
      };

      const quickMatch = QuickMatchMapper.toDomain(apiData);
      expect(quickMatch.participants[0].color).toBe('YELLOW');
      expect(quickMatch.participants[0].teeGender).toBe('MALE');
      expect(quickMatch.allowancePercentage).toBe(90);
      expect(quickMatch.effectiveAllowance).toBe(90);
    });

    it('should default effectiveAllowance to 100 when absent', () => {
      const quickMatch = QuickMatchMapper.toDomain(baseApiData());
      expect(quickMatch.allowancePercentage).toBeNull();
      expect(quickMatch.effectiveAllowance).toBe(100);
    });

    it('should map a free-play response with null match_format and a scoring_format', () => {
      const apiData = {
        ...baseApiData(),
        match_format: null,
        scoring_format: 'MEDAL',
      };
      const quickMatch = QuickMatchMapper.toDomain(apiData);
      expect(quickMatch.matchFormat).toBeNull();
      expect(quickMatch.scoringFormat).toBe('MEDAL');
    });

    it('should throw when required fields are missing', () => {
      expect(() => QuickMatchMapper.toDomain(null)).toThrow(
        'apiData is required',
      );
      expect(() => QuickMatchMapper.toDomain({ id: 'qm-1' })).toThrow(
        'Missing required fields',
      );
    });
  });

  describe('toDomainMany', () => {
    it('should convert an array of API responses', () => {
      const result = QuickMatchMapper.toDomainMany([
        baseApiData(),
        baseApiData(),
      ]);
      expect(result).toHaveLength(2);
      expect(result[0]).toBeInstanceOf(QuickMatch);
    });

    it('should throw if given a non-array', () => {
      expect(() => QuickMatchMapper.toDomainMany({})).toThrow(
        'must be an array',
      );
    });
  });
});

describe('QuickMatchMapper - reparto de golpes del backend', () => {
  const base = {
    id: 'qm-1',
    creator_id: 'u-1',
    golf_course_id: 'gc-1',
    match_format: 'SINGLES',
    status: 'IN_PROGRESS',
    participants: [],
  };

  it('normaliza a número las claves de hoyo, que en JSON llegan como texto', () => {
    const result = QuickMatchMapper.toDomain({
      ...base,
      participant_strokes: [
        {
          participant_id: 'p-1',
          playing_handicap: 27,
          strokes_by_hole: { 2: 1, 11: 1 },
        },
      ],
    });

    const [strokes] = result.participantStrokes;
    expect(strokes.participantId).toBe('p-1');
    expect(strokes.playingHandicap).toBe(27);
    expect(strokes.strokesByHole).toEqual({ 2: 1, 11: 1 });
    // La clave tiene que ser indexable por holeNumber numérico
    expect(strokes.strokesByHole[2]).toBe(1);
  });

  it('conserva los golpes cedidos de un hándicap plus', () => {
    const result = QuickMatchMapper.toDomain({
      ...base,
      participant_strokes: [
        {
          participant_id: 'p-1',
          playing_handicap: -2,
          strokes_by_hole: { 17: -1, 18: -1 },
        },
      ],
    });

    expect(result.participantStrokes[0].strokesByHole).toEqual({
      17: -1,
      18: -1,
    });
  });

  it('deja la lista vacía cuando la respuesta no trae reparto', () => {
    expect(QuickMatchMapper.toDomain(base).participantStrokes).toEqual([]);
  });

  it('usa HANDICAP como modo de juego por defecto', () => {
    expect(QuickMatchMapper.toDomain(base).playMode).toBe('HANDICAP');
    expect(
      QuickMatchMapper.toDomain({ ...base, play_mode: 'SCRATCH' }).playMode,
    ).toBe('SCRATCH');
  });
});

// H5 (25 oct 2026): la fecha que se enseña es la de juego, no la de creación
describe('QuickMatchMapper · played_at', () => {
  it('H5: played_at llega como playedAt, un instante en UTC', () => {
    const qm = QuickMatchMapper.toDomain({
      ...baseApiData(),
      played_at: '2026-10-21T22:30:00Z',
    });
    expect(qm.playedAt.toISOString()).toBe('2026-10-21T22:30:00.000Z');
  });

  it('H5: sin played_at (backend viejo), nulo', () => {
    expect(QuickMatchMapper.toDomain(baseApiData()).playedAt).toBeNull();
  });
});
