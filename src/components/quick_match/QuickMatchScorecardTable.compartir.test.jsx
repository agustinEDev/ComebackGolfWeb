import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

/**
 * «Compartir» en las tarjetas de una partida rápida en foursomes (ADR-068): la
 * tarjeta es de la pareja; vale si CUALQUIERA de los dos tiene hoyos ya subidos, y
 * se pide con el jugador dueño de esos golpes (la bola).
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => (opts ? `${key} ${JSON.stringify(opts)}` : key),
    i18n: { language: 'es' },
  }),
}));
vi.mock('../share/BotonDeCompartir', () => ({
  default: ({ subjectId, etiqueta }) => (
    <button type="button" data-subject={subjectId} aria-label={etiqueta}>
      compartir
    </button>
  ),
}));

const { default: QuickMatchScorecardTable } =
  await import('./QuickMatchScorecardTable');

const holes = [
  { holeNumber: 1, par: 4, strokeIndex: 5 },
  { holeNumber: 2, par: 3, strokeIndex: 15 },
];
const participants = [
  { participantId: 'p-1', name: 'Ana', handicap: 0, team: 'A', isGuest: false },
  {
    participantId: 'p-2',
    name: 'Luis',
    handicap: 0,
    team: 'A',
    isGuest: false,
  },
  { participantId: 'p-3', name: 'Eva', handicap: 0, team: 'B', isGuest: false },
  { participantId: 'p-4', name: 'Pau', handicap: 0, team: 'B', isGuest: false },
];
const pinta = (hoyosDelServidor) =>
  render(
    <QuickMatchScorecardTable
      holes={holes}
      holeScores={[
        ...hoyosDelServidor,
        // En la cola del móvil: no cuenta
        { holeNumber: 1, participantId: 'p-3', score: 5 },
      ]}
      hoyosDelServidor={hoyosDelServidor}
      participants={participants}
      currentParticipantId="p-1"
      matchFormat="FOURSOMES"
      quickMatchId="q-1"
    />,
  );

describe('QuickMatchScorecardTable · compartir en foursomes', () => {
  it('con la bola a nombre del segundo de la pareja, vale y se pide con él', () => {
    pinta([{ holeNumber: 1, participantId: 'p-2', score: 4 }]);
    const botones = screen.getAllByRole('button', { name: /share.cardOf/ });
    expect(botones).toHaveLength(1);
    expect(botones[0]).toHaveAttribute('data-subject', 'p-2');
  });

  it('la pareja con hoyos solo en la cola, sin botón', () => {
    pinta([{ holeNumber: 1, participantId: 'p-1', score: 4 }]);
    const botones = screen.getAllByRole('button', { name: /share.cardOf/ });
    expect(botones).toHaveLength(1);
    expect(botones[0]).toHaveAttribute('data-subject', 'p-1');
  });
});
