import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';

const mockLocationState = {
  state: null,
  search: '',
  pathname: '/competitions/c-1/leaderboard',
};
const mockParams = { id: 'c-1' };
const mockNavigate = vi.fn();
vi.mock('react-router', () => ({
  useParams: () => mockParams,
  useNavigate: () => mockNavigate,
  useLocation: () => mockLocationState,
  useSearchParams: () => [new URLSearchParams(mockLocationState.search ?? '')],
  Link: ({ children, to, state, ...props }) => (
    <a href={to} data-from={state?.from?.pathname} {...props}>
      {children}
    </a>
  ),
  Navigate: ({ to, replace }) => (
    <div
      data-testid="redirige"
      data-to={to}
      data-replace={String(Boolean(replace))}
    />
  ),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => (opts ? `${key} ${JSON.stringify(opts)}` : key),
    i18n: { language: 'en' },
  }),
}));

// Lo que contesta el leaderboard si un test no dice otra cosa
const { mockRyder } = vi.hoisted(() => ({
  mockRyder: {
    teamAName: 'Red',
    teamBName: 'Blue',
    teamAPoints: 3,
    teamBPoints: 2,
    matches: [],
  },
}));

const mockDetalle = vi.fn();
// Sin sesión, el resumen público dice qué pintar (release social 3)
const mockResumen = vi.fn();
vi.mock('../../composition', () => ({
  getCompetitionDetailUseCase: { execute: (...a) => mockDetalle(...a) },
  getCompetitionSummaryUseCase: { execute: (...a) => mockResumen(...a) },
  getLeaderboardUseCase: { execute: vi.fn().mockResolvedValue(mockRyder) },
}));

const mockUser = { current: null };
const mockSesionCargando = { current: false };
vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({
    user: mockUser.current,
    loading: mockSesionCargando.current,
  }),
}));

vi.mock('../../components/layout/Header', () => ({
  default: () => <div data-testid="header">Header</div>,
}));

vi.mock('../../components/layout/HeaderAuth', () => ({
  default: ({ user, backTo }) => (
    <div data-testid="header-auth" data-back={String(backTo)}>
      {user?.id}
    </div>
  ),
}));

vi.mock('../../components/layout/Footer', () => ({
  default: () => <div data-testid="footer">Footer</div>,
}));

// La general de un Stableford o un Medal: aquí importa con qué se pinta
const mockMontajes = vi.fn();
vi.mock('../../components/scoring/ClasificacionesDeLaCompeticion', async () => {
  const { useEffect } = await vi.importActual('react');
  const General = ({
    competitionId,
    userId,
    enJuego,
    conCompartir,
    pestanaInicial,
    alAbrir,
  }) => {
    useEffect(() => mockMontajes(), []);
    return (
      <div
        data-testid="general-stroke-play"
        data-pestana={pestanaInicial ?? ''}
        onClick={() => alAbrir({ userId: 'u-9' }, 'scratch')}
        data-competition={competitionId}
        data-user={userId}
        data-en-juego={String(enJuego)}
        data-compartir={String(conCompartir)}
      />
    );
  };
  return { default: General };
});

vi.mock('../../components/scoring/LeaderboardView', () => ({
  default: ({
    leaderboard,
    jugador,
    conCompartir,
    competitionId,
    partido,
    alAbrir,
  }) =>
    leaderboard ? (
      <div
        data-testid="leaderboard-view"
        data-jugador={jugador ?? ''}
        data-compartir={String(conCompartir)}
        data-competition={competitionId ?? ''}
        data-partido={partido ?? ''}
        onClick={() => alAbrir({ matchId: 'm-7' })}
      >
        Leaderboard
      </div>
    ) : null,
}));

import LeaderboardPage, { TOPE_DE_LA_FICHA_MS } from './LeaderboardPage';
import { PANTALLA_MENOS_BARRA_INFERIOR } from '../../utils/barraInferior';
import { getLeaderboardUseCase } from '../../composition';

