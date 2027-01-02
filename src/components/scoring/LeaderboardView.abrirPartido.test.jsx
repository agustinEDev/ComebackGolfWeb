import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import LeaderboardView from './LeaderboardView';

/**
 * En una Ryder la clasificación es de equipos: lo que se abre es la tarjeta de cada
 * partido de la lista (opción B, decidida con Agustín el 30 dic 2026).
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => (opts ? `${key} ${JSON.stringify(opts)}` : key),
    i18n: { language: 'en' },
  }),
}));
vi.mock('../share/BotonDeCompartir', () => ({
  default: ({ targetId }) => (
    <button type="button" data-testid={`compartir-${targetId}`}>
      compartir
    </button>
  ),
}));

const partido = (id, numero, extra) => ({
  matchId: id,
  matchNumber: numero,
  matchFormat: 'SINGLES',
  status: 'IN_PROGRESS',
  currentHole: 12,
  standing: '2UP',
  leadingTeam: 'A',
  teamAPlayers: [{ userId: `a-${id}`, userName: `Rojo ${numero}` }],
  teamBPlayers: [{ userId: `b-${id}`, userName: `Azul ${numero}` }],
  result: null,
  ...extra,
});

const clasificacion = {
  teamAName: 'Rojos',
  teamBName: 'Azules',
  teamAPoints: 1,
  teamBPoints: 1,
  matches: [
    partido('m-1', 1),
    partido('m-2', 2, {
      status: 'COMPLETED',
      standing: null,
      leadingTeam: null,
      result: { winner: 'B', score: '2&1' },
    }),
    partido('m-3', 3, {
      status: 'WALKOVER',
      standing: null,
      leadingTeam: null,
      result: { winner: 'A', score: 'W/O' },
    }),
  ],
};

const pinta = (props) =>
  render(
    <MemoryRouter>
      <LeaderboardView leaderboard={clasificacion} {...props} />
    </MemoryRouter>,
  );

const centrar = vi.fn();
const antes = globalThis.Element.prototype.scrollIntoView;
afterEach(() => {
  globalThis.Element.prototype.scrollIntoView = antes;
  centrar.mockClear();
});

describe('LeaderboardView · tocar un partido abre su tarjeta', () => {
  it('8: con sesión, en juego y acabado enlazan a su tarjeta, con su nombre accesible', () => {
    pinta({ competitionId: 'c 1' });

    const enJuego = screen.getByTestId('abrir-partido-m-1');
    expect(enJuego).toHaveAttribute(
      'href',
      '/competitions/c%201/matches/m-1?tarjeta=1',
    );
    // Empieza por lo que se ve (su número y formato, que distinguen dos «#1»
    // de sesiones distintas) y añade quién juega (revisor; WCAG 2.5.3)
    expect(enJuego).toHaveAccessibleName(/^#1 - formats\.SINGLES/);
    expect(enJuego).toHaveAccessibleName(
      /leaderboard\.openMatchCard \{"equipoA":"Rojo 1","equipoB":"Azul 1"\}$/,
    );
    expect(enJuego).not.toHaveAttribute('aria-label');
    expect(screen.getByTestId('abrir-partido-m-2')).toHaveAttribute(
      'href',
      '/competitions/c%201/matches/m-2?tarjeta=1',
    );
  });

  it('se toca en todo el recuadro: el enlace se estira sobre su partido', () => {
    pinta({ competitionId: 'c-1' });

    expect(screen.getByTestId('abrir-partido-m-1').className).toContain(
      'after:inset-0',
    );
    expect(screen.getByTestId('leaderboard-match-m-1').className).toContain(
      'relative',
    );
  });

  it('9: el ganado sin jugarse no tiene tarjeta: no enlaza, y sigue diciendo cuál es', () => {
    pinta({ competitionId: 'c-1' });

    expect(screen.queryByTestId('abrir-partido-m-3')).toBeNull();
    expect(screen.getByTestId('cabecera-del-partido-m-3')).toHaveTextContent(
      '#3',
    );
  });

  it('11: el que se está anotando no se enlaza; los demás sí', () => {
    pinta({ competitionId: 'c-1', estePartido: 'm-1' });

    expect(screen.queryByTestId('abrir-partido-m-1')).toBeNull();
    expect(screen.getByTestId('abrir-partido-m-2')).toBeInTheDocument();
  });

  it('13: sin sesión (sin competición) nada enlaza', () => {
    pinta();

    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByTestId('cabecera-del-partido-m-1')).toHaveTextContent(
      '#1',
    );
  });

  it('15: «Compartir» no va dentro del enlace y queda por encima de él', () => {
    pinta({ competitionId: 'c-1', conCompartir: true });

    const compartir = screen.getByTestId('compartir-m-1');
    expect(
      within(screen.getByTestId('abrir-partido-m-1')).queryByRole('button'),
    ).toBeNull();
    expect(compartir.parentElement.className).toContain('relative');
  });

  it('al irse avisa con el partido; abrirlo en otra pestaña no avisa', () => {
    const alAbrir = vi.fn();
    pinta({ competitionId: 'c-1', alAbrir });
    const enlace = screen.getByTestId('abrir-partido-m-2');

    for (const como of [
      { ctrlKey: true },
      { metaKey: true },
      { shiftKey: true },
      { altKey: true },
      { button: 1 },
    ]) {
      fireEvent.click(enlace, como);
    }
    expect(alAbrir).not.toHaveBeenCalled();

    fireEvent.click(enlace);
    expect(alAbrir).toHaveBeenCalledTimes(1);
    expect(alAbrir).toHaveBeenCalledWith(
      expect.objectContaining({ matchId: 'm-2' }),
    );
  });

  it('10: con el enrutador de verdad, llega a la tarjeta diciendo que venía por ella', async () => {
    const Tarjeta = () => {
      const { pathname, search } = useLocation();
      return (
        <p data-testid="tarjeta" data-por-la-tarjeta={search}>
          {pathname}
        </p>
      );
    };
    render(
      <MemoryRouter initialEntries={['/clasificacion']}>
        <Routes>
          <Route
            path="/clasificacion"
            element={
              <LeaderboardView
                leaderboard={clasificacion}
                competitionId="c-1"
              />
            }
          />
          <Route path="*" element={<Tarjeta />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTestId('abrir-partido-m-2'));

    const tarjeta = await screen.findByTestId('tarjeta');
    expect(tarjeta).toHaveTextContent('/competitions/c-1/matches/m-2');
    expect(tarjeta).toHaveAttribute('data-por-la-tarjeta', '?tarjeta=1');
  });

  it('14: al volver, el partido que se abrió se trae a la vista, antes que los del jugador', () => {
    globalThis.Element.prototype.scrollIntoView = centrar;

    pinta({ competitionId: 'c-1', partido: 'm-2', jugador: 'a-m-1' });

    expect(centrar).toHaveBeenCalledTimes(1);
    expect(centrar.mock.contexts[0]).toBe(
      screen.getByTestId('leaderboard-match-m-2'),
    );
  });

  it('un partido al que volver que ya no está en la lista: manda el jugador', () => {
    globalThis.Element.prototype.scrollIntoView = centrar;

    pinta({ competitionId: 'c-1', partido: 'm-9', jugador: 'a-m-1' });

    expect(centrar.mock.contexts[0]).toBe(
      screen.getByTestId('leaderboard-match-m-1'),
    );
  });
});
