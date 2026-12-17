import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

/**
 * Dónde sale «Compartir» (ADR-068, casos F) y con qué: cada sitio pasa a la hoja
 * lo que se comparte. El botón, sustituido por uno que enseña lo que recibe.
 *
 *   #   | sitio                                    | qué se comparte / cuándo
 *   ----|------------------------------------------|---------------------------------------
 *   D1  | una clasificación de stroke play         | STANDINGS con su alcance, con alguien
 *       |                                          | con puesto; sin nadie, o sin pedirlo, no
 *   D2  | la de una Ryder                          | la general (OVERALL) con algún partido
 *       |                                          | empezado; cada partido en juego o acabado
 *       |                                          | con resultado; sin sesión, nada
 *   D3  | las tarjetas de un partido de la Ryder   | SCORECARD de cada uno con hoyos validados
 *       |                                          | (en la pestaña de la tarjeta del partido)
 *   D4  | la clasificación de una rápida terminada | STANDINGS (o el partido en match play)
 *   H1  | la clasificación de stroke play          | en su cabecera, junto a la regla
 *   H2  | cada partido de la Ryder                 | en su cabecera, junto a «#N», compacto
 *   H3  | las tarjetas del partido de la Ryder     | las lleva la tabla en la cabecera de
 *       |                                          | cada tarjeta; ya no una fila al final
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, o) => (o?.name ? `${clave}:${o.name}` : clave),
    i18n: { language: 'es' },
  }),
}));

const pulsados = vi.hoisted(() => ({ lista: [] }));
vi.mock('./BotonDeCompartir', () => ({
  default: (props) => {
    pulsados.lista.push(props);
    return (
      <button
        type="button"
        data-testid={`compartir-${props.kind}-${props.scope}-${props.targetId ?? ''}-${props.subjectId ?? ''}`}
        data-compacto={String(Boolean(props.compacto))}
        aria-label={props.etiqueta}
      >
        {props.texto ?? 'share.button'}
      </button>
    );
  },
}));
vi.mock('../quick_match/QuickMatchClassificationTable', () => ({
  default: () => null,
}));
const tabla = vi.hoisted(() => ({ props: null }));
vi.mock('../scoring/ScorecardTable', () => ({
  default: (props) => {
    tabla.props = props;
    return null;
  },
}));
vi.mock('../scoring/TuVueltaDeLaTarjeta', () => ({ default: () => null }));

const { default: Clasificacion } = await import('../scoring/Clasificacion');
const { default: LeaderboardView } = await import('../scoring/LeaderboardView');
const { default: CompartirTarjetas } = await import('./CompartirTarjetas');
const { default: PestanasDelPartido } =
  await import('../scoring/PestanasDelPartido');
const { default: PestanaDeClasificacionRapida } =
  await import('../quick_match/PestanaDeClasificacionRapida');

const botones = () => screen.queryAllByTestId(/^compartir-/);

beforeEach(() => {
  pulsados.lista = [];
});

describe('D1: una clasificación de stroke play', () => {
  const pedirCon = (rows) => vi.fn().mockResolvedValue({ rows, me: null });
  const fila = (position) => ({
    userId: `u${position}`,
    name: 'Ana',
    position,
    tied: false,
    value: 30,
    thru: 18,
  });

  it('con alguien con puesto, «Compartir» con su alcance', async () => {
    render(
      <Clasificacion
        pedir={pedirCon([fila(1), fila(null)])}
        activa
        compartir={{ scope: 'ROUND', targetId: 'r1' }}
      />,
    );
    expect(
      await screen.findByTestId('compartir-STANDINGS-ROUND-r1-'),
    ).toBeInTheDocument();
  });

  it('sin nadie con puesto, no', async () => {
    const pedir = pedirCon([fila(null)]);
    render(
      <Clasificacion
        pedir={pedir}
        activa
        compartir={{ scope: 'ROUND', targetId: 'r1' }}
      />,
    );
    await vi.waitFor(() => expect(pedir).toHaveBeenCalled());
    await screen.findAllByText('Ana');
    expect(botones()).toHaveLength(0);
  });

  it('con una categoría filtrada, no (la API guarda la general entera)', async () => {
    const pedir = vi.fn((categoria) =>
      Promise.resolve({
        rows:
          categoria === 2
            ? [{ ...fila(1), userId: 'u2', name: 'Bea', category: 2 }]
            : [
                { ...fila(1), category: 1 },
                { ...fila(2), userId: 'u2', name: 'Bea', category: 2 },
              ],
        me: null,
      }),
    );
    render(
      <Clasificacion
        pedir={pedir}
        activa
        compartir={{ scope: 'ROUND', targetId: 'r1' }}
      />,
    );
    await screen.findByTestId('compartir-STANDINGS-ROUND-r1-');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '2' } });
    // Ya pintada la de la categoría (sin Ana), con puestos: sin botón
    await vi.waitFor(() => {
      expect(screen.queryByText('Ana')).toBeNull();
      expect(screen.getAllByText('Bea').length).toBeGreaterThan(0);
    });
    expect(botones()).toHaveLength(0);
  });

  it('sin pedirlo, no', async () => {
    render(<Clasificacion pedir={pedirCon([fila(1)])} activa />);
    await screen.findAllByText('Ana');
    expect(botones()).toHaveLength(0);
  });
});

describe('D2: la de una Ryder', () => {
  const partido = (matchId, status, extra = {}) => ({
    matchId,
    matchNumber: 1,
    status,
    teamAPlayers: [{ userId: 'a', userName: 'Ana' }],
    teamBPlayers: [{ userId: 'b', userName: 'Luis' }],
    ...extra,
  });
  const leaderboard = (matches) => ({
    competitionId: 'c1',
    teamAName: 'A',
    teamBName: 'B',
    teamAPoints: 0,
    teamBPoints: 0,
    matches,
  });

  it('la general y cada partido en juego o acabado con resultado', () => {
    render(
      <LeaderboardView
        conCompartir
        leaderboard={leaderboard([
          partido('m1', 'IN_PROGRESS', { standing: '1UP' }),
          partido('m2', 'COMPLETED', { result: { winner: 'A', score: '2&1' } }),
          partido('m5', 'IN_PROGRESS', { standing: null }),
          partido('m3', 'WALKOVER', { result: { winner: 'A' } }),
          partido('m4', 'SCHEDULED'),
        ])}
      />,
    );
    expect(
      screen.getByTestId('compartir-STANDINGS-OVERALL-c1-'),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('compartir-STANDINGS-RYDER_MATCH-m1-'),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('compartir-STANDINGS-RYDER_MATCH-m2-'),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('compartir-STANDINGS-RYDER_MATCH-m3-'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('compartir-STANDINGS-RYDER_MATCH-m5-'),
    ).not.toBeInTheDocument();
    expect(pulsados.lista.find((p) => p.targetId === 'm1').que).toBe('MATCH');
  });

  it('sin ningún partido con marcador o resultado, ni la general', () => {
    render(
      <LeaderboardView
        conCompartir
        leaderboard={leaderboard([
          partido('m4', 'SCHEDULED'),
          partido('m5', 'IN_PROGRESS', { standing: null }),
        ])}
      />,
    );
    expect(botones()).toHaveLength(0);
  });

  it('sin sesión, nada', () => {
    render(
      <LeaderboardView
        leaderboard={leaderboard([
          partido('m1', 'IN_PROGRESS', { standing: '1UP' }),
        ])}
      />,
    );
    expect(botones()).toHaveLength(0);
  });
});

describe('D3: las tarjetas de un partido de la Ryder', () => {
  it('una por jugador, con su nombre', () => {
    render(
      <CompartirTarjetas
        scope="RYDER_MATCH"
        targetId="m1"
        jugadores={[
          { id: 'a', nombre: 'Ana' },
          { id: 'b', nombre: 'Luis' },
        ]}
      />,
    );
    expect(
      screen.getByTestId('compartir-SCORECARD-RYDER_MATCH-m1-a'),
    ).toHaveTextContent('Ana');
    expect(
      screen.getByRole('button', { name: 'share.cardOf:Luis' }),
    ).toBeInTheDocument();
  });

  it.each([
    ['sin jugadores', 'm1', []],
    ['sin partido', undefined, [{ id: 'a', nombre: 'Ana' }]],
  ])('%s, nada', (_, targetId, jugadores) => {
    render(
      <CompartirTarjetas
        scope="RYDER_MATCH"
        targetId={targetId}
        jugadores={jugadores}
      />,
    );
    expect(botones()).toHaveLength(0);
  });
});

describe('D4: la clasificación de una rápida', () => {
  const rapida = (extra = {}) => ({
    id: 'q1',
    isCompleted: true,
    matchFormat: null,
    standing: null,
    holeScores: Array.from({ length: 9 }, (_, i) => ({
      holeNumber: i + 1,
      participantId: 'p1',
    })),
    participants: [],
    ...extra,
  });
  const pinta = (quickMatch) =>
    render(
      <PestanaDeClasificacionRapida
        t={(c) => c}
        quickMatch={quickMatch}
        holes={[]}
        tees={[]}
        holeScoresVisibles={[]}
        esJuegoLibre
        pendientes={0}
      />,
    );

  it('terminada, la clasificación', () => {
    pinta(rapida());
    expect(
      screen.getByTestId('compartir-STANDINGS-QUICK_MATCH-q1-'),
    ).toBeInTheDocument();
    expect(pulsados.lista[0].que).toBe('STANDINGS');
  });

  it('en match play, el partido', () => {
    pinta(
      rapida({
        matchFormat: 'SINGLES',
        standing: { status: '3&2', isDecided: true, holesRemaining: 2 },
        participants: [{ participantId: 'p1' }, { participantId: 'p2' }],
      }),
    );
    expect(pulsados.lista[0].que).toBe('MATCH');
  });

  it('sin terminar, no', () => {
    pinta(rapida({ isCompleted: false }));
    expect(botones()).toHaveLength(0);
  });
});

describe('D3: en la pestaña de la tarjeta del partido', () => {
  it('solo los jugadores con algún hoyo validado', () => {
    render(
      <PestanasDelPartido
        t={(c) => c}
        tabs={['input', 'scorecard', 'leaderboard']}
        activeTab="scorecard"
        onElegir={() => {}}
        scoresVisibles={[]}
        currentUserId="a"
        retirados={[]}
        leaderboard={null}
        scoringView={{
          matchId: 'm1',
          players: [
            { userId: 'a', userName: 'Ana' },
            { userId: 'b', userName: 'Luis' },
          ],
          scores: [
            {
              holeNumber: 1,
              playerScores: [
                { userId: 'a', validationStatus: 'match' },
                { userId: 'b', validationStatus: 'pending' },
              ],
            },
          ],
        }}
      >
        <p>anotar</p>
      </PestanasDelPartido>,
    );
    // Las lleva la tabla, en la cabecera de cada tarjeta (H3): ni una fila al final
    expect(tabla.props.compartir).toEqual({
      scope: 'RYDER_MATCH',
      targetId: 'm1',
      jugadores: [{ id: 'a', nombre: 'Ana' }],
    });
    expect(screen.queryByTestId('compartir-tarjetas')).not.toBeInTheDocument();
    expect(botones()).toHaveLength(0);
  });
});

describe('H: en la cabecera', () => {
  it('H1: la de una clasificación, en su cabecera junto a la regla', async () => {
    render(
      <Clasificacion
        pedir={vi.fn().mockResolvedValue({
          rows: [
            {
              userId: 'u1',
              name: 'Ana',
              position: 1,
              tied: false,
              value: 30,
              thru: 18,
            },
          ],
          me: null,
          rule: 'STABLEFORD',
        })}
        activa
        conRegla
        compartir={{ scope: 'OVERALL', targetId: 'c1' }}
      />,
    );
    const boton = await screen.findByTestId('compartir-STANDINGS-OVERALL-c1-');
    const cabecera = screen.getByTestId('cabecera-de-la-clasificacion');
    expect(cabecera).toContainElement(boton);
    expect(cabecera).toHaveTextContent('partida.rule.STABLEFORD');
  });

  it('H2: la de un partido de la Ryder, en su cabecera junto a «#N», compacto', () => {
    render(
      <LeaderboardView
        conCompartir
        leaderboard={{
          competitionId: 'c1',
          teamAName: 'A',
          teamBName: 'B',
          teamAPoints: 0,
          teamBPoints: 0,
          matches: [
            {
              matchId: 'm1',
              matchNumber: 7,
              status: 'IN_PROGRESS',
              standing: '1UP',
              teamAPlayers: [{ userId: 'a', userName: 'Ana' }],
              teamBPlayers: [{ userId: 'b', userName: 'Luis' }],
            },
          ],
        }}
      />,
    );
    const cabecera = screen.getByTestId('cabecera-del-partido-m1');
    const boton = screen.getByTestId('compartir-STANDINGS-RYDER_MATCH-m1-');
    expect(cabecera).toContainElement(boton);
    expect(cabecera).toHaveTextContent('#7');
    expect(boton).toHaveAttribute('data-compacto', 'true');
  });
});