describe('LeaderboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Como el caso de uso: una promesa, que la ficha ya se mira antes (FE #865-6)
    mockDetalle.mockReset().mockResolvedValue(null);
    mockResumen.mockReset().mockResolvedValue({
      id: 'c-1',
      name: 'Ryder',
      hasTeams: true,
      visibility: 'PUBLIC',
      status: 'IN_PROGRESS',
    });
    mockUser.current = null;
    mockLocationState.state = null;
    mockLocationState.search = '';
  });

  it('should render the page with header and footer', async () => {
    render(<LeaderboardPage />);
    expect(screen.getByTestId('header')).toBeInTheDocument();
    expect(screen.getByTestId('footer')).toBeInTheDocument();
  });

  it('should display the title', () => {
    render(<LeaderboardPage />);
    expect(screen.getByText('leaderboard.title')).toBeInTheDocument();
  });

  it('should call getLeaderboardUseCase with competition id', async () => {
    render(<LeaderboardPage />);
    // Sin sesión, tras el resumen público (release social 3)
    await vi.waitFor(() =>
      expect(getLeaderboardUseCase.execute).toHaveBeenCalledWith('c-1'),
    );
  });

  it('should show loading spinner initially', () => {
    getLeaderboardUseCase.execute.mockReturnValueOnce(new Promise(() => {})); // never resolves
    render(<LeaderboardPage />);
    expect(screen.getByText('loading')).toBeInTheDocument();
  });

  it('V3: con sesión, should link back to schedule by default', async () => {
    // V3: con sesión; el visitante vuelve al inicio (29 oct 2026)
    mockUser.current = { id: 'u-1' };
    mockLocationState.state = null;
    render(<LeaderboardPage />);
    const backLink = await screen.findByText(/summary.backToSchedule/);
    expect(backLink.closest('a')).toHaveAttribute(
      'href',
      '/competitions/c-1/schedule',
    );
  });

  it('V3: con sesión, should link back to competition detail when from=detail', async () => {
    // V3: con sesión; el visitante vuelve al inicio (29 oct 2026)
    mockUser.current = { id: 'u-1' };
    mockLocationState.state = { from: 'detail' };
    render(<LeaderboardPage />);
    const backLink = await screen.findByText(/summary.backToCompetition/);
    expect(backLink.closest('a')).toHaveAttribute('href', '/competitions/c-1');
  });

  // La ficha de un privado da 404 a quien no está (API, 12 dic 2026): con
  // sesión, el resumen dice qué es, como sin ella; y volver no lleva a la ficha
  describe('con sesión y la ficha en 404 (privado sin acceso)', () => {
    const noSeVe = () =>
      Object.assign(new Error('Competition not found'), {
        status: 404,
        deLaApi: true,
      });
    // El resumen de un privado, a quien no lo ve: sin id, nombre ni fechas
    const resumenRecortado = (hasTeams) => ({
      id: undefined,
      name: undefined,
      hasTeams,
      tournamentType: hasTeams ? 'RYDER_CUP' : 'STABLEFORD',
      status: 'IN_PROGRESS',
      visibility: 'PRIVATE',
      startDate: undefined,
      endDate: undefined,
    });

    // De la fila a la tarjeta y vuelta (/code-review, 30 dic 2026)
    it('al irse a la tarjeta de un jugador deja apuntados él y la pestaña, y al volver abre en ella', async () => {
      mockUser.current = { id: 'u-1' };
      mockLocationState.search = '?jugador=u-2&pestana=scratch';
      mockDetalle.mockRejectedValue(noSeVe());
      mockResumen.mockResolvedValue({
        ...resumenRecortado(false),
        id: 'c-1',
        name: 'Medal privado',
      });
      render(<LeaderboardPage />);
      const general = await screen.findByTestId('general-stroke-play');
      // Al volver: la pestaña de la que se fue
      expect(general).toHaveAttribute('data-pestana', 'scratch');

      fireEvent.click(general);

      expect(mockNavigate).toHaveBeenCalledWith(
        `${mockLocationState.pathname}?jugador=u-9&pestana=scratch`,
        { replace: true, state: mockLocationState.state },
      );
      mockLocationState.search = '';
    });

    it('L1: un stroke play con la llave (resumen entero), su general', async () => {
      mockUser.current = { id: 'u-1' };
      mockLocationState.search = '?jugador=u-2';
      mockDetalle.mockRejectedValue(noSeVe());
      // Con la llave, la API da el resumen entero
      mockResumen.mockResolvedValue({
        ...resumenRecortado(false),
        id: 'c-1',
        name: 'Medal privado',
      });
      render(<LeaderboardPage />);
      const general = await screen.findByTestId('general-stroke-play');
      expect(general).toHaveAttribute('data-competition', 'c-1');
      expect(general).toHaveAttribute('data-user', 'u-2');
      expect(getLeaderboardUseCase.execute).not.toHaveBeenCalled();
      mockLocationState.search = '';
    });

    // Recortado = sin acceso: no se pinta la general, se pide la
    // clasificación y su 403 dice que es privada
    it('L1b: un privado recortado (sin acceso) da el aviso de privada', async () => {
      mockUser.current = { id: 'u-1' };
      mockDetalle.mockRejectedValue(noSeVe());
      mockResumen.mockResolvedValue(resumenRecortado(false));
      getLeaderboardUseCase.execute.mockRejectedValueOnce(
        Object.assign(new Error('x'), {
          status: 403,
          errorCode: 'PRIVATE_COMPETITION',
          deLaApi: true,
        }),
      );
      render(<LeaderboardPage />);
      expect(
        await screen.findByTestId('clasificacion-privada'),
      ).toBeInTheDocument();
      expect(screen.queryByTestId('general-stroke-play')).toBeNull();
    });

    // Tocar un partido abre su tarjeta (30 dic 2026)
    it('una Ryder con sesión: los partidos enlazan, y al irse deja apuntado cuál para la vuelta', async () => {
      mockUser.current = { id: 'u-1' };
      mockLocationState.search = '?jugador=u-2&partido=m-3';
      mockDetalle.mockRejectedValue(noSeVe());
      mockResumen.mockResolvedValue(resumenRecortado(true));
      render(<LeaderboardPage />);
      const vista = await screen.findByTestId('leaderboard-view');
      expect(vista).toHaveAttribute('data-competition', 'c-1');
      // Al volver: el partido del que se fue
      expect(vista).toHaveAttribute('data-partido', 'm-3');

      fireEvent.click(vista);

      expect(mockNavigate).toHaveBeenCalledWith(
        `${mockLocationState.pathname}?jugador=u-2&partido=m-7`,
        { replace: true, state: mockLocationState.state },
      );
      mockLocationState.search = '';
    });

    it('L2: una Ryder, la suya', async () => {
      mockUser.current = { id: 'u-1' };
      mockDetalle.mockRejectedValue(noSeVe());
      mockResumen.mockResolvedValue(resumenRecortado(true));
      render(<LeaderboardPage />);
      expect(await screen.findByTestId('leaderboard-view')).toBeInTheDocument();
      expect(getLeaderboardUseCase.execute).toHaveBeenCalledWith('c-1');
    });

    it.each([[null], [{ from: 'detail' }]])(
      'L3: volver no lleva a la ficha ni a la agenda (state %o)',
      async (state) => {
        mockUser.current = { id: 'u-1' };
        mockLocationState.state = state;
        mockDetalle.mockRejectedValue(noSeVe());
        mockResumen.mockResolvedValue(resumenRecortado(true));
        render(<LeaderboardPage />);
        const volver = await screen.findByTestId('volver');
        expect(volver).toHaveAttribute('href', '/competitions');
        expect(volver).toHaveTextContent('summary.backToMyCompetitions');
        expect(screen.getByTestId('header-auth')).toHaveAttribute(
          'data-back',
          '/competitions',
        );
        mockLocationState.state = null;
      },
    );

    it.each([[undefined], [null]])(
      'L4: con id y nombre %p, el título de siempre, sin nombre, y nada se rompe',
      async (vacio) => {
        mockUser.current = { id: 'u-1' };
        mockDetalle.mockRejectedValue(noSeVe());
        // Un resumen mínimo de uno PÚBLICO (los privados recortados van a
        // la clasificación, L1b)
        mockResumen.mockResolvedValue({
          ...resumenRecortado(false),
          visibility: 'PUBLIC',
          id: vacio,
          name: vacio,
        });
        const { container } = render(<LeaderboardPage />);
        const general = await screen.findByTestId('general-stroke-play');
        // La general va con el id de la ruta, no con el del resumen
        expect(general).toHaveAttribute('data-competition', 'c-1');
        expect(
          screen.getByRole('heading', { level: 1, name: 'leaderboard.title' }),
        ).toBeInTheDocument();
        expect(screen.queryByTestId('nombre-de-la-competicion')).toBeNull();
        expect(container.textContent).not.toMatch(/undefined|null/);
      },
    );

    it('L6: un 404 que no es de la API (un proxy) no se toma por «sin ficha»', async () => {
      mockUser.current = { id: 'u-1' };
      mockDetalle.mockRejectedValue(
        Object.assign(new Error('x'), { status: 404 }),
      );
      render(<LeaderboardPage />);
      expect(await screen.findByTestId('leaderboard-view')).toBeInTheDocument();
      expect(mockResumen).not.toHaveBeenCalled();
    });

    // CodeRabbit (PR #168): un resumen que no contesta tras el 404 no deja la
    // página cargando; y el sondeo no amontona peticiones
    it('L7: el resumen no contesta: al vencer su plazo, la clasificación', async () => {
      mockUser.current = { id: 'u-1' };
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        mockDetalle.mockRejectedValue(noSeVe());
        mockResumen.mockReturnValue(new Promise(() => {}));
        render(<LeaderboardPage />);
        await act(async () => {});
        expect(getLeaderboardUseCase.execute).not.toHaveBeenCalled();
        await act(async () => {
          await vi.advanceTimersByTimeAsync(TOPE_DE_LA_FICHA_MS);
        });
        expect(
          await screen.findByTestId('leaderboard-view'),
        ).toBeInTheDocument();
        expect(screen.queryByText('loading')).toBeNull();
        // El sondeo de 30 s no vuelve a pedir el resumen que sigue en vuelo
        await act(async () => {
          await vi.advanceTimersByTimeAsync(30000);
        });
        expect(mockResumen).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
      }
    });

    it('L5: otro error de la ficha (no 404) sigue como antes', async () => {
      mockUser.current = { id: 'u-1' };
      mockDetalle.mockRejectedValue(
        Object.assign(new Error('x'), { status: 500, deLaApi: true }),
      );
      render(<LeaderboardPage />);
      expect(await screen.findByTestId('leaderboard-view')).toBeInTheDocument();
      expect(mockResumen).not.toHaveBeenCalled();
    });
  });

  it('volver lleva el id codificado', async () => {
    mockUser.current = { id: 'u-1' };
    mockParams.id = 'c 1?x';
    mockLocationState.state = { from: 'detail' };
    try {
      render(<LeaderboardPage />);
      const volver = await screen.findByTestId('volver');
      expect(volver).toHaveAttribute('href', '/competitions/c%201%3Fx');
    } finally {
      mockParams.id = 'c-1';
      mockLocationState.state = null;
    }
  });

  it('should show public header when user is not logged in', () => {
    mockUser.current = null;
    render(<LeaderboardPage />);
    expect(screen.getByTestId('header')).toBeInTheDocument();
    expect(screen.queryByTestId('header-auth')).not.toBeInTheDocument();
  });

  it('13: sin sesión, los partidos de la Ryder no enlazan a su tarjeta', async () => {
    mockUser.current = null;
    render(<LeaderboardPage />);

    expect(await screen.findByTestId('leaderboard-view')).toHaveAttribute(
      'data-competition',
      '',
    );
  });

  it('should show authenticated header when user is logged in', () => {
    mockUser.current = { id: 'u-1', name: 'Test User' };
    render(<LeaderboardPage />);
    expect(screen.getByTestId('header-auth')).toBeInTheDocument();
    expect(screen.queryByTestId('header')).not.toBeInTheDocument();
  });

  // QA (FE #865-4): con sesión, la cabecera de la aplicación dice el título y
  // lleva la flecha en el móvil; el título y el «volver» de la página quedan
  // para el escritorio, o en el móvil saldrían dos (y dos <h1>)
  it('H1: con sesión, el título y el volver de la página solo en escritorio', async () => {
    mockUser.current = { id: 'u-1' };
    render(<LeaderboardPage />);

    const volver = await screen.findByRole('link', { name: /summary\.back/ });
    expect(volver.className.split(' ')).toEqual(
      expect.arrayContaining(['hidden', 'md:inline-flex']),
    );
    const titulo = screen.getByRole('heading', {
      level: 1,
      name: 'leaderboard.title',
    });
    expect(titulo.className.split(' ')).toEqual(
      expect.arrayContaining(['hidden', 'md:block']),
    );
  });

  // Revisor: la flecha de la cabecera sale del mapa de pantallas (la ficha), y
  // la página vuelve a la agenda de una Ryder a la que se llegó desde ella
  it('H3: con sesión, la flecha de la cabecera va adonde va el volver de la página', async () => {
    mockUser.current = { id: 'u-1' };
    mockDetalle.mockReturnValueOnce(new Promise(() => {}));
    const { unmount } = render(<LeaderboardPage />);
    // Mientras carga no se sabe: sin flecha, como el enlace de la página (CodeRabbit)
    expect(screen.getByTestId('header-auth')).toHaveAttribute(
      'data-back',
      'null',
    );
    unmount();

    render(<LeaderboardPage />);
    await screen.findByTestId('leaderboard-view');
    expect(screen.getByTestId('header-auth')).toHaveAttribute(
      'data-back',
      '/competitions/c-1/schedule',
    );
  });

  // Pasada del Kind (26 oct): con la barra inferior, la página medía la pantalla
  // entera y además el hueco de la barra: scroll en una página casi vacía
  it('H4: la página mide la pantalla menos la barra y el aviso de instalar', () => {
    mockUser.current = { id: 'u-1' };
    const { container } = render(<LeaderboardPage />);

    expect(container.firstChild.className).toContain(
      PANTALLA_MENOS_BARRA_INFERIOR,
    );
    expect(container.firstChild.className.split(' ')).not.toContain(
      'min-h-screen',
    );
  });

  it('H2: sin sesión, el título y el volver al inicio a la vista', async () => {
    render(<LeaderboardPage />);

    const volver = await screen.findByRole('link', {
      name: /leaderboard\.backToHome/,
    });
    expect(volver.className.split(' ')).not.toContain('hidden');
    expect(
      screen
        .getByRole('heading', { level: 1, name: 'leaderboard.title' })
        .className.split(' '),
    ).not.toContain('hidden');
  });

  /**
   * Un Stableford o un Medal tiene aquí su general (14 oct 2026): antes el
   * enlace llevaba al error del servidor y luego redirigía a la ficha.
   */
  describe('una competición de stroke play', () => {
    // Aunque falle una aserción: ni los temporizadores falsos ni lo que
    // contestan los mocks pasan al siguiente (`/code-review`, #863)
    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
      mockParams.id = 'c-1';
      mockSesionCargando.current = false;
      mockLocationState.state = null;
      getLeaderboardUseCase.execute.mockReset().mockResolvedValue(mockRyder);
      mockDetalle.mockReset().mockResolvedValue(null);
    });

    it('G1: con sesión y en juego, la página pinta su general (no redirige) con el nombre de la competición', async () => {
      mockUser.current = { id: 'u-1' };
      getLeaderboardUseCase.execute.mockRejectedValueOnce(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );
      mockDetalle.mockResolvedValueOnce({
        id: 'c-1',
        hasTeams: false,
        name: 'Copa de Otoño',
        status: 'IN_PROGRESS',
      });

      render(<LeaderboardPage />);

      const general = await screen.findByTestId('general-stroke-play');
      expect(general).toHaveAttribute('data-competition', 'c-1');
      expect(general).toHaveAttribute('data-user', 'u-1');
      expect(general).toHaveAttribute('data-en-juego', 'true');
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
        'leaderboard.title',
      );
      expect(screen.getByText('Copa de Otoño')).toBeInTheDocument();
      expect(screen.queryByTestId('redirige')).not.toBeInTheDocument();
      expect(
        screen.queryByText('llega con sus rondas'),
      ).not.toBeInTheDocument();
      expect(screen.queryByTestId('leaderboard-view')).not.toBeInTheDocument();
    });

    it('G2: acabada, su general sin releer en juego', async () => {
      mockUser.current = { id: 'u-1' };
      getLeaderboardUseCase.execute.mockRejectedValueOnce(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );
      mockDetalle.mockResolvedValueOnce({
        id: 'c-1',
        hasTeams: false,
        name: 'Copa',
        status: 'COMPLETED',
      });

      render(<LeaderboardPage />);

      expect(await screen.findByTestId('general-stroke-play')).toHaveAttribute(
        'data-en-juego',
        'false',
      );
    });

    it('G1b: una vez vista su general, deja de pedir el leaderboard de la Ryder cada 30 s', async () => {
      mockUser.current = { id: 'u-1' };
      vi.useFakeTimers({ shouldAdvanceTime: true });
      getLeaderboardUseCase.execute.mockRejectedValue(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );
      mockDetalle.mockResolvedValue({
        id: 'c-1',
        hasTeams: false,
        name: 'Copa',
        status: 'IN_PROGRESS',
      });
      render(<LeaderboardPage />);
      await screen.findByTestId('general-stroke-play');
      const pedidas = getLeaderboardUseCase.execute.mock.calls.length;

      await vi.advanceTimersByTimeAsync(30000);
      await vi.advanceTimersByTimeAsync(30000);

      expect(getLeaderboardUseCase.execute.mock.calls.length).toBe(pedidas);
    });

    it('G11: si la página pasa a otra competición (una Ryder) sin desmontarse, no sigue pintando la general de la anterior', async () => {
      mockUser.current = { id: 'u-1' };
      // Sin el 400 de la Ryder para la primera: ya no se pide (FE #865-6)
      mockDetalle.mockResolvedValueOnce({
        id: 'c-1',
        hasTeams: false,
        name: 'Copa',
        status: 'IN_PROGRESS',
      });
      const { rerender } = render(<LeaderboardPage />);
      await screen.findByTestId('general-stroke-play');

      mockParams.id = 'c-2';
      rerender(<LeaderboardPage />);

      expect(await screen.findByTestId('leaderboard-view')).toBeInTheDocument();
      expect(
        screen.queryByTestId('general-stroke-play'),
      ).not.toBeInTheDocument();
    });

    it('G2b (revisor): abierta antes de empezar (CLOSED), relee: al empezar el torneo se ve sin recargar', async () => {
      mockUser.current = { id: 'u-1' };
      getLeaderboardUseCase.execute.mockRejectedValueOnce(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );
      mockDetalle.mockResolvedValueOnce({
        id: 'c-1',
        hasTeams: false,
        name: 'Copa',
        status: 'CLOSED',
      });

      render(<LeaderboardPage />);

      expect(await screen.findByTestId('general-stroke-play')).toHaveAttribute(
        'data-en-juego',
        'true',
      );
    });

    it('L11 (revisor): con el doble arranque de React en desarrollo (StrictMode), una sola consulta de la ficha y se ve la general', async () => {
      mockUser.current = { id: 'u-1' };
      getLeaderboardUseCase.execute.mockRejectedValue(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );
      mockDetalle.mockResolvedValue({
        id: 'c-1',
        hasTeams: false,
        name: 'Copa',
        status: 'IN_PROGRESS',
      });

      render(
        <StrictMode>
          <LeaderboardPage />
        </StrictMode>,
      );

      expect(
        await screen.findByTestId('general-stroke-play'),
      ).toBeInTheDocument();
      expect(
        screen.queryByText('llega con sus rondas'),
      ).not.toBeInTheDocument();
      expect(mockDetalle).toHaveBeenCalledTimes(1);
    });

    it('G11b (revisor): al pasar a otra competición sin desmontar, «cargando» y nada de la anterior', async () => {
      mockUser.current = { id: 'u-1' };
      getLeaderboardUseCase.execute.mockRejectedValueOnce(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );
      mockDetalle.mockResolvedValueOnce({
        id: 'c-1',
        hasTeams: false,
        name: 'Copa',
        status: 'IN_PROGRESS',
      });
      const { rerender } = render(<LeaderboardPage />);
      await screen.findByTestId('general-stroke-play');

      getLeaderboardUseCase.execute.mockReturnValueOnce(new Promise(() => {}));
      mockParams.id = 'c-2';
      rerender(<LeaderboardPage />);

      expect(screen.getByText('loading')).toBeInTheDocument();
      expect(
        screen.queryByTestId('general-stroke-play'),
      ).not.toBeInTheDocument();
      expect(screen.queryByText('Copa')).not.toBeInTheDocument();
    });

    it('G10b (revisor): mientras carga no hay enlace de volver (aún no se sabe adónde)', () => {
      getLeaderboardUseCase.execute.mockReturnValueOnce(new Promise(() => {}));

      render(<LeaderboardPage />);

      expect(screen.queryByText(/summary.back/)).not.toBeInTheDocument();
    });

    it.each(['ACTIVE', 'CANCELLED', 'DRAFT'])(
      'G2c (/code-review): %s, no relee',
      async (status) => {
        mockUser.current = { id: 'u-1' };
        getLeaderboardUseCase.execute.mockRejectedValueOnce(
          Object.assign(new Error('llega con sus rondas'), { status: 400 }),
        );
        mockDetalle.mockResolvedValueOnce({
          id: 'c-1',
          hasTeams: false,
          name: 'Copa',
          status,
        });

        render(<LeaderboardPage />);

        expect(
          await screen.findByTestId('general-stroke-play'),
        ).toHaveAttribute('data-en-juego', 'false');
      },
    );

    it('G2d (/code-review): la ficha se vuelve a mirar cada 5 min: si el torneo acaba, deja de releer', async () => {
      mockUser.current = { id: 'u-1' };
      vi.useFakeTimers({ shouldAdvanceTime: true });
      getLeaderboardUseCase.execute.mockRejectedValue(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );
      mockDetalle
        .mockResolvedValueOnce({
          id: 'c-1',
          hasTeams: false,
          name: 'Copa',
          status: 'IN_PROGRESS',
        })
        .mockResolvedValue({
          id: 'c-1',
          hasTeams: false,
          name: 'Copa',
          status: 'COMPLETED',
        });
      render(<LeaderboardPage />);
      expect(await screen.findByTestId('general-stroke-play')).toHaveAttribute(
        'data-en-juego',
        'true',
      );

      await vi.advanceTimersByTimeAsync(4 * 60000);
      expect(mockDetalle).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(60000);

      await vi.waitFor(() =>
        expect(screen.getByTestId('general-stroke-play')).toHaveAttribute(
          'data-en-juego',
          'false',
        ),
      );
      expect(mockDetalle).toHaveBeenCalledTimes(2);
    });

    it('G2e: si la relectura de la ficha llega cuando ya se mira otra competición, no la pinta', async () => {
      mockUser.current = { id: 'u-1' };
      vi.useFakeTimers({ shouldAdvanceTime: true });
      getLeaderboardUseCase.execute.mockRejectedValueOnce(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );
      let llegaTarde;
      mockDetalle
        .mockResolvedValueOnce({
          id: 'c-1',
          hasTeams: false,
          name: 'Copa',
          status: 'IN_PROGRESS',
        })
        .mockReturnValueOnce(
          new Promise((r) => {
            llegaTarde = r;
          }),
        );
      const { rerender } = render(<LeaderboardPage />);
      await screen.findByTestId('general-stroke-play');
      await vi.advanceTimersByTimeAsync(5 * 60000);
      await vi.waitFor(() => expect(mockDetalle).toHaveBeenCalledTimes(2));

      getLeaderboardUseCase.execute.mockReturnValueOnce(new Promise(() => {}));
      mockParams.id = 'c-2';
      rerender(<LeaderboardPage />);
      await act(async () =>
        llegaTarde({
          id: 'c-1',
          hasTeams: false,
          name: 'Copa',
          status: 'IN_PROGRESS',
        }),
      );

      expect(
        screen.queryByTestId('general-stroke-play'),
      ).not.toBeInTheDocument();
      expect(screen.queryByText('Copa')).not.toBeInTheDocument();
    });

    it('G13 (/code-review): desde la ficha, con lo que ya sabe de la competición: ni el leaderboard de la Ryder ni otra consulta de la ficha', async () => {
      mockUser.current = { id: 'u-1' };
      mockLocationState.state = {
        from: 'detail',
        competicion: {
          id: 'c-1',
          hasTeams: false,
          name: 'Copa',
          status: 'IN_PROGRESS',
        },
      };

      render(<LeaderboardPage />);

      expect(await screen.findByTestId('general-stroke-play')).toHaveAttribute(
        'data-en-juego',
        'true',
      );
      expect(screen.getByText('Copa')).toBeInTheDocument();
      expect(getLeaderboardUseCase.execute).not.toHaveBeenCalled();
      expect(mockDetalle).not.toHaveBeenCalled();
    });

    it('G13b: lo que trae la ficha de OTRA competición no vale', async () => {
      mockUser.current = { id: 'u-1' };
      mockLocationState.state = {
        from: 'detail',
        competicion: {
          id: 'otra',
          hasTeams: false,
          name: 'Otra',
          status: 'IN_PROGRESS',
        },
      };

      render(<LeaderboardPage />);

      await vi.waitFor(() =>
        expect(getLeaderboardUseCase.execute).toHaveBeenCalledWith('c-1'),
      );
      expect(screen.queryByText('Otra')).not.toBeInTheDocument();
    });

    it('L12 (/code-review): mientras se sabe si hay sesión no se pide nada, y no parpadea el error', async () => {
      mockUser.current = null;
      mockSesionCargando.current = true;
      getLeaderboardUseCase.execute.mockRejectedValue(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );
      mockDetalle.mockResolvedValue({
        id: 'c-1',
        hasTeams: false,
        name: 'Copa',
        status: 'IN_PROGRESS',
      });
      const { rerender } = render(<LeaderboardPage />);
      await act(async () => {});
      expect(getLeaderboardUseCase.execute).not.toHaveBeenCalled();
      expect(screen.getByText('loading')).toBeInTheDocument();

      mockUser.current = { id: 'u-1' };
      mockSesionCargando.current = false;
      rerender(<LeaderboardPage />);

      expect(
        await screen.findByTestId('general-stroke-play'),
      ).toBeInTheDocument();
      expect(
        screen.queryByText('llega con sus rondas'),
      ).not.toBeInTheDocument();
    });

    it('L13: si se pierde la sesión (otra pestaña), la general sigue: ya la ve cualquiera (release social 3)', async () => {
      mockUser.current = { id: 'u-1' };
      getLeaderboardUseCase.execute.mockRejectedValue(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );
      mockDetalle.mockResolvedValue({
        id: 'c-1',
        hasTeams: false,
        name: 'Copa',
        status: 'IN_PROGRESS',
      });
      mockResumen.mockResolvedValue({
        id: 'c-1',
        hasTeams: false,
        name: 'Copa',
        visibility: 'PUBLIC',
        status: 'IN_PROGRESS',
      });
      const { rerender } = render(<LeaderboardPage />);
      await screen.findByTestId('general-stroke-play');

      mockUser.current = null;
      rerender(<LeaderboardPage />);

      await vi.waitFor(() => expect(mockResumen).toHaveBeenCalled());
      expect(screen.getByTestId('general-stroke-play')).toBeInTheDocument();
      expect(
        screen.queryByText('llega con sus rondas'),
      ).not.toBeInTheDocument();
    });

    it('G10: volver lleva a la ficha, venga de donde venga', async () => {
      mockUser.current = { id: 'u-1' };
      mockLocationState.state = null;
      getLeaderboardUseCase.execute.mockRejectedValueOnce(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );
      mockDetalle.mockResolvedValueOnce({
        id: 'c-1',
        hasTeams: false,
        name: 'Copa',
        status: 'IN_PROGRESS',
      });

      render(<LeaderboardPage />);
      await screen.findByTestId('general-stroke-play');

      expect(
        screen.getByText(/summary.backToCompetition/).closest('a'),
      ).toHaveAttribute('href', '/competitions/c-1');
    });

    it('L2: un 400 de una Ryder (o sin poder leer la ficha) sigue diciendo el error', async () => {
      mockUser.current = { id: 'u-1' };
      getLeaderboardUseCase.execute.mockRejectedValueOnce(
        Object.assign(new Error('otro motivo'), { status: 400 }),
      );
      mockDetalle.mockResolvedValueOnce({ id: 'c-1', hasTeams: true });
      render(<LeaderboardPage />);
      expect(await screen.findByText('otro motivo')).toBeInTheDocument();
      expect(
        screen.queryByTestId('general-stroke-play'),
      ).not.toBeInTheDocument();
    });

    it('L3: sin poder leer la ficha, el error, sin redirigir', async () => {
      mockUser.current = { id: 'u-1' };
      getLeaderboardUseCase.execute.mockRejectedValueOnce(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );
      mockDetalle.mockRejectedValueOnce(
        Object.assign(new Error('401'), { status: 401 }),
      );
      render(<LeaderboardPage />);
      expect(
        await screen.findByText('llega con sus rondas'),
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId('general-stroke-play'),
      ).not.toBeInTheDocument();
    });

    it('L4: otros fallos no piden la ficha', async () => {
      getLeaderboardUseCase.execute.mockRejectedValueOnce(
        Object.assign(new Error('caído'), { status: 500 }),
      );
      render(<LeaderboardPage />);
      // Un 500 no se enseña tal cual (re-auditoría Q-FE-06)
      expect(await screen.findByText('errors.generic')).toBeInTheDocument();
      expect(mockDetalle).not.toHaveBeenCalled();
    });

    it('L5: la ficha se pregunta una vez, no en cada refresco', async () => {
      mockUser.current = { id: 'u-1' };
      vi.useFakeTimers({ shouldAdvanceTime: true });
      getLeaderboardUseCase.execute.mockRejectedValue(
        Object.assign(new Error('otro motivo'), { status: 400 }),
      );
      mockDetalle.mockResolvedValue({ id: 'c-1', hasTeams: true });
      render(<LeaderboardPage />);
      await screen.findByText('otro motivo');

      await vi.advanceTimersByTimeAsync(30000);
      await vi.advanceTimersByTimeAsync(30000);

      expect(
        getLeaderboardUseCase.execute.mock.calls.length,
      ).toBeGreaterThanOrEqual(3);
      expect(mockDetalle).toHaveBeenCalledTimes(1);
    });

    it('L7: si la ficha no respondió (sin red), el siguiente refresco vuelve a preguntar y pinta su general (CodeRabbit, #863)', async () => {
      mockUser.current = { id: 'u-1' };
      vi.useFakeTimers({ shouldAdvanceTime: true });
      getLeaderboardUseCase.execute.mockRejectedValue(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );
      mockDetalle
        .mockRejectedValueOnce(new TypeError('sin conexión'))
        .mockResolvedValue({ id: 'c-1', hasTeams: false });
      render(<LeaderboardPage />);
      await screen.findByText('llega con sus rondas');

      await vi.advanceTimersByTimeAsync(30000);

      expect(
        await screen.findByTestId('general-stroke-play'),
      ).toBeInTheDocument();
      expect(mockDetalle).toHaveBeenCalledTimes(2);
      // Y el error de antes se va
      expect(
        screen.queryByText('llega con sus rondas'),
      ).not.toBeInTheDocument();
    });

    it('L8: si la ficha respondió con un error, no se vuelve a preguntar (una por competición)', async () => {
      mockUser.current = { id: 'u-1' };
      vi.useFakeTimers({ shouldAdvanceTime: true });
      getLeaderboardUseCase.execute.mockRejectedValue(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );
      mockDetalle.mockRejectedValue(
        Object.assign(new Error('Error del servidor'), { status: 500 }),
      );
      render(<LeaderboardPage />);
      await screen.findByText('llega con sus rondas');

      await vi.advanceTimersByTimeAsync(30000);
      await vi.advanceTimersByTimeAsync(30000);

      expect(
        getLeaderboardUseCase.execute.mock.calls.length,
      ).toBeGreaterThanOrEqual(3);
      expect(mockDetalle).toHaveBeenCalledTimes(1);
    });

    it('L9: la consulta vieja de otra competición que falla sin red no hace repreguntar a la actual', async () => {
      mockUser.current = { id: 'u-1' };
      vi.useFakeTimers({ shouldAdvanceTime: true });
      getLeaderboardUseCase.execute.mockRejectedValue(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );
      let fallaLaDeC1;
      mockDetalle
        .mockReturnValueOnce(
          new Promise((_r, rej) => {
            fallaLaDeC1 = rej;
          }),
        )
        .mockResolvedValue({ id: 'c-2', hasTeams: true });
      const { rerender } = render(<LeaderboardPage />);
      await vi.waitFor(() => expect(mockDetalle).toHaveBeenCalledWith('c-1'));

      mockParams.id = 'c-2';
      rerender(<LeaderboardPage />);
      await vi.waitFor(() => expect(mockDetalle).toHaveBeenCalledWith('c-2'));
      await act(async () => fallaLaDeC1(new TypeError('sin conexión')));
      await vi.advanceTimersByTimeAsync(30000);

      expect(mockDetalle).toHaveBeenCalledTimes(2);
    });

    it('L10: sin conexión en el dispositivo, aunque llegue un error con código, se vuelve a preguntar', async () => {
      mockUser.current = { id: 'u-1' };
      vi.useFakeTimers({ shouldAdvanceTime: true });
      vi.spyOn(globalThis.navigator, 'onLine', 'get').mockReturnValue(false);
      getLeaderboardUseCase.execute.mockRejectedValue(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );
      mockDetalle
        .mockRejectedValueOnce(
          Object.assign(new Error('Service Unavailable'), { status: 503 }),
        )
        .mockResolvedValue({ id: 'c-1', hasTeams: false });
      render(<LeaderboardPage />);
      await screen.findByText('llega con sus rondas');

      await vi.advanceTimersByTimeAsync(30000);

      expect(
        await screen.findByTestId('general-stroke-play'),
      ).toBeInTheDocument();
    });

    // QA (FE #865-6): el enlace directo a la general de un stroke play pedía
    // antes la de la Ryder, que contesta 400 (a la consola y quizá a Sentry).
    // Con sesión se mira primero la ficha, que ya se miraba una vez
    it('S1: con sesión, un stroke play no pide la clasificación de la Ryder', async () => {
      mockUser.current = { id: 'u-1' };
      getLeaderboardUseCase.execute.mockRejectedValue(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );
      mockDetalle.mockResolvedValue({
        id: 'c-1',
        hasTeams: false,
        name: 'Copa',
        status: 'IN_PROGRESS',
      });

      render(<LeaderboardPage />);

      expect(
        await screen.findByTestId('general-stroke-play'),
      ).toBeInTheDocument();
      expect(getLeaderboardUseCase.execute).not.toHaveBeenCalled();
      expect(mockDetalle).toHaveBeenCalledTimes(1);
    });

    it('S2: con sesión, una Ryder: la ficha una vez y su clasificación como siempre', async () => {
      mockUser.current = { id: 'u-1' };
      vi.useFakeTimers({ shouldAdvanceTime: true });
      mockDetalle.mockResolvedValue({ id: 'c-1', hasTeams: true });

      render(<LeaderboardPage />);
      expect(await screen.findByTestId('leaderboard-view')).toBeInTheDocument();
      await vi.advanceTimersByTimeAsync(30000);

      expect(
        getLeaderboardUseCase.execute.mock.calls.length,
      ).toBeGreaterThanOrEqual(2);
      expect(mockDetalle).toHaveBeenCalledTimes(1);
    });

    it('S3: la ficha de la competición anterior que llega tarde no pinta su general en la nueva', async () => {
      mockUser.current = { id: 'u-1' };
      let llegaLaDeC1;
      mockDetalle
        .mockReturnValueOnce(
          new Promise((r) => {
            llegaLaDeC1 = r;
          }),
        )
        .mockResolvedValue({ id: 'c-2', hasTeams: true });
      const { rerender } = render(<LeaderboardPage />);
      await vi.waitFor(() => expect(mockDetalle).toHaveBeenCalledWith('c-1'));

      mockParams.id = 'c-2';
      rerender(<LeaderboardPage />);
      expect(await screen.findByTestId('leaderboard-view')).toBeInTheDocument();
      await act(async () =>
        llegaLaDeC1({
          id: 'c-1',
          hasTeams: false,
          name: 'Copa',
          status: 'IN_PROGRESS',
        }),
      );

      expect(
        screen.queryByTestId('general-stroke-play'),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId('leaderboard-view')).toBeInTheDocument();
    });

    // CodeRabbit: una ficha que no contesta dejaba la página cargando para siempre
    it('S4: si la ficha no contesta, al vencer su plazo se pide la clasificación de la Ryder', async () => {
      mockUser.current = { id: 'u-1' };
      vi.useFakeTimers({ shouldAdvanceTime: true });
      mockDetalle
        .mockReturnValueOnce(new Promise(() => {}))
        .mockResolvedValue({ id: 'c-1', hasTeams: true });
      render(<LeaderboardPage />);
      await act(async () => {});
      expect(getLeaderboardUseCase.execute).not.toHaveBeenCalled();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(TOPE_DE_LA_FICHA_MS);
      });

      expect(await screen.findByTestId('leaderboard-view')).toBeInTheDocument();
      // Y como sin red: el siguiente refresco vuelve a preguntar
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30000);
      });
      expect(mockDetalle).toHaveBeenCalledTimes(2);
    });

    it('L6: sin sesión no pregunta por la ficha (no podría leerla)', async () => {
      mockUser.current = null;
      getLeaderboardUseCase.execute.mockRejectedValueOnce(
        Object.assign(new Error('llega con sus rondas'), { status: 400 }),
      );

      render(<LeaderboardPage />);

      expect(
        await screen.findByText('llega con sus rondas'),
      ).toBeInTheDocument();
      expect(mockDetalle).not.toHaveBeenCalled();
    });
  });

  describe('release social 2: la fila de un amigo y la privada (F5, F7)', () => {
    it('F5: con ?jugador, destaca y centra su fila en la general', async () => {
      mockUser.current = { id: 'me' };
      mockLocationState.search = '?jugador=u2';
      mockDetalle.mockResolvedValue({
        id: 'c-1',
        name: 'Copa X',
        hasTeams: false,
        status: 'COMPLETED',
      });

      render(<LeaderboardPage />);

      expect(await screen.findByTestId('general-stroke-play')).toHaveAttribute(
        'data-user',
        'u2',
      );
    });

    it('sin ?jugador, la de quien mira', async () => {
      mockUser.current = { id: 'me' };
      mockDetalle.mockResolvedValue({
        id: 'c-1',
        name: 'Copa X',
        hasTeams: false,
        status: 'COMPLETED',
      });

      render(<LeaderboardPage />);

      expect(await screen.findByTestId('general-stroke-play')).toHaveAttribute(
        'data-user',
        'me',
      );
    });

    it('F7: una Ryder privada que no puede ver lo dice, en vez del error', async () => {
      mockUser.current = { id: 'me' };
      getLeaderboardUseCase.execute.mockRejectedValueOnce(
        Object.assign(new Error('Lo jugado de una competición privada…'), {
          status: 403,
          errorCode: 'PRIVATE_COMPETITION',
        }),
      );

      render(<LeaderboardPage />);

      expect(
        await screen.findByTestId('clasificacion-privada'),
      ).toHaveTextContent('leaderboard.private');
      expect(
        screen.queryByText(/Lo jugado de una competición privada/),
      ).not.toBeInTheDocument();
    });

    it('F5: en una Ryder, ?jugador= llega a la vista de los partidos (/code-review)', async () => {
      mockUser.current = { id: 'me' };
      mockLocationState.search = '?jugador=u2';
      try {
        render(<LeaderboardPage />);

        expect(await screen.findByTestId('leaderboard-view')).toHaveAttribute(
          'data-jugador',
          'u2',
        );
      } finally {
        mockLocationState.search = '';
      }
    });

    it('F7: si la página se relanza (cambia la sesión), no vuelve a pedirla (/code-review)', async () => {
      mockUser.current = { id: 'me' };
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        getLeaderboardUseCase.execute.mockRejectedValue(
          Object.assign(new Error('x'), {
            status: 403,
            errorCode: 'PRIVATE_COMPETITION',
          }),
        );
        const { rerender } = render(<LeaderboardPage />);
        await screen.findByTestId('clasificacion-privada');
        const pedidas = getLeaderboardUseCase.execute.mock.calls.length;

        mockUser.current = null;
        rerender(<LeaderboardPage />);
        await vi.advanceTimersByTimeAsync(30000);
        await vi.advanceTimersByTimeAsync(30000);

        expect(getLeaderboardUseCase.execute.mock.calls.length).toBe(pedidas);
        expect(screen.getByTestId('clasificacion-privada')).toBeInTheDocument();
      } finally {
        vi.useRealTimers();
        getLeaderboardUseCase.execute.mockReset().mockResolvedValue(mockRyder);
      }
    });

    it('F7: privada → otra → la privada otra vez: vuelve a decirlo, no se queda cargando (CodeRabbit)', async () => {
      mockUser.current = { id: 'me' };
      const privada = Object.assign(new Error('x'), {
        status: 403,
        errorCode: 'PRIVATE_COMPETITION',
      });
      getLeaderboardUseCase.execute.mockImplementation((id) =>
        id === 'c-1' ? Promise.reject(privada) : Promise.resolve(mockRyder),
      );
      try {
        const { rerender } = render(<LeaderboardPage />);
        await screen.findByTestId('clasificacion-privada');

        mockParams.id = 'c-2';
        rerender(<LeaderboardPage />);
        await screen.findByTestId('leaderboard-view');
        mockParams.id = 'c-1';
        rerender(<LeaderboardPage />);

        expect(
          await screen.findByTestId('clasificacion-privada'),
        ).toBeInTheDocument();
      } finally {
        mockParams.id = 'c-1';
        getLeaderboardUseCase.execute.mockReset().mockResolvedValue(mockRyder);
      }
    });

    it('F7: y deja de pedirla cada 30 s (revisor)', async () => {
      mockUser.current = { id: 'me' };
      vi.useFakeTimers({ shouldAdvanceTime: true });
      try {
        getLeaderboardUseCase.execute.mockRejectedValue(
          Object.assign(new Error('x'), {
            status: 403,
            errorCode: 'PRIVATE_COMPETITION',
          }),
        );
        render(<LeaderboardPage />);
        await screen.findByTestId('clasificacion-privada');
        const pedidas = getLeaderboardUseCase.execute.mock.calls.length;

        await vi.advanceTimersByTimeAsync(30000);
        await vi.advanceTimersByTimeAsync(30000);

        expect(getLeaderboardUseCase.execute.mock.calls.length).toBe(pedidas);
      } finally {
        vi.useRealTimers();
        getLeaderboardUseCase.execute.mockReset().mockResolvedValue(mockRyder);
      }
    });
  });
});

