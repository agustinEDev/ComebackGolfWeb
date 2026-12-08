import { describe, it, expect } from 'vitest';
import PersonalRoundCalculator from './PersonalRoundCalculator';
import StablefordCalculator from './StablefordCalculator';

/**
 * «Tu vuelta» con un número ESCRITO por encima de la raya (Agustín, 8 dic
 * 2026). En Stableford y en match play cada hoyo cuenta como mucho doble bogey
 * NETO (+2), igual que la raya; en Medal cuenta cada golpe. El bruto no
 * cambia: un 11 escrito son 11 golpes. Como `cap_at_net_double_bogey` en la
 * API (`stroke_play_scoring.py`).
 *
 * Tabla (D1-D9) en el informe de la rama.
 */

// 18 hoyos: el 1 es par 4 e índice 1, el 2 par 3 e índice 2, el 18 par 4 e
// índice 18. Con hándicap de juego 1 recibe en el 1; con -1 cede en el 18
const card = Array.from({ length: 18 }, (_, i) => ({
  holeNumber: i + 1,
  par: i === 1 ? 3 : 4,
  strokeIndex: i + 1,
}));
const me = { participantId: 'p-1', name: 'Alice', handicap: 1 };
const rival = { participantId: 'p-2', name: 'Bob', handicap: 20 };

const conHandicapDeJuego = (playingHandicap) => [
  { participantId: 'p-1', playingHandicap, strokesByHole: {} },
  { participantId: 'p-2', playingHandicap: 20, strokesByHole: {} },
];

const golpe = (holeNumber, score) => ({
  holeNumber,
  participantId: 'p-1',
  score,
});

const base = {
  me,
  participants: [me, rival],
  holes: card,
  tees: [],
  allowancePercentage: 100,
  playMode: 'HANDICAP',
};

// Las tres lecturas que pintan «Tu vuelta»: al anotar, en el historial y en
// la clasificación (la personal)
const lecturas = (params) => ({
  anotar: PersonalRoundCalculator.runningResult(params)?.toParLabel,
  historial: PersonalRoundCalculator.vueltaDelHistorial(params)?.personalToPar,
  clasificacion: PersonalRoundCalculator.compute(params)?.personalToPar,
});
const todas = (valor) => ({
  anotar: valor,
  historial: valor,
  clasificacion: valor,
});

describe('«Tu vuelta» con tope de doble bogey neto (8 dic 2026)', () => {
  it.each([
    [
      'D1 Stableford, par 4, recibe 1, escribe 7',
      'STABLEFORD',
      null,
      1,
      1,
      7,
      '+2',
    ],
    [
      'D2 Stableford, par 4, recibe 1, escribe 9',
      'STABLEFORD',
      null,
      1,
      1,
      9,
      '+2',
    ],
    [
      'D3 Stableford, par 3, recibe 0, escribe 8',
      'STABLEFORD',
      null,
      0,
      2,
      8,
      '+2',
    ],
    [
      'D4 Stableford, plus que cede 1, par 4, escribe 7',
      'STABLEFORD',
      null,
      -1,
      18,
      7,
      '+2',
    ],
    [
      'D5 match play, par 4, recibe 1, escribe 9',
      null,
      'SINGLES',
      1,
      1,
      9,
      '+2',
    ],
    [
      'D6 Medal, par 4, recibe 1, escribe 9: sin tope',
      'MEDAL',
      null,
      1,
      1,
      9,
      '+4',
    ],
    ['D7 Stableford, raya (recibe 1)', 'STABLEFORD', null, 1, 1, null, '+2'],
    [
      'D8 Stableford, por debajo del tope (escribe 6, recibe 1)',
      'STABLEFORD',
      null,
      1,
      1,
      6,
      '+1',
    ],
    [
      'D9 sin formato conocido: sin tope, como Medal',
      null,
      null,
      1,
      1,
      9,
      '+4',
    ],
  ])('%s', (_caso, scoringFormat, matchFormat, ph, hoyo, score, esperado) => {
    const params = {
      ...base,
      scoringFormat,
      matchFormat,
      participantStrokes: conHandicapDeJuego(ph),
      holeScores: [golpe(hoyo, score)],
    };
    expect(lecturas(params)).toEqual(todas(esperado));
  });

  it('D10: el bruto no cambia (un 9 escrito son 9 golpes; la raya, par + recibidos + 2)', () => {
    const params = {
      ...base,
      scoringFormat: 'STABLEFORD',
      matchFormat: null,
      participantStrokes: conHandicapDeJuego(1),
      holeScores: [golpe(1, 9), golpe(2, null)],
    };
    // 9 escritos + raya del par 3 sin golpes recibidos (3 + 0 + 2)
    expect(PersonalRoundCalculator.compute(params).totalStrokes).toBe(14);
    expect(
      PersonalRoundCalculator.vueltaDelHistorial(params).totalStrokes,
    ).toBe(14);
  });

  it('D11: el tope es por hoyo: un hoyo malo no se come lo bueno de otro', () => {
    const params = {
      ...base,
      scoringFormat: 'STABLEFORD',
      matchFormat: null,
      participantStrokes: conHandicapDeJuego(1),
      // Hoyo 1: 10 escritos, +2 con tope. Hoyo 2: birdie, -1
      holeScores: [golpe(1, 10), golpe(2, 2)],
    };
    expect(lecturas(params)).toEqual(todas('+1'));
  });

  it('D12: en la clasificación, la lectura del partido también lleva el tope', () => {
    const params = {
      ...base,
      scoringFormat: null,
      matchFormat: 'SINGLES',
      // Reparto del partido: por diferencia, a ella no le toca ninguno
      participantStrokes: [
        { participantId: 'p-1', playingHandicap: 1, strokesByHole: {} },
        {
          participantId: 'p-2',
          playingHandicap: 20,
          strokesByHole: { 1: 1 },
        },
      ],
      holeScores: [golpe(1, 9)],
    };
    const r = PersonalRoundCalculator.compute(params);
    // Con su hándicap entero (1 golpe en el 1): +2 con tope. En el partido
    // (0 golpes): también +2 con tope, y no +5
    expect(r.personalToPar).toBe('+2');
    expect(r.matchToPar).toBeNull();
  });
});

describe('StablefordCalculator.computeParticipantTotals · capAtNetDoubleBogey', () => {
  const allocation = { 'p-1': { strokesByHole: { 1: 1 } } };
  const totales = (score, opciones) =>
    StablefordCalculator.computeParticipantTotals(
      me,
      card,
      [golpe(1, score)],
      allocation,
      [],
      opciones,
    );

  it('C1: por defecto no hay tope (la clasificación, los puntos y el ranking siguen igual)', () => {
    const r = totales(9);
    expect(r.netStrokes).toBe(8);
    expect(r.totalStrokes).toBe(9);
    expect(r.stablefordPoints).toBe(0);
  });

  it('C2: con el tope, el neto del hoyo es como mucho par + 2; el bruto y los puntos, igual', () => {
    const r = totales(9, { capAtNetDoubleBogey: true });
    expect(r.netStrokes).toBe(6);
    expect(r.totalStrokes).toBe(9);
    expect(r.stablefordPoints).toBe(0);
  });

  it('C3: con el tope, lo que está por debajo no cambia', () => {
    expect(totales(5, { capAtNetDoubleBogey: true }).netStrokes).toBe(4);
  });
});
