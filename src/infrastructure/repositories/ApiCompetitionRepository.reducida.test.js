import { describe, it, expect, vi, beforeEach } from 'vitest';
import ApiCompetitionRepository from './ApiCompetitionRepository';
import * as apiModule from '../http/api';

vi.mock('../http/api', async () => ({
  segmento: (await vi.importActual('../http/rutaDeLaApi')).segmento,
  default: vi.fn(),
}));

/**
 * La tarjeta reducida del listado (API, 12 dic 2026): un privado en el que solo
 * se tiene una solicitud llega con `limited: true` y lo justo. No pasa por el
 * mapper de la competición (no se inventan país, equipos ni plazas).
 *
 *   #   | caso                                         | qué sale
 *   ----|----------------------------------------------|-------------------------------
 *   R1  | «Mis competiciones» con una reducida         | `{reducida}` con lo suyo, sin
 *       |                                              | entidad; la entera, como siempre
 *   R2  | el resumen público (`findPublic`)            | las reducidas no salen
 */
const REDUCIDA = {
  limited: true,
  id: '550e8400-e29b-41d4-a716-446655440002',
  name: 'Copa Privada',
  organizer_name: 'Olga',
  start_date: '2026-12-20',
  end_date: '2026-12-21',
  tournament_type: 'STABLEFORD',
  status: 'ACTIVE',
  visibility: 'PRIVATE',
  user_enrollment_status: 'REQUESTED',
  my_enrollment_id: 'e-1',
};
const ENTERA = {
  limited: false,
  id: '550e8400-e29b-41d4-a716-446655440001',
  name: 'Abierto',
  status: 'ACTIVE',
  creator_id: '550e8400-e29b-41d4-a716-446655440009',
  start_date: '2026-12-20',
  end_date: '2026-12-21',
  max_players: 24,
  visibility: 'PUBLIC',
  handicap_settings: { type: 'PERCENTAGE', percentage: 95 },
  team_assignment: 'MANUAL',
  team_1_name: 'A',
  team_2_name: 'B',
  countries: [],
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
};

describe('ApiCompetitionRepository · tarjeta reducida', () => {
  beforeEach(() => vi.clearAllMocks());

  it('R1: «Mis competiciones» devuelve la reducida aparte, sin entidad', async () => {
    apiModule.default.mockResolvedValue([REDUCIDA, ENTERA]);
    const [reducida, entera] =
      await new ApiCompetitionRepository().findByCreator('u-1');
    // En camelCase, tal cual: su forma la da el assembler (toLimitedDTO)
    expect(reducida).toEqual({
      reducida: {
        limited: true,
        id: '550e8400-e29b-41d4-a716-446655440002',
        name: 'Copa Privada',
        organizerName: 'Olga',
        startDate: '2026-12-20',
        endDate: '2026-12-21',
        tournamentType: 'STABLEFORD',
        status: 'ACTIVE',
        visibility: 'PRIVATE',
        userEnrollmentStatus: 'REQUESTED',
        myEnrollmentId: 'e-1',
      },
    });
    expect(entera.entity.id.toString()).toBe(
      '550e8400-e29b-41d4-a716-446655440001',
    );
  });

  it('R2: el listado público no las trae', async () => {
    apiModule.default.mockResolvedValue([REDUCIDA, ENTERA]);
    const lista = await new ApiCompetitionRepository().findPublic({});
    expect(lista).toHaveLength(1);
    expect(lista[0].entity.id.toString()).toBe(
      '550e8400-e29b-41d4-a716-446655440001',
    );
  });
});
