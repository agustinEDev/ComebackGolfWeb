import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useMiVueltaRapida } from './useMiVueltaRapida';

// «Tu vuelta» al anotar con un número escrito por encima de la raya (Agustín,
// 8 dic 2026): en Stableford y match play, como mucho doble bogey neto por
// hoyo; en Medal, cada golpe
const holes = [
  { holeNumber: 1, par: 4, strokeIndex: 1 },
  { holeNumber: 2, par: 3, strokeIndex: 2 },
];
const me = { participantId: 'p-1', name: 'Alice', handicap: 0 };
const vuelta = (scoringFormat, matchFormat = null) =>
  renderHook(() =>
    useMiVueltaRapida({
      quickMatch: {
        participants: [me],
        participantStrokes: [],
        matchFormat,
        scoringFormat,
        effectiveAllowance: 100,
        playMode: 'HANDICAP',
      },
      myParticipant: me,
      holes,
      holeScoresVisibles: [{ holeNumber: 1, participantId: 'p-1', score: 9 }],
      tees: [],
    }),
  ).result.current;

describe('useMiVueltaRapida', () => {
  it('Stableford: un 9 en un par 4 sin golpes es +2, no +5', () => {
    expect(vuelta('STABLEFORD').toParLabel).toBe('+2');
  });

  it('Medal: cuenta cada golpe, +5', () => {
    expect(vuelta('MEDAL').toParLabel).toBe('+5');
  });
});
