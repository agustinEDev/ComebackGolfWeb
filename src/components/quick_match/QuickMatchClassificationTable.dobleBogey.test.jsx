import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import QuickMatchClassificationTable from './QuickMatchClassificationTable';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) =>
      opts?.value !== undefined ? `${key} ${opts.value}` : key,
    i18n: { language: 'es' },
  }),
}));

// «Tu vuelta» bajo la clasificación con un número escrito por encima de la
// raya (Agustín, 8 dic 2026): en Stableford, como mucho doble bogey neto
const holes = [
  { holeNumber: 1, par: 4, strokeIndex: 5 },
  { holeNumber: 2, par: 3, strokeIndex: 15 },
];
const participants = [
  { participantId: 'p-1', name: 'Alice', handicap: 0, team: null },
  { participantId: 'p-2', name: 'Bob', handicap: 0, team: null },
];

const pinta = (scoringFormat) =>
  render(
    <QuickMatchClassificationTable
      holes={holes}
      holeScores={[{ holeNumber: 1, participantId: 'p-1', score: 9 }]}
      participants={participants}
      currentParticipantId="p-1"
      scoringFormat={scoringFormat}
    />,
  );

describe('QuickMatchClassificationTable · «Tu vuelta» con tope', () => {
  it('Stableford: un 9 en un par 4 sin golpes es +2', () => {
    pinta('STABLEFORD');
    expect(screen.getByTestId('quick-match-my-round')).toHaveTextContent('+2');
  });

  it('Medal: cada golpe cuenta, +5', () => {
    pinta('MEDAL');
    expect(screen.getByTestId('quick-match-my-round')).toHaveTextContent('+5');
  });
});
