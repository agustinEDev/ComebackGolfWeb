import { describe, it, expect } from 'vitest';
import {
  sePuedeCompartirElPartido,
  sePuedeCompartirLaGeneral,
  sePuedeCompartirLaRapida,
  sePuedenCompartirLasEstadisticas,
  tieneHoyosAnotados,
  tieneHoyosValidados,
} from './cuandoSeComparte';

/**
 * Cuándo se ofrece «Compartir» (ADR-068, casos F): lo que la API no rechazaría.
 * Sin empezar, sin terminar (la rápida) o sin hoyos, no.
 */
describe('cuandoSeComparte', () => {
  it.each([
    ['IN_PROGRESS', true],
    ['COMPLETED', true],
    ['CLOSED', false],
    ['ACTIVE', false],
    ['DRAFT', false],
    [undefined, false],
  ])('la general de un torneo %s: %s', (status, sale) => {
    expect(sePuedeCompartirLaGeneral(status)).toBe(sale);
  });

  it.each([
    [{ status: 'IN_PROGRESS' }, true],
    [{ status: 'COMPLETED', result: { winner: 'A', score: '2&1' } }, true],
    [{ status: 'COMPLETED', result: null }, false],
    [{ status: 'WALKOVER', result: { winner: 'A' } }, false],
    [{ status: 'CONCEDED', result: { winner: 'A' } }, false],
    [{ status: 'SCHEDULED' }, false],
    [null, false],
  ])('un partido %o: %s', (partido, sale) => {
    expect(sePuedeCompartirElPartido(partido)).toBe(sale);
  });

  const scores = [
    {
      holeNumber: 1,
      playerScores: [
        { userId: 'ana', validationStatus: 'match' },
        { userId: 'luis', validationStatus: 'pending' },
        { userId: 'eva', validationStatus: 'mismatch' },
      ],
    },
  ];
  it.each([
    ['ana', true],
    ['luis', false],
    ['eva', false],
    ['nadie', false],
  ])('la tarjeta de torneo de %s: %s', (userId, sale) => {
    expect(tieneHoyosValidados(scores, userId)).toBe(sale);
  });

  it('sin golpes, ninguna tarjeta de torneo', () => {
    expect(tieneHoyosValidados(undefined, 'ana')).toBe(false);
  });

  it.each([
    ['p1', true],
    ['p2', false],
  ])('la tarjeta de la rápida de %s: %s', (pid, sale) => {
    const hoyos = [{ holeNumber: 1, participantId: 'p1', strokes: 4 }];
    expect(tieneHoyosAnotados(hoyos, pid)).toBe(sale);
    expect(tieneHoyosAnotados(undefined, pid)).toBe(false);
  });

  const nueve = (pid, n = 9) =>
    Array.from({ length: n }, (_, i) => ({
      holeNumber: i + 1,
      participantId: pid,
    }));
  const rapida = (extra = {}) => ({
    isCompleted: true,
    matchFormat: null,
    standing: null,
    holeScores: nueve('p1'),
    ...extra,
  });
  it.each([
    ['terminada, alguien con nueve hoyos', rapida(), true],
    ['sin terminar', rapida({ isCompleted: false }), false],
    ['nadie con nueve hoyos', rapida({ holeScores: nueve('p1', 8) }), false],
    [
      'nueve hoyos repartidos entre dos',
      rapida({ holeScores: [...nueve('p1', 5), ...nueve('p2', 4)] }),
      false,
    ],
    [
      'match play con resultado',
      rapida({
        matchFormat: 'SINGLES',
        standing: { status: '3&2' },
        holeScores: [],
      }),
      true,
    ],
    [
      'match play sin resultado',
      rapida({ matchFormat: 'SINGLES', standing: null }),
      false,
    ],
    ['sin partida', null, false],
  ])('la clasificación de la rápida: %s', (_, partida, sale) => {
    expect(sePuedeCompartirLaRapida(partida)).toBe(sale);
  });

  it.each([
    [{ roundsPlayed: 3 }, true],
    [{ roundsPlayed: 0 }, false],
    [null, false],
  ])('las estadísticas %o: %s', (estadisticas, sale) => {
    expect(sePuedenCompartirLasEstadisticas(estadisticas)).toBe(sale);
  });
});
