import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';

/**
 * El hueco al final de la página, para que lo fijo abajo no tape lo último
 * (QA, FE #865-8 y #865-13).
 *
 *   caso | qué                                            | hueco
 *   -----|------------------------------------------------|---------------------------------
 *   E1   | con la barra inferior                          | 4rem: lo que mide la barra, ya sin
 *        |                                                | el botón redondo de «Partida»
 *   E2   | con la barra y el aviso de instalar            | además, el alto del aviso
 *   E3   | sin barra (sin sesión, o en escritorio)        | el alto del aviso, que va al borde
 *   E5   | completando el perfil (paso de entrada)        | sin barra: tapaba «Omitir por
 *        |                                                | ahora» (26 nov 2026)
 */
const sesion = vi.hoisted(() => ({ usuario: { id: 'u-1' } }));

vi.mock('./hooks/useLogout', () => ({
  useLogout: () => ({ logout: vi.fn() }),
}));
vi.mock('./hooks/useAuth', () => ({
  getUserData: vi.fn(async () => sesion.usuario),
  useAuth: () => ({ user: sesion.usuario, loading: false }),
}));
vi.mock('./hooks/useAuthContext', () => ({
  useAuthContext: () => ({ clearAuth: vi.fn() }),
}));
vi.mock('./hooks/useTerminosPendientes', () => ({
  useTerminosPendientes: () => false,
}));
vi.mock('./hooks/useVaciadoDeLaCola', () => ({ useVaciadoDeLaCola: () => {} }));
vi.mock('./hooks/useEnvioDeMuestras', () => ({ useEnvioDeMuestras: () => {} }));
vi.mock('./hooks/useDeviceRevocationMonitor', () => ({
  useDeviceRevocationMonitor: () => {},
}));
vi.mock('./hooks/useProactiveTokenRefresh', () => ({ default: () => {} }));
vi.mock('./hooks/useCortinaDeArranque', () => ({
  useCortinaDeArranque: () => {},
}));
vi.mock('./hooks/useVolverArriba', () => ({ useVolverArriba: () => {} }));
vi.mock('./utils/sentryHelpers', () => ({ setUserContext: () => {} }));
vi.mock('./components/ui/InstallBanner', () => ({ default: () => null }));
vi.mock('./components/ui/AvisoSinConexion', () => ({ default: () => null }));
vi.mock('./components/layout/BottomNav', () => ({
  default: () => <nav>barra inferior</nav>,
}));
vi.mock('./components/auth/ProtectedRoute', () => ({
  default: ({ children }) => children,
}));
vi.mock('./pages/Dashboard', () => ({ default: () => <p>panel</p> }));
vi.mock('./pages/CompleteProfile', () => ({
  default: () => <p>completando el perfil</p>,
}));
vi.mock('./pages/quick_match/QuickMatchScoringPage', () => ({
  default: () => <p>anotando</p>,
}));
vi.mock('./pages/public/LeaderboardPage', () => ({
  default: () => <p>clasificacion</p>,
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k, i18n: { language: 'es' } }),
}));
vi.mock('@sentry/react', async (original) => ({
  ...(await original()),
  withProfiler: (c) => c,
}));

const App = (await import('./App')).default;

describe('App · el hueco del final', () => {
  beforeEach(() => {
    window.matchMedia = () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    });
  });

  afterEach(() => {
    delete window.matchMedia;
    window.history.pushState({}, '', '/');
  });

  it('E1: con la barra inferior, cuenta con el botón «Partida», que sobresale', async () => {
    sesion.usuario = { id: 'u-1' };
    window.history.pushState({}, '', '/dashboard');
    render(<App />);

    await screen.findByText('barra inferior');
    const hueco = screen.getByTestId('hueco-barra-inferior');
    expect(hueco.className).toMatch(
      /h-\[calc\(4rem\+env\(safe-area-inset-bottom\)/,
    );
    expect(hueco.className.split(' ')).toContain('md:hidden');
  });

  it('E2: con la barra, el hueco del móvil cuenta también el aviso de instalar', async () => {
    sesion.usuario = { id: 'u-1' };
    window.history.pushState({}, '', '/dashboard');
    render(<App />);

    await screen.findByText('barra inferior');
    expect(screen.getByTestId('hueco-barra-inferior').className).toContain(
      'h-[calc(4rem+env(safe-area-inset-bottom)+var(--alto-aviso-instalar,0px))]',
    );
    // En el escritorio no hay barra: el del aviso va aparte
    const delAviso = screen.getByTestId('hueco-aviso-instalar');
    expect(delAviso.className.split(' ')).toEqual(
      expect.arrayContaining([
        'hidden',
        'md:block',
        'h-[var(--alto-aviso-instalar,0px)]',
      ]),
    );
  });

  it('E2b: los dos huecos dicen lo que tapa por abajo, para centrar mi fila (CodeRabbit)', async () => {
    sesion.usuario = { id: 'u-1' };
    window.history.pushState({}, '', '/dashboard');
    render(<App />);

    await screen.findByText('barra inferior');
    expect(screen.getByTestId('hueco-barra-inferior')).toHaveAttribute(
      'data-tapa-abajo',
    );
    expect(screen.getByTestId('hueco-aviso-instalar')).toHaveAttribute(
      'data-tapa-abajo',
    );
  });

  it('E3: sin barra, el hueco del aviso en todos los anchos', async () => {
    sesion.usuario = null;
    window.history.pushState({}, '', '/esto-no-existe');
    render(<App />);

    await screen.findByRole('heading', { level: 1, name: 'notFound.title' });
    expect(screen.queryByTestId('hueco-barra-inferior')).toBeNull();
    const delAviso = screen.getByTestId('hueco-aviso-instalar');
    expect(delAviso.className.split(' ')).toContain(
      'h-[var(--alto-aviso-instalar,0px)]',
    );
    expect(delAviso.className.split(' ')).not.toContain('hidden');
  });

  // Revisor: la anotación es inmersiva y no tiene barra; el aviso no se le suma
  // Revisión del 8 dic 2026: la anotación como la empareja el router, también
  // con barra final o en mayúsculas (antes salía la barra inferior encima)
  it.each([
    '/quick-matches/q1/scoring',
    '/quick-matches/q1/scoring/',
    '/Quick-Matches/q1/SCORING',
  ])('E4: anotando (%s), ni hueco de barra ni del aviso', async (ruta) => {
    sesion.usuario = { id: 'u-1' };
    window.history.pushState({}, '', ruta);
    render(<App />);

    await screen.findByText('anotando');
    expect(screen.queryByTestId('hueco-barra-inferior')).toBeNull();
    expect(screen.queryByTestId('hueco-aviso-instalar')).toBeNull();
  });

  it.each(['/auth/complete-profile', '/auth/complete-profile/'])(
    'E5: completando el perfil (%s), sin barra inferior ni su hueco',
    async (ruta) => {
      // Es un paso de entrada, como el login: la barra tapaba «Omitir por ahora»
      sesion.usuario = { id: 'u-1' };
      window.history.pushState({}, '', ruta);
      render(<App />);

      await screen.findByText('completando el perfil');
      // Con la sesión ya resuelta: sin ella la barra tampoco saldría, y el
      // caso pasaría sin probar nada (CodeRabbit, PR #1271)
      const { getUserData } = await import('./hooks/useAuth');
      await waitFor(() => expect(getUserData).toHaveBeenCalled());
      await act(async () => {
        await getUserData.mock.results.at(-1).value;
      });
      expect(screen.queryByText('barra inferior')).toBeNull();
      expect(screen.queryByTestId('hueco-barra-inferior')).toBeNull();
    },
  );
});
