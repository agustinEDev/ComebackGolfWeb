import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  getCapturedInstallPrompt,
  olvidaElAvisoCapturado,
  onInstallPromptCaptured,
} from './utils/installPromptCapture';
import {
  detectStandalone,
  esDispositivoIOS,
  esLaAppDeLasTiendas,
} from './utils/standalone';

/**
 * La página de instalar, `/app`, en la aplicación:
 *
 *   caso | qué                                              | esperado
 *   -----|--------------------------------------------------|-------------------------
 *   P1   | `/app` y `/app/`, sin sesión                     | la página, sin el aviso de
 *        |                                                  | instalar de abajo (R5)
 *   P2   | lo que le pasa App.jsx (para no sacarlo del      | cada pieza, la suya: la
 *        | arranque a ficheros propios)                     | captura y la detección
 */
const recibido = vi.hoisted(() => ({ delArranque: null }));
vi.mock('./pages/public/InstallPage', () => ({
  default: ({ delArranque }) => {
    recibido.delArranque = delArranque;
    return <p>la página de instalar</p>;
  },
}));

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

describe('App · la página de instalar', () => {
  beforeEach(() => {
    sesion.usuario = null;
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

  it.each(['/app', '/app/'])(
    'P1: en %s, la página y sin el aviso de abajo',
    async (ruta) => {
      window.history.pushState({}, '', ruta);
      render(<App />);
      await screen.findByText('la página de instalar');
      expect(screen.queryByText(/aviso de instalar/)).not.toBeInTheDocument();
    },
  );

  it('P2: le pasa la captura del aviso y la detección de verdad', async () => {
    window.history.pushState({}, '', '/app');
    render(<App />);
    await screen.findByText('la página de instalar');
    expect(recibido.delArranque).toEqual({
      avisoCapturado: getCapturedInstallPrompt,
      alAviso: onInstallPromptCaptured,
      olvidaElAviso: olvidaElAvisoCapturado,
      enLaApp: esLaAppDeLasTiendas,
      esIOS: esDispositivoIOS,
      instalada: detectStandalone,
    });
  });
});
