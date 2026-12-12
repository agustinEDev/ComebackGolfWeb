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
 * hasta `slotsClaimableUntil` del servidor (48 h desde que terminó, API #164),
 * que ya no es el plazo de reabrir. Null si no hay huecos: no se ofrece.
 *
 *   #   | partida                                          | ventana
 *   ----|--------------------------------------------------|---------
 *   H1  | pendiente o en juego                             | abierta
 *   H2  | terminada, antes de `slotsClaimableUntil`        | abierta
 *   H3  | terminada, en su instante                        | abierta (como el servidor)
 *   H3b | terminada, pasado                                | cerrada
 *   H4  | terminada sin plazo (null)                       | cerrada
 *   H4b | terminada con reabrir abierto y plazo pasado     | cerrada
 *   H5  | anulada, o sin partida                           | cerrada
 *   H6  | un plazo que no es una fecha                     | cerrada
 */
describe('ventanaDeLosHuecosAbierta', () => {
  it.each([['PENDING'], ['IN_PROGRESS']])('H1: %s, abierta', (status) => {
    expect(ventanaDeLosHuecosAbierta({ status }, AHORA)).toBe(true);
  });

  it.each([
    [1, true],
    [0, true],
    [-1, false],
  ])('H2-H3: slotsClaimableUntil a %i ms de ahora: %s', (ms, abierta) => {
    expect(
      ventanaDeLosHuecosAbierta(
        { status: 'COMPLETED', slotsClaimableUntil: en(ms) },
        AHORA,
      ),
    ).toBe(abierta);
  });

  it('H4: terminada sin plazo (null), cerrada aunque se pueda reabrir', () => {
    expect(
      ventanaDeLosHuecosAbierta(
        {
          status: 'COMPLETED',
          finishedAt: en(-1000),
          reopenUntil: en(1000),
          slotsClaimableUntil: null,
        },
        AHORA,
      ),
    ).toBe(false);
  });

  // Una copia guardada de antes, o una API sin el campo: sin `slotsClaimableUntil`
  // (undefined) vale el plazo de reabrir, como antes. Un null explícito, cerrado
  it.each([
    [1000, true],
    [0, true],
    [-1, false],
  ])('H7: sin el campo, reopenUntil a %i ms de ahora: %s', (ms, abierta) => {
    expect(
      ventanaDeLosHuecosAbierta(
        { status: 'COMPLETED', reopenUntil: en(ms) },
        AHORA,
      ),
    ).toBe(abierta);
  });

  it('H7b: sin ninguno de los dos, cerrada', () => {
    expect(ventanaDeLosHuecosAbierta({ status: 'COMPLETED' }, AHORA)).toBe(
      false,
    );
  });

  it('H4b: el plazo de reabrir no alarga el de los huecos', () => {
    expect(
      ventanaDeLosHuecosAbierta(
        {
          status: 'COMPLETED',
          reopenUntil: en(5 * 24 * 3600 * 1000),
          slotsClaimableUntil: en(-1),
        },
        AHORA,
      ),
    ).toBe(false);
  });

  it.each([
    [{ status: 'CANCELLED', slotsClaimableUntil: en(1000) }],
    [null],
    [undefined],
  ])('H5: %p, cerrada', (partida) => {
    expect(ventanaDeLosHuecosAbierta(partida, AHORA)).toBe(false);
  });

  it('H6: un plazo que no se lee, cerrada', () => {
    expect(
      ventanaDeLosHuecosAbierta(
        { status: 'COMPLETED', slotsClaimableUntil: 'mañana' },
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
