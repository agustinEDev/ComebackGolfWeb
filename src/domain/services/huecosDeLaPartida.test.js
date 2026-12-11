import { describe, it, expect } from 'vitest';
import {
  VENTANA_DE_LOS_HUECOS_MS,
  cabeAlguienMas,
  huecosLibres,
  huecosOcupados,
  sinEquipo,
  ventanaDeLosHuecosAbierta,
} from './huecosDeLaPartida';

const AHORA = new Date('2026-12-11T12:00:00Z');
const hace = (ms) => new Date(AHORA.getTime() - ms).toISOString();

/**
 * Los huecos reservados de una partida rápida (ADR-066): cuáles quedan libres,
 * cuáles ocupó alguien y hasta cuándo se pueden ocupar o liberar.
 *
 *   #   | partida                                  | ventana
 *   ----|------------------------------------------|---------
 *   H1  | pendiente o en juego                     | abierta
 *   H2  | terminada hace menos de 7 días           | abierta
 *   H3  | terminada hace 7 días justos             | abierta (como el servidor)
 *   H3b | terminada hace más de 7 días             | cerrada
 *   H4  | terminada sin `finishedAt` (antigua)     | cerrada
 *   H5  | anulada, o sin partida                   | cerrada
 *   H6  | `finishedAt` que no es una fecha         | cerrada
 */
describe('ventanaDeLosHuecosAbierta', () => {
  it.each([['PENDING'], ['IN_PROGRESS']])('H1: %s, abierta', (status) => {
    expect(ventanaDeLosHuecosAbierta({ status }, AHORA)).toBe(true);
  });

  it('H2: terminada hace menos de 7 días, abierta', () => {
    expect(
      ventanaDeLosHuecosAbierta(
        { status: 'COMPLETED', finishedAt: hace(VENTANA_DE_LOS_HUECOS_MS - 1) },
        AHORA,
      ),
    ).toBe(true);
  });

  it.each([
    [0, true],
    [1, false],
  ])('H3: terminada hace 7 días + %i ms: %s', (extra, abierta) => {
    expect(
      ventanaDeLosHuecosAbierta(
        {
          status: 'COMPLETED',
          finishedAt: hace(VENTANA_DE_LOS_HUECOS_MS + extra),
        },
        AHORA,
      ),
    ).toBe(abierta);
  });

  it('H4: terminada sin fecha de fin, cerrada', () => {
    expect(ventanaDeLosHuecosAbierta({ status: 'COMPLETED' }, AHORA)).toBe(
      false,
    );
  });

  it.each([[{ status: 'CANCELLED' }], [null], [undefined]])(
    'H5: %p, cerrada',
    (partida) => {
      expect(ventanaDeLosHuecosAbierta(partida, AHORA)).toBe(false);
    },
  );

  it('H6: una fecha de fin que no se lee, cerrada', () => {
    expect(
      ventanaDeLosHuecosAbierta(
        { status: 'COMPLETED', finishedAt: 'ayer' },
        AHORA,
      ),
    ).toBe(false);
  });

  it('7 días son 7 × 24 h', () => {
    expect(VENTANA_DE_LOS_HUECOS_MS).toBe(7 * 24 * 60 * 60 * 1000);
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
