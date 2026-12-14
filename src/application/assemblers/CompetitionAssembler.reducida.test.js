import { describe, it, expect } from 'vitest';
import CompetitionAssembler from './CompetitionAssembler';

/**
 * La tarjeta reducida (API, 12 dic 2026), con su forma en un solo sitio: solo
 * los campos documentados, en camelCase; nada más de lo que traiga.
 */
describe('CompetitionAssembler.toLimitedDTO', () => {
  it('solo lo documentado, y su estado como enrollmentStatus', () => {
    expect(
      CompetitionAssembler.toLimitedDTO({
        limited: true,
        id: 'c-1',
        name: 'Copa',
        organizerName: 'Olga',
        startDate: '2026-12-20',
        endDate: '2026-12-21',
        tournamentType: 'STABLEFORD',
        status: 'ACTIVE',
        visibility: 'PRIVATE',
        userEnrollmentStatus: 'REQUESTED',
        myEnrollmentId: 'e-1',
        otraCosa: 'no',
      }),
    ).toEqual({
      limited: true,
      id: 'c-1',
      name: 'Copa',
      organizerName: 'Olga',
      startDate: '2026-12-20',
      endDate: '2026-12-21',
      tournamentType: 'STABLEFORD',
      status: 'ACTIVE',
      visibility: 'PRIVATE',
      enrollmentStatus: 'REQUESTED',
      myEnrollmentId: 'e-1',
    });
  });

  it('lo que falta, a null', () => {
    expect(CompetitionAssembler.toLimitedDTO({ id: 'c-1' })).toEqual({
      limited: true,
      id: 'c-1',
      name: null,
      organizerName: null,
      startDate: null,
      endDate: null,
      tournamentType: null,
      status: null,
      visibility: null,
      enrollmentStatus: null,
      myEnrollmentId: null,
    });
  });
});
