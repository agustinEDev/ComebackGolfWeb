import { describe, it, expect } from 'vitest';
import {
  cabeAlguienMas,
  huecosLibres,
  huecosOcupados,
  sinEquipo,
  ventanaDeLosHuecosAbierta,
} from './huecosDeLaPartida';

const AHORA = new Date('2026-12-11T12:00:00Z');
const en = (ms) => new Date(AHORA.getTime() + ms).toISOString();

/**
 * Los huecos reservados de una partida rápida (ADR-066): cuáles quedan libres,
 * cuáles ocupó alguien y hasta cuándo se pueden ocupar o liberar. Terminada,
 * hasta `reopenUntil` del servidor: es `finished_at + REOPEN_WINDOW`, el mismo
 * plazo con el que la API deja ocupar y liberar (`slots_claimable_at`, `<=`).
 *
 *   #   | partida                                  | ventana
 *   ----|------------------------------------------|---------
 *   H1  | pendiente o en juego                     | abierta
 *   H2  | terminada, antes de `reopenUntil`        | abierta
 *   H3  | terminada, en el instante de `reopenUntil` | abierta (como el servidor)
 *   H3b | terminada, pasado `reopenUntil`          | cerrada
 *   H4  | terminada sin `reopenUntil`              | cerrada
 *   H5  | anulada, o sin partida                   | cerrada
 *   H6  | `reopenUntil` que no es una fecha        | cerrada
 */
describe('ventanaDeLosHuecosAbierta', () => {
  it.each([['PENDING'], ['IN_PROGRESS']])('H1: %s, abierta', (status) => {
    expect(ventanaDeLosHuecosAbierta({ status }, AHORA)).toBe(true);
  });

  it.each([
    [1, true],
    [0, true],
    [-1, false],
  ])('H2-H3: reopenUntil a %i ms de ahora: %s', (ms, abierta) => {
    expect(
      ventanaDeLosHuecosAbierta(
        { status: 'COMPLETED', reopenUntil: en(ms) },
        AHORA,
      ),
    ).toBe(abierta);
  });

  it('H4: terminada sin plazo, cerrada', () => {
    expect(
      ventanaDeLosHuecosAbierta(
        { status: 'COMPLETED', finishedAt: en(-1000) },
        AHORA,
      ),
    ).toBe(false);
  });

  it.each([
    [{ status: 'CANCELLED', reopenUntil: en(1000) }],
    [null],
    [undefined],
  ])('H5: %p, cerrada', (partida) => {
    expect(ventanaDeLosHuecosAbierta(partida, AHORA)).toBe(false);
  });

  it('H6: un plazo que no se lee, cerrada', () => {
    expect(
      ventanaDeLosHuecosAbierta(
        { status: 'COMPLETED', reopenUntil: 'mañana' },
        AHORA,
      ),
    ).toBe(false);
  });
});

describe('los jugadores de los huecos', () => {
  const jugadores = [
    { participantId: 'a' },
    { participantId: 'b', reservedForLink: true },
    { participantId: 'c', claimed: true, slotName: 'Juan' },
    { participantId: 'd', teamPending: true },
  ];

  it('libres: los reservados sin ocupar', () => {
    expect(huecosLibres(jugadores).map((p) => p.participantId)).toEqual(['b']);
  });

  it('ocupados: los que entraron por su hueco', () => {
    expect(huecosOcupados(jugadores).map((p) => p.participantId)).toEqual([
      'c',
    ]);
  });

  it('sin equipo: los que entraron por el enlace en una por parejas', () => {
    expect(sinEquipo(jugadores).map((p) => p.participantId)).toEqual(['d']);
  });

  it.each([[null], [undefined]])('sin lista, nada (%p)', (lista) => {
    expect(huecosLibres(lista)).toEqual([]);
    expect(huecosOcupados(lista)).toEqual([]);
    expect(sinEquipo(lista)).toEqual([]);
  });
});

describe('cabeAlguienMas', () => {
  const con = (n) =>
    Array.from({ length: n }, (_, i) => ({ participantId: `p${i}` }));
  it.each([
    ['SINGLES', 1, true],
    ['SINGLES', 2, false],
    ['FOURBALL', 3, true],
    ['FOURBALL', 4, false],
    ['FOURSOMES', 4, false],
    [null, 3, true],
    [null, 4, false],
  ])('%s con %i: %s', (matchFormat, n, cabe) => {
    expect(cabeAlguienMas({ matchFormat, participants: con(n) })).toBe(cabe);
  });

  it('sin jugadores, cabe', () => {
    expect(cabeAlguienMas({ matchFormat: 'SINGLES' })).toBe(true);
  });
});