/**
 * La clasificación por enlace, sin sesión (release social 3, 28 oct 2026): el
 * resumen público dice si es una Ryder o un stroke play, y si es privada.
 */
describe('LeaderboardPage · sin sesión (release social 3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser.current = null;
    mockLocationState.state = null;
    mockLocationState.search = '';
    // Lo que otro test dejó puesto no vale aquí
    getLeaderboardUseCase.execute.mockReset().mockResolvedValue(mockRyder);
    mockDetalle.mockReset().mockResolvedValue(null);
    mockResumen.mockReset().mockResolvedValue({
      id: 'c-1',
      name: 'Ryder',
      hasTeams: true,
      visibility: 'PUBLIC',
      status: 'IN_PROGRESS',
    });
  });

  it('un stroke play público pinta su general, sin pedir la de la Ryder', async () => {
    mockResumen.mockResolvedValue({
      id: 'c-1',
      name: 'Medal de Otoño',
      hasTeams: false,
      visibility: 'PUBLIC',
      status: 'IN_PROGRESS',
    });

    render(<LeaderboardPage />);

    expect(await screen.findByTestId('general-stroke-play')).toHaveAttribute(
      'data-en-juego',
      'true',
    );
    expect(screen.getByText('Medal de Otoño')).toBeInTheDocument();
    expect(getLeaderboardUseCase.execute).not.toHaveBeenCalled();
  });

  it('una privada dice que solo la ven quienes participan, con Iniciar sesión', async () => {
    mockResumen.mockResolvedValue({
      id: 'c-1',
      name: 'Privada',
      hasTeams: false,
      visibility: 'PRIVATE',
      status: 'IN_PROGRESS',
    });

    render(<LeaderboardPage />);

    expect(
      await screen.findByTestId('clasificacion-privada'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('iniciar-sesion')).toHaveAttribute(
      'href',
      '/login',
    );
    // Tras entrar, vuelve aquí (revisor)
    expect(screen.getByTestId('iniciar-sesion')).toHaveAttribute(
      'data-from',
      '/competitions/c-1/leaderboard',
    );
    expect(getLeaderboardUseCase.execute).not.toHaveBeenCalled();
  });

  // La ficha y la agenda piden sesión: el visitante vuelve a la portada (29 oct 2026)
  it('V1: en una Ryder pública, volver lleva al inicio', async () => {
    render(<LeaderboardPage />);

    const volver = await screen.findByRole('link', {
      name: /leaderboard\.backToHome/,
    });
    expect(volver).toHaveAttribute('href', '/');
    expect(screen.queryByText(/summary\.back/)).not.toBeInTheDocument();
  });

  it('V1: en un stroke play público, también', async () => {
    mockResumen.mockResolvedValue({
      id: 'c-1',
      name: 'Medal',
      hasTeams: false,
      visibility: 'PUBLIC',
      status: 'COMPLETED',
    });

    render(<LeaderboardPage />);

    await screen.findByTestId('general-stroke-play');
    expect(
      screen.getByRole('link', { name: /leaderboard\.backToHome/ }),
    ).toHaveAttribute('href', '/');
  });

  it('V2: en una privada, también al inicio, junto a Iniciar sesión', async () => {
    mockResumen.mockResolvedValue({
      id: 'c-1',
      name: 'Privada',
      hasTeams: false,
      visibility: 'PRIVATE',
      status: 'IN_PROGRESS',
    });

    render(<LeaderboardPage />);

    await screen.findByTestId('clasificacion-privada');
    expect(
      screen.getByRole('link', { name: /leaderboard\.backToHome/ }),
    ).toHaveAttribute('href', '/');
  });

  it('V4 (revisor): sin saber aún si hay sesión, sin volver; luego, el suyo', async () => {
    mockSesionCargando.current = true;
    mockLocationState.state = {
      from: 'detail',
      competicion: {
        id: 'c-1',
        hasTeams: false,
        name: 'Copa',
        status: 'IN_PROGRESS',
      },
    };
    try {
      const { rerender } = render(<LeaderboardPage />);

      expect(screen.getByTestId('general-stroke-play')).toBeInTheDocument();
      expect(screen.queryByTestId('volver')).not.toBeInTheDocument();

      mockSesionCargando.current = false;
      mockUser.current = { id: 'u-1' };
      rerender(<LeaderboardPage />);

      expect(
        await screen.findByRole('link', { name: /summary\.backToCompetition/ }),
      ).toHaveAttribute('href', '/competitions/c-1');
    } finally {
      mockSesionCargando.current = false;
    }
  });

  it('V4: mientras carga, sin volver', () => {
    mockResumen.mockReturnValue(new Promise(() => {}));

    render(<LeaderboardPage />);

    expect(screen.queryByTestId('volver')).not.toBeInTheDocument();
  });

  it('V4 (/code-review): la sesión resulta no haberla, y entonces vuelve al inicio', async () => {
    mockSesionCargando.current = true;
    mockLocationState.state = {
      from: 'detail',
      competicion: {
        id: 'c-1',
        hasTeams: false,
        name: 'Copa',
        status: 'IN_PROGRESS',
      },
    };
    try {
      const { rerender } = render(<LeaderboardPage />);
      expect(screen.queryByTestId('volver')).not.toBeInTheDocument();

      mockSesionCargando.current = false;
      rerender(<LeaderboardPage />);

      expect(await screen.findByTestId('volver')).toHaveAttribute('href', '/');
    } finally {
      mockSesionCargando.current = false;
    }
  });

  it('un stroke play en juego se relee con el resumen, sin la ficha: si acaba, deja de releer', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockResumen
      .mockResolvedValueOnce({
        id: 'c-1',
        name: 'Medal',
        hasTeams: false,
        visibility: 'PUBLIC',
        status: 'IN_PROGRESS',
      })
      .mockResolvedValue({
        id: 'c-1',
        name: 'Medal',
        hasTeams: false,
        visibility: 'PUBLIC',
        status: 'COMPLETED',
      });
    try {
      render(<LeaderboardPage />);
      expect(await screen.findByTestId('general-stroke-play')).toHaveAttribute(
        'data-en-juego',
        'true',
      );

      await vi.advanceTimersByTimeAsync(5 * 60000);

      await vi.waitFor(() =>
        expect(screen.getByTestId('general-stroke-play')).toHaveAttribute(
          'data-en-juego',
          'false',
        ),
      );
      expect(mockDetalle).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('una Ryder: el resumen una vez, no en cada refresco de su clasificación', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      render(<LeaderboardPage />);
      await screen.findByTestId('leaderboard-view');

      await vi.advanceTimersByTimeAsync(30000);
      await vi.advanceTimersByTimeAsync(30000);

      expect(getLeaderboardUseCase.execute).toHaveBeenCalledTimes(3);
      expect(mockResumen).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('si el resumen dice que no (4xx), sigue como antes y no lo repite en cada refresco (revisor)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    // Un 4xx: no va a cambiar en el siguiente refresco
    mockResumen.mockRejectedValue(
      Object.assign(new Error('no está'), { status: 404 }),
    );
    try {
      render(<LeaderboardPage />);
      await screen.findByTestId('leaderboard-view');

      await vi.advanceTimersByTimeAsync(60000);

      expect(getLeaderboardUseCase.execute).toHaveBeenCalledTimes(3);
      expect(mockResumen).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('una privada no se relee: ni su resumen ni su clasificación', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockResumen.mockResolvedValue({
      id: 'c-1',
      name: 'P',
      hasTeams: true,
      visibility: 'PRIVATE',
      status: 'IN_PROGRESS',
    });
    try {
      render(<LeaderboardPage />);
      await screen.findByTestId('clasificacion-privada');

      await vi.advanceTimersByTimeAsync(6 * 60000);

      expect(mockResumen).toHaveBeenCalledTimes(1);
      expect(getLeaderboardUseCase.execute).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('con sesión en una privada y se pierde: un solo aviso de privada, sin su general (revisor)', async () => {
    mockUser.current = { id: 'u-1' };
    mockDetalle.mockResolvedValue({
      id: 'c-1',
      hasTeams: false,
      name: 'Privada',
      status: 'IN_PROGRESS',
    });
    mockResumen.mockResolvedValue({
      id: 'c-1',
      hasTeams: false,
      name: 'Privada',
      visibility: 'PRIVATE',
      status: 'IN_PROGRESS',
    });
    const { rerender } = render(<LeaderboardPage />);
    await screen.findByTestId('general-stroke-play');

    mockUser.current = null;
    rerender(<LeaderboardPage />);

    expect(
      await screen.findByTestId('clasificacion-privada'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('general-stroke-play')).not.toBeInTheDocument();
  });

  it('una privada sin sesión y entra (otra pestaña): se mira con su sesión (revisor)', async () => {
    mockResumen.mockResolvedValue({
      id: 'c-1',
      hasTeams: false,
      name: 'Privada',
      visibility: 'PRIVATE',
      status: 'IN_PROGRESS',
    });
    const { rerender } = render(<LeaderboardPage />);
    await screen.findByTestId('clasificacion-privada');

    mockUser.current = { id: 'u-1' };
    mockDetalle.mockResolvedValue({
      id: 'c-1',
      hasTeams: false,
      name: 'Privada',
      status: 'IN_PROGRESS',
    });
    rerender(<LeaderboardPage />);

    expect(await screen.findByTestId('general-stroke-play')).toHaveAttribute(
      'data-user',
      'u-1',
    );
    expect(
      screen.queryByTestId('clasificacion-privada'),
    ).not.toBeInTheDocument();
  });

  it('un stroke play público: al entrar, su general se pide de nuevo, ya con mi fila (revisor)', async () => {
    mockResumen.mockResolvedValue({
      id: 'c-1',
      hasTeams: false,
      name: 'Medal',
      visibility: 'PUBLIC',
      status: 'COMPLETED',
    });
    const { rerender } = render(<LeaderboardPage />);
    await screen.findByTestId('general-stroke-play');
    // Su efecto de montaje puede ir justo después de pintarse (en el CI llegó tarde)
    await vi.waitFor(() => expect(mockMontajes).toHaveBeenCalledTimes(1));

    mockUser.current = { id: 'u-1' };
    mockDetalle.mockResolvedValue({
      id: 'c-1',
      hasTeams: false,
      name: 'Medal',
      status: 'COMPLETED',
    });
    rerender(<LeaderboardPage />);

    await vi.waitFor(() => expect(mockMontajes).toHaveBeenCalledTimes(2));
  });

  it('llegó desde la ficha (privada) y se pierde la sesión: su aviso con Iniciar sesión (code-review)', async () => {
    mockUser.current = { id: 'u-1' };
    mockLocationState.state = {
      competicion: {
        id: 'c-1',
        hasTeams: false,
        name: 'Privada',
        status: 'IN_PROGRESS',
      },
    };
    mockResumen.mockResolvedValue({
      id: 'c-1',
      hasTeams: false,
      name: 'Privada',
      visibility: 'PRIVATE',
      status: 'IN_PROGRESS',
    });
    const { rerender } = render(<LeaderboardPage />);
    expect(screen.getByTestId('general-stroke-play')).toBeInTheDocument();
    expect(mockResumen).not.toHaveBeenCalled();

    mockUser.current = null;
    rerender(<LeaderboardPage />);

    expect(await screen.findByTestId('iniciar-sesion')).toBeInTheDocument();
    expect(screen.queryByTestId('general-stroke-play')).not.toBeInTheDocument();
  });

  it('un 429 del resumen no se guarda: el siguiente refresco lo vuelve a pedir (code-review)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mockResumen
      .mockRejectedValueOnce(
        Object.assign(new Error('demasiadas'), { status: 429 }),
      )
      .mockResolvedValue({
        id: 'c-1',
        name: 'Medal',
        hasTeams: false,
        visibility: 'PUBLIC',
        status: 'IN_PROGRESS',
      });
    try {
      render(<LeaderboardPage />);
      await screen.findByTestId('leaderboard-view');

      await vi.advanceTimersByTimeAsync(30000);

      expect(
        await screen.findByTestId('general-stroke-play'),
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('privada para A con sesión; sale y entra B (otra pestaña): se mira con la de B (code-review)', async () => {
    mockUser.current = { id: 'a' };
    getLeaderboardUseCase.execute.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 403,
        errorCode: 'PRIVATE_COMPETITION',
      }),
    );
    mockResumen.mockResolvedValue({
      id: 'c-1',
      name: 'P',
      hasTeams: true,
      visibility: 'PRIVATE',
      status: 'IN_PROGRESS',
    });
    const { rerender } = render(<LeaderboardPage />);
    await screen.findByTestId('clasificacion-privada');

    mockUser.current = null;
    rerender(<LeaderboardPage />);
    getLeaderboardUseCase.execute.mockReset().mockResolvedValue(mockRyder);
    mockUser.current = { id: 'b' };
    rerender(<LeaderboardPage />);

    expect(await screen.findByTestId('leaderboard-view')).toBeInTheDocument();
    expect(
      screen.queryByTestId('clasificacion-privada'),
    ).not.toBeInTheDocument();
  });

  it('una Ryder pública pinta su clasificación', async () => {
    render(<LeaderboardPage />);

    expect(await screen.findByTestId('leaderboard-view')).toBeInTheDocument();
  });
});

/**
 * El nombre de la competición bajo el título (pasada del Kind, 30 oct 2026):
 * quien abre el enlace de una Ryder sin sesión no sabía de qué torneo era.
 *
 * | #  | Caso                                      | Se ve                     |
 * |----|-------------------------------------------|---------------------------|
 * | N1 | Ryder, sin sesión                         | El nombre bajo el título  |
 * | N2 | Ryder, con sesión                         | También                   |
 * | N3 | Mientras carga                            | Sin nombre                |
 * | N4 | Privada, sin sesión                       | Sin nombre                |
 * | N5 | Error al leer la clasificación            | Sin nombre                |
 * | N6 | Nombre vacío o nulo                       | Ni un párrafo vacío       |
 * | N7 | Otra competición sin desmontar            | Nada de la anterior       |
 * | N8 | Stroke play                               | Un solo nombre            |
 */
describe('LeaderboardPage · el nombre de la competición', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser.current = null;
    mockLocationState.state = null;
    mockLocationState.search = '';
    getLeaderboardUseCase.execute.mockReset().mockResolvedValue(mockRyder);
    mockDetalle.mockReset().mockResolvedValue(null);
    mockResumen.mockReset().mockResolvedValue({
      id: 'c-1',
      name: 'Ryder',
      hasTeams: true,
      visibility: 'PUBLIC',
      status: 'IN_PROGRESS',
    });
  });

  const conNombre = (competitionName) =>
    getLeaderboardUseCase.execute.mockResolvedValueOnce({
      ...mockRyder,
      competitionName,
    });
  const titulo = () =>
    screen.getByRole('heading', { level: 1, name: 'leaderboard.title' });
  const nombre = () => screen.queryByTestId('nombre-de-la-competicion');

  it('N1: una Ryder sin sesión dice su nombre bajo el título', async () => {
    conNombre('Copa Ryder');
    render(<LeaderboardPage />);

    await screen.findByTestId('leaderboard-view');
    expect(nombre()).toHaveTextContent('Copa Ryder');
    expect(titulo().className.split(' ')).toContain('mb-1');
  });

  it('N2: con sesión, también', async () => {
    mockUser.current = { id: 'u-1' };
    conNombre('Copa Ryder');
    render(<LeaderboardPage />);

    await screen.findByTestId('leaderboard-view');
    expect(nombre()).toHaveTextContent('Copa Ryder');
  });

  it('N3: mientras carga, sin nombre', async () => {
    getLeaderboardUseCase.execute.mockReturnValueOnce(new Promise(() => {}));
    render(<LeaderboardPage />);

    // Ya contestó el resumen y se espera a la clasificación
    await vi.waitFor(() =>
      expect(getLeaderboardUseCase.execute).toHaveBeenCalled(),
    );
    expect(screen.getByText('loading')).toBeInTheDocument();
    expect(nombre()).not.toBeInTheDocument();
  });

  it('N9: un nombre sin espacios no ensancha la página en el móvil', async () => {
    conNombre('AmigosDeLaSierra2026Invierno');
    render(<LeaderboardPage />);

    await screen.findByTestId('leaderboard-view');
    expect(nombre().className.split(' ')).toContain('break-words');
  });

  it('N4: una privada sin sesión no dice su nombre', async () => {
    mockResumen.mockResolvedValue({
      id: 'c-1',
      name: 'Privada',
      hasTeams: true,
      visibility: 'PRIVATE',
      status: 'IN_PROGRESS',
    });
    render(<LeaderboardPage />);

    await screen.findByTestId('clasificacion-privada');
    expect(nombre()).not.toBeInTheDocument();
    expect(screen.queryByText('Privada')).not.toBeInTheDocument();
  });

  it('N4b: si con ella pintada se pierde la sesión y es privada, el nombre se va', async () => {
    mockUser.current = { id: 'u-1' };
    conNombre('Copa Ryder');
    const { rerender } = render(<LeaderboardPage />);
    await screen.findByText('Copa Ryder');

    mockResumen.mockResolvedValue({
      id: 'c-1',
      name: 'Copa Ryder',
      hasTeams: true,
      visibility: 'PRIVATE',
      status: 'IN_PROGRESS',
    });
    mockUser.current = null;
    rerender(<LeaderboardPage />);

    await screen.findByTestId('clasificacion-privada');
    expect(nombre()).not.toBeInTheDocument();
  });

  it('N5: con un error al leerla, sin nombre', async () => {
    getLeaderboardUseCase.execute.mockRejectedValueOnce(
      Object.assign(new Error('caída'), { status: 500 }),
    );
    render(<LeaderboardPage />);

    await screen.findByText('errors.generic');
    expect(nombre()).not.toBeInTheDocument();
    expect(titulo().className.split(' ')).toContain('mb-6');
  });

  it('N5b: si falla un refresco con ella ya pintada, el nombre se va con ella', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      conNombre('Copa Ryder');
      render(<LeaderboardPage />);
      await screen.findByText('Copa Ryder');

      getLeaderboardUseCase.execute.mockRejectedValueOnce(
        Object.assign(new Error('caída'), { status: 500 }),
      );
      await act(async () => {
        await vi.advanceTimersByTimeAsync(30000);
      });

      expect(screen.getByText('errors.generic')).toBeInTheDocument();
      expect(nombre()).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([[null], ['']])(
    'N6: con el nombre %j, ni un párrafo vacío',
    async (vacio) => {
      conNombre(vacio);
      render(<LeaderboardPage />);

      await screen.findByTestId('leaderboard-view');
      expect(nombre()).not.toBeInTheDocument();
      expect(titulo().className.split(' ')).toContain('mb-6');
    },
  );

  it('N7: al pasar a otra competición sin desmontar, no queda el nombre de la anterior', async () => {
    conNombre('Copa Ryder');
    const { rerender } = render(<LeaderboardPage />);
    await screen.findByText('Copa Ryder');

    getLeaderboardUseCase.execute.mockReturnValueOnce(new Promise(() => {}));
    mockResumen.mockResolvedValue({
      id: 'c-2',
      name: 'Otra',
      hasTeams: true,
      visibility: 'PUBLIC',
      status: 'IN_PROGRESS',
    });
    mockParams.id = 'c-2';
    try {
      rerender(<LeaderboardPage />);

      expect(screen.getByText('loading')).toBeInTheDocument();
      expect(screen.queryByText('Copa Ryder')).not.toBeInTheDocument();
    } finally {
      mockParams.id = 'c-1';
    }
  });

  it('N8: un stroke play dice su nombre una sola vez', async () => {
    mockResumen.mockResolvedValue({
      id: 'c-1',
      name: 'Copa',
      hasTeams: false,
      visibility: 'PUBLIC',
      status: 'COMPLETED',
    });
    render(<LeaderboardPage />);

    await screen.findByTestId('general-stroke-play');
    expect(nombre()).toHaveTextContent('Copa');
    expect(screen.getAllByText('Copa')).toHaveLength(1);
    expect(titulo().className.split(' ')).toContain('mb-1');
  });
});

describe('LeaderboardPage · compartir (ADR-069)', () => {
  const resumen = (hasTeams, status = 'IN_PROGRESS') => ({
    id: 'c-1',
    name: 'Torneo',
    hasTeams,
    tournamentType: hasTeams ? 'RYDER_CUP' : 'STABLEFORD',
    visibility: 'PUBLIC',
    status,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockDetalle.mockReset().mockResolvedValue(null);
    mockUser.current = null;
    mockLocationState.state = null;
    mockLocationState.search = '';
  });

  it.each([
    ['con sesión y en juego', { id: 'u-1' }, 'IN_PROGRESS', 'true'],
    ['con sesión y terminado', { id: 'u-1' }, 'COMPLETED', 'true'],
    ['con sesión y sin empezar', { id: 'u-1' }, 'CLOSED', 'false'],
    ['sin sesión', null, 'IN_PROGRESS', 'false'],
  ])('la general de stroke play, %s: %s', async (_, user, status, sale) => {
    mockUser.current = user;
    // Con sesión, la general sale de la ficha; sin ella, del resumen
    mockDetalle
      .mockReset()
      .mockResolvedValue(user ? resumen(false, status) : null);
    mockResumen.mockReset().mockResolvedValue(resumen(false, status));
    render(<LeaderboardPage />);
    expect(await screen.findByTestId('general-stroke-play')).toHaveAttribute(
      'data-compartir',
      sale,
    );
  });

  it.each([
    ['con sesión', { id: 'u-1' }, 'true'],
    ['sin sesión', null, 'false'],
  ])('la de una Ryder, %s: %s', async (_, user, sale) => {
    mockUser.current = user;
    mockResumen.mockReset().mockResolvedValue(resumen(true));
    render(<LeaderboardPage />);
    expect(await screen.findByTestId('leaderboard-view')).toHaveAttribute(
      'data-compartir',
      sale,
    );
  });
});
