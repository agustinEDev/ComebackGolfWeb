import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';

/**
 * El aviso de abajo sabe si la página ya ofrece sus tiendas: lo compartido (`/c/`)
 * y el enlace de invitación (`/i/`, con el banner de Safari y Google Play). Él decide
 * si sobra (la App Store en iPhone; Play, si está publicada): lo vio Agustín en su
 * iPhone (17 dic 2026). En Android y en el ordenador, «Instalar» la web se queda.
 *
 *   caso | dónde            | al aviso
 *   -----|------------------|---------------------------------
 *   A1   | /c/<ref>         | que la página ofrece sus tiendas
 *   A2   | /i/<token>       | que la página ofrece sus tiendas
 *   A3   | /dashboard       | nada (como siempre)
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
vi.mock('./components/ui/InstallBanner', () => ({
  default: ({ laPaginaOfreceSusTiendas }) => (
    <p>
      aviso de instalar
      {laPaginaOfreceSusTiendas ? ' (la página ya ofrece sus tiendas)' : ''}
    </p>
  ),
}));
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

vi.mock('./pages/public/SharePage', () => ({
  default: () => <p>lo compartido</p>,
}));
vi.mock('./pages/public/InviteLinkPage', () => ({
  default: () => <p>el enlace</p>,
}));

const App = (await import('./App')).default;

describe('App · el aviso de instalar donde ya hay tiendas', () => {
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

  it.each([
    ['A1', '/c/AbCdEfGhIjKlMnOpQrStUvWxYz012-_9', 'lo compartido'],
    ['A2', '/i/AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_', 'el enlace'],
  ])('%s: en %s, se lo dice al aviso', async (_, ruta, pagina) => {
    sesion.usuario = null;
    window.history.pushState({}, '', ruta);
    render(<App />);
    await screen.findByText(pagina);
    expect(
      screen.getByText('aviso de instalar (la página ya ofrece sus tiendas)'),
    ).toBeInTheDocument();
  });

  it('A3: en el resto, con el aviso', async () => {
    sesion.usuario = { id: 'u-1' };
    window.history.pushState({}, '', '/dashboard');
    render(<App />);
    await screen.findByText('panel');
    expect(screen.getByText('aviso de instalar')).toBeInTheDocument();
    expect(screen.queryByText(/ofrece sus tiendas/)).not.toBeInTheDocument();
  });
});
