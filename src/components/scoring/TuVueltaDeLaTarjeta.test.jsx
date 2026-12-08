import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k, o) => (o?.value !== undefined ? `${k} ${o.value}` : k),
  }),
}));
// Las pestañas de las vistas, sin lo que no se prueba aquí
vi.mock('./ScorecardTable', () => ({ default: () => <div /> }));
vi.mock('./LeaderboardView', () => ({ default: () => <div /> }));
vi.mock('./TarjetasDeLaPartida', () => ({ default: () => <div /> }));
vi.mock('./ClasificacionDeLaFranja', () => ({ default: () => <div /> }));

const { default: TuVueltaDeLaTarjeta } = await import('./TuVueltaDeLaTarjeta');
const { default: PestanasDelPartido } = await import('./PestanasDelPartido');
const { default: ConsultaDeLaPartida } = await import('./ConsultaDeLaPartida');
const { GrupoDePestanas } = await import('../ui/Pestanas');

// «Tu vuelta» en la tarjeta propia de un torneo (Agustín, 8 dic 2026)
const HOYOS = Array.from({ length: 18 }, (_, i) => i + 1);
const tarjeta = HOYOS.map((n) => ({ holeNumber: n, par: 4, strokeIndex: n }));
const vistaRyder = {
  matchFormat: 'SINGLES',
  players: [{ userId: 'yo', playingHandicap: 1, holeCard: tarjeta }],
  holes: tarjeta,
  scores: [
    {
      holeNumber: 1,
      playerScores: [{ userId: 'yo', ownScore: 9, ownSubmitted: true }],
    },
  ],
};
const vistaStrokePlay = {
  matchFormat: null,
  strokePlay: { tournamentType: 'MEDAL', roundId: 'r1' },
  players: [{ userId: 'yo', playingHandicap: 1, holeCard: tarjeta }],
  holes: tarjeta,
  scores: [
    {
      holeNumber: 1,
      playerScores: [
        {
          userId: 'yo',
          ownScore: 9,
          ownSubmitted: true,
          strokesReceivedThisHole: 1,
        },
      ],
    },
  ],
};

describe('TuVueltaDeLaTarjeta', () => {
  it('pinta «Tu vuelta» de quien mira, sin la segunda línea', () => {
    render(<TuVueltaDeLaTarjeta scoringView={vistaRyder} userId="yo" />);
    expect(screen.getByTestId('tu-vuelta-tarjeta')).toHaveTextContent(
      'tuVuelta.titulo +2',
    );
    expect(screen.queryByTestId('tu-vuelta-tarjeta-full')).toBeNull();
  });

  it('nada si quien mira no juega', () => {
    render(<TuVueltaDeLaTarjeta scoringView={vistaRyder} userId="otro" />);
    expect(screen.queryByTestId('tu-vuelta-tarjeta')).toBeNull();
  });

  it('Ryder: va en la pestaña de la tarjeta, con los golpes que se ven', () => {
    render(
      <PestanasDelPartido
        t={(k) => k}
        tabs={['input', 'scorecard', 'leaderboard']}
        activeTab="scorecard"
        onElegir={() => {}}
        scoringView={vistaRyder}
        scoresVisibles={[
          {
            holeNumber: 1,
            playerScores: [{ userId: 'yo', ownScore: 5, ownSubmitted: true }],
          },
        ]}
        currentUserId="yo"
      >
        <div />
      </PestanasDelPartido>,
    );
    expect(screen.getByTestId('tu-vuelta-tarjeta')).toHaveTextContent(
      'tuVuelta.titulo PAR',
    );
  });

  // Segunda revisión: también con los golpes de la cola de este móvil
  it('stroke play: cuenta los golpes que se ven (los de la cola sin conexión)', () => {
    render(
      <GrupoDePestanas actual="cards" onElegir={() => {}}>
        <ConsultaDeLaPartida
          scoringView={vistaStrokePlay}
          scoresVisibles={[
            {
              holeNumber: 1,
              playerScores: [
                {
                  userId: 'yo',
                  ownScore: 5,
                  ownSubmitted: true,
                  strokesReceivedThisHole: 1,
                },
              ],
            },
          ]}
          userId="yo"
          organiza={false}
          activa="cards"
          onCambio={() => {}}
        />
      </GrupoDePestanas>,
    );
    expect(screen.getByTestId('tu-vuelta-tarjeta')).toHaveTextContent(
      'tuVuelta.titulo PAR',
    );
  });

  it('stroke play: va en la pestaña de las tarjetas', () => {
    render(
      <GrupoDePestanas actual="cards" onElegir={() => {}}>
        <ConsultaDeLaPartida
          scoringView={vistaStrokePlay}
          userId="yo"
          organiza={false}
          activa="cards"
          onCambio={() => {}}
        />
      </GrupoDePestanas>,
    );
    expect(screen.getByTestId('tu-vuelta-tarjeta')).toHaveTextContent(
      'tuVuelta.titulo +4',
    );
  });
});
