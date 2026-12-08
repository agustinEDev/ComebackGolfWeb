import { describe, it, expect } from 'vitest';
import PersonalRoundCalculator from './PersonalRoundCalculator';

/**
 * «Tu vuelta» más clara (Agustín, 8 dic 2026, opción B): el número grande es
 * en todas partes el de la anotación y el historial —su hándicap de juego con
 * el allowance de la partida (24 oct)—; bajo la clasificación, solo si sale
 * distinto, «Con tu hándicap entero». La lectura por diferencia del match play
 * desaparece. Casos Q* y V* del informe.
 */
const card = Array.from({ length: 18 }, (_, i) => ({
  holeNumber: i + 1,
  par: 4,
  strokeIndex: i + 1,
}));
const me = { participantId: 'p-1', name: 'Alice', handicap: 12 };
const rival = { participantId: 'p-2', name: 'Bob', handicap: 30 };
const golpes = (pares) =>
  pares.map(([holeNumber, score]) => ({
    holeNumber,
    participantId: 'p-1',
    score,
  }));

const base = {
  me,
  participants: [me, rival],
  holes: card,
  tees: [],
  playMode: 'HANDICAP',
  scoringFormat: 'MEDAL',
  matchFormat: null,
};

describe('compute: «Tu vuelta» y «Con tu hándicap entero»', () => {
  it('Q1: el grande es el de la anotación y el historial (con el allowance)', () => {
    const params = {
      ...base,
      allowancePercentage: 95,
      // 11 de juego, el 95 % de 12: golpe en los índices 1 a 11
      participantStrokes: [
        { participantId: 'p-1', playingHandicap: 11, strokesByHole: {} },
      ],
      // Hoyo 11 (con golpe) y 12 (sin golpe, que al 100 % sí tendría)
      holeScores: golpes([
        [11, 5],
        [12, 5],
      ]),
    };
    const r = PersonalRoundCalculator.compute(params);
    expect(r.personalToPar).toBe('+1');
    expect(r.personalToPar).toBe(
      PersonalRoundCalculator.runningResult(params).toParLabel,
    );
    expect(r.personalToPar).toBe(
      PersonalRoundCalculator.vueltaDelHistorial(params).personalToPar,
    );
    // Q2: con su hándicap entero (12) también recibe en el 12: PAR
    expect(r.fullHandicapToPar).toBe('PAR');
  });

  it('Q3: si con el hándicap entero sale lo mismo, no hay segunda cifra', () => {
    const r = PersonalRoundCalculator.compute({
      ...base,
      allowancePercentage: 100,
      participantStrokes: [],
      holeScores: golpes([[1, 5]]),
    });
    expect(r.personalToPar).toBe('PAR');
    expect(r.fullHandicapToPar).toBeNull();
  });

  it('Q4: en match play el grande es SU hándicap de juego, no el reparto por diferencia', () => {
    const r = PersonalRoundCalculator.compute({
      ...base,
      scoringFormat: null,
      matchFormat: 'SINGLES',
      allowancePercentage: 100,
      // Reparto del partido: por diferencia, a ella ninguno
      participantStrokes: [
        { participantId: 'p-1', playingHandicap: 12, strokesByHole: {} },
        {
          participantId: 'p-2',
          playingHandicap: 30,
          strokesByHole: { 1: 1 },
        },
      ],
      holeScores: golpes([[1, 5]]),
    });
    expect(r.personalToPar).toBe('PAR');
    expect(r).not.toHaveProperty('matchToPar');
  });

  it('Q5: el tope de doble bogey neto vale para las dos cifras', () => {
    const r = PersonalRoundCalculator.compute({
      ...base,
      scoringFormat: 'STABLEFORD',
      allowancePercentage: 95,
      participantStrokes: [
        { participantId: 'p-1', playingHandicap: 11, strokesByHole: {} },
      ],
      // Hoyo 12: sin golpe al 95 % (9 → +5, con tope +2); al 100 % recibe 1
      // (8 netos → +4, con tope +2)
      holeScores: golpes([[12, 9]]),
    });
    expect(r.personalToPar).toBe('+2');
    expect(r.fullHandicapToPar).toBeNull();
  });

  it('Q6: en foursomes no hay vuelta propia, solo los golpes del bando', () => {
    const r = PersonalRoundCalculator.compute({
      ...base,
      scoringFormat: null,
      matchFormat: 'FOURSOMES',
      participantStrokes: [],
      holeScores: golpes([[1, 5]]),
    });
    expect(r.personalToPar).toBeNull();
    expect(r.fullHandicapToPar).toBeNull();
    expect(r.totalStrokes).toBe(5);
  });
});

describe('vueltaConSusGolpes: «Tu vuelta» en la tarjeta de un torneo', () => {
  const vuelta = (extra) =>
    PersonalRoundCalculator.vueltaConSusGolpes({
      holes: card,
      strokesByHole: { 1: 1 },
      scoringFormat: 'STABLEFORD',
      matchFormat: null,
      holeScores: [{ holeNumber: 1, score: 9 }],
      ...extra,
    });

  it('V1: Stableford, par 4, recibe 1, escribe 9: +2', () => {
    expect(vuelta().toParLabel).toBe('+2');
  });

  it('V2: Medal, lo mismo: +4', () => {
    expect(vuelta({ scoringFormat: 'MEDAL' }).toParLabel).toBe('+4');
  });

  it('V3: match play (Ryder): con tope, +2', () => {
    expect(
      vuelta({ scoringFormat: null, matchFormat: 'SINGLES' }).toParLabel,
    ).toBe('+2');
  });

  it('V4: raya: +2', () => {
    expect(
      vuelta({ holeScores: [{ holeNumber: 1, score: null }] }).toParLabel,
    ).toBe('+2');
  });

  it('V5: foursomes: nada (una bola por bando)', () => {
    expect(
      vuelta({ scoringFormat: null, matchFormat: 'FOURSOMES' }),
    ).toBeNull();
  });

  it('V6: sin hoyos propios: nada', () => {
    expect(vuelta({ holeScores: [] })).toBeNull();
  });

  it('V7: el resultado trae el número y los hoyos', () => {
    expect(vuelta({ holeScores: [{ holeNumber: 1, score: 4 }] })).toEqual({
      toPar: -1,
      toParLabel: '-1',
      holesPlayed: 1,
    });
  });
});
