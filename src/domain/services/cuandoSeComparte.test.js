import { describe, it, expect } from 'vitest';
import {
  sePuedeCompartirElPartido,
  sePuedeCompartirLaGeneralDeLaRyder,
  sePuedeCompartirLaGeneral,
  sePuedeCompartirLaRapida,
  sePuedenCompartirLasEstadisticas,
  tieneHoyosAnotados,
  tarjetasDelPartido,
  tieneHoyosValidados,
} from './cuandoSeComparte';

/**
 * Cuándo se ofrece «Compartir» (ADR-069, casos F): lo que la API no rechazaría.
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
    [{ status: 'IN_PROGRESS', standing: '2UP' }, true],
    // En juego pero sin un hoyo decidido: la API no tiene resultado que enseñar
    [{ status: 'IN_PROGRESS', standing: null }, false],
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

  const hoyos = (pid, desde, hasta) =>
    Array.from({ length: hasta - desde + 1 }, (_, i) => ({
      holeNumber: desde + i,
      participantId: pid,
    }));
  const participantes = [
    { participantId: 'p1', team: null },
    { participantId: 'p2', team: null },
  ];
  const rapida = (extra = {}) => ({
    isCompleted: true,
    matchFormat: null,
    standing: null,
    participants: participantes,
    holeScores: hoyos('p1', 1, 9),
    ...extra,
  });
  const decidido = { status: '3&2', isDecided: true, holesRemaining: 2 };
  const sinDecidir = { status: '1UP', isDecided: false, holesRemaining: 0 };
  it.each([
    ['terminada, alguien con nueve hoyos', rapida(), true],
    ['sin terminar', rapida({ isCompleted: false }), false],
    ['nadie con nueve hoyos', rapida({ holeScores: hoyos('p1', 1, 8) }), false],
    [
      'nueve filas pero ocho hoyos distintos (uno repetido)',
      rapida({ holeScores: [...hoyos('p1', 1, 8), ...hoyos('p1', 8, 8)] }),
      false,
    ],
    [
      'nueve hoyos repartidos entre dos',
      rapida({ holeScores: [...hoyos('p1', 1, 5), ...hoyos('p2', 6, 9)] }),
      false,
    ],
    [
      'match play decidido antes del 18',
      rapida({
        matchFormat: 'SINGLES',
        standing: decidido,
        holeScores: [...hoyos('p1', 1, 16), ...hoyos('p2', 1, 16)],
      }),
      true,
    ],
    [
      'match play decidido antes, aunque los bandos no tengan los mismos hoyos',
      rapida({
        matchFormat: 'SINGLES',
        standing: decidido,
        holeScores: [...hoyos('p1', 1, 16), ...hoyos('p2', 1, 15)],
      }),
      true,
    ],
    [
      'match play con los mismos nueve hoyos',
      rapida({
        matchFormat: 'SINGLES',
        standing: sinDecidir,
        holeScores: [...hoyos('p1', 1, 9), ...hoyos('p2', 1, 9)],
      }),
      true,
    ],
    [
      'match play con hoyos distintos (la regla de Actividad: sin terminar)',
      rapida({
        matchFormat: 'SINGLES',
        standing: sinDecidir,
        holeScores: [...hoyos('p1', 1, 10), ...hoyos('p2', 1, 9)],
      }),
      false,
    ],
    [
      'match play con menos de nueve hoyos',
      rapida({
        matchFormat: 'SINGLES',
        standing: sinDecidir,
        holeScores: [...hoyos('p1', 1, 8), ...hoyos('p2', 1, 8)],
      }),
      false,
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
    [[{ status: 'IN_PROGRESS', standing: '1UP' }], true],
    [[{ status: 'COMPLETED', result: { winner: 'A' } }], true],
    [
      [{ status: 'IN_PROGRESS', standing: null }, { status: 'SCHEDULED' }],
      false,
    ],
    [[], false],
  ])('la general de una Ryder con %o: %s', (partidos, sale) => {
    expect(sePuedeCompartirLaGeneralDeLaRyder(partidos)).toBe(sale);
  });

  it.each([
    [{ roundsPlayed: 3 }, true],
    [{ roundsPlayed: 0 }, false],
    [null, false],
  ])('las estadísticas %o: %s', (estadisticas, sale) => {
    expect(sePuedenCompartirLasEstadisticas(estadisticas)).toBe(sale);
  });
});

describe('tarjetasDelPartido (las que se comparten de un partido de la Ryder)', () => {
  const jugadores = [
    { userId: 'a', userName: 'Ana', team: 'A' },
    { userId: 'l', userName: 'Luis', team: 'A' },
    { userId: 'e', userName: 'Eva', team: 'B' },
    { userId: 'p', userName: 'Pau', team: 'B' },
  ];
  const golpes = [
    {
      holeNumber: 1,
      playerScores: [
        { userId: 'l', validationStatus: 'match' },
        { userId: 'e', validationStatus: 'pending' },
        { userId: 'a', validationStatus: 'match' },
      ],
    },
  ];

  it('una por jugador con hoyos validados', () => {
    expect(tarjetasDelPartido(jugadores, golpes, 'FOURBALL')).toEqual([
      { id: 'a', nombre: 'Ana' },
      { id: 'l', nombre: 'Luis' },
    ]);
  });

  it('en foursomes, una por pareja (la bola es de las dos)', () => {
    expect(tarjetasDelPartido(jugadores, golpes, 'FOURSOMES')).toEqual([
      { id: 'a', nombre: 'Ana / Luis' },
    ]);
  });

  it('sin jugadores, ninguna', () => {
    expect(tarjetasDelPartido(undefined, golpes, 'SINGLES')).toEqual([]);
  });
});
