import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  waitFor,
  cleanup,
  fireEvent,
} from '@testing-library/react';

/**
 * «Confirma tu ficha federativa» en Inicio (23 dic 2026): el panel le pasa a la
 * tarjeta lo que dice el usuario de la sesión y abre «¿Eres tú?».
 *
 *   I1 el usuario la tiene pendiente / no / no lo dice | la tarjeta recibe true / false / null
 *   I2 pulsar la fila                                  | se abre «¿Eres tú?»; al confirmar se cierra y se relee
 *   I3 «No estoy federado»                             | se guarda y se relee el usuario
 *   I4 sin confirmar (sin red)                         | la tarjeta recibe null y pulsar no abre ni manda nada
 *   I5 «Revisar mi nombre»                             | a los datos del perfil
 *   I6 el refresco pendiente dice que el aviso cambió  | se relee la sesión
 *   I7 el modal del hándicap                           | sabe releer el usuario y a dónde ir a corregir el nombre
 */

const refresco = vi.fn();
const declara = vi.fn();
vi.mock('../composition', () => ({
  listUserCompetitionsUseCase: { execute: () => Promise.resolve([]) },
  getPlayerStatsUseCase: { execute: () => Promise.resolve(null) },
  getRecentMatchesUseCase: { execute: () => Promise.resolve([]) },
  getUpcomingMatchesUseCase: {
    executeWithCompleteness: () =>
      Promise.resolve({ matches: [], complete: true }),
  },
  getScoringViewUseCase: { execute: () => new Promise(() => {}) },
  refreshOwnHandicapUseCase: { execute: (...args) => refresco(...args) },
  declareNotFederatedUseCase: { execute: (...args) => declara(...args) },
}));

const consultaSesion = vi.fn();
vi.mock('../services/sesionCompartida', async () => ({
  ...(await vi.importActual('../services/sesionCompartida')),
  consultaLaSesion: (...args) => consultaSesion(...args),
}));

const recargarUsuario = vi.fn();
const usuarioCon = (extra) => ({
  id: 'u-1',
  first_name: 'Lucas',
  email: 'lucas@example.com',
  country_code: 'ES',
  handicap: 12.4,
  ...extra,
});
// Un objeto constante por test: los efectos del panel dependen de `user`
let sesion;
vi.mock('../hooks/useAuth', () => ({ useAuth: () => sesion }));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave) => clave,
    i18n: { language: 'es' },
    ready: true,
  }),
}));

const navega = vi.fn();
vi.mock('react-router', () => ({
  useNavigate: () => navega,
  useLocation: () => ({ pathname: '/dashboard' }),
  Navigate: () => null,
}));

vi.mock('framer-motion', () => {
  const Caja = ({ children }) => <div>{children}</div>;
  return { motion: new Proxy({}, { get: () => Caja }) };
});

vi.mock('../hooks/useEntryMotion', () => ({
  useEntryMotion: () => ({ animateEntry: false }),
}));

const mockToast = { success: vi.fn(), error: vi.fn() };
vi.mock('../utils/toast', () => ({ default: mockToast }));

const mockModalHandicap = vi.fn();
vi.doMock('../components/profile/HandicapRequestModal', () => ({
  default: (props) => {
    mockModalHandicap(props);
    return null;
  },
}));

vi.doMock('../components/profile/FichaFederativaModal', () => ({
  default: ({
    isOpen,
    onConfirmada,
    onClose,
    alRevisarElNombre,
    alNoEstarFederado,
    enviandoNoFederado,
  }) =>
    isOpen ? (
      <div data-testid="eres-tu" data-enviando={String(enviandoNoFederado)}>
        <button type="button" onClick={alNoEstarFederado}>
          no estoy federado
        </button>
        <button type="button" onClick={onConfirmada}>
          soy yo
        </button>
        <button type="button" onClick={onClose}>
          cerrar
        </button>
        <button type="button" onClick={alRevisarElNombre}>
          revisar
        </button>
      </div>
    ) : null,
}));

vi.doMock('../components/dashboard/PendingActionsCard', () => ({
  default: ({
    handicapPending,
    fichaPendiente,
    onFichaAction,
    ...lo_demas
  }) => (
    <div
      data-testid="tarjeta"
      data-ficha={String(fichaPendiente)}
      data-handicap={String(handicapPending)}
      data-de-mas={Object.keys(lo_demas)
        .filter((k) => /federa/i.test(k))
        .join(',')}
    >
      <button type="button" onClick={onFichaAction}>
        confirma tu ficha
      </button>
    </div>
  ),
}));

for (const ruta of [
  '../components/layout/HeaderAuth',
  '../components/ui/Avatar',
  '../components/EmailVerificationBanner',
  '../components/dashboard/PlayerStatsCards',
  '../components/dashboard/NextMatchBanner',
  '../components/dashboard/RecentMatches',
  '../components/quick_match/CreateQuickMatchModal',
  '../components/ui/FullScreenLoader',
]) {
  vi.doMock(ruta, () => ({ default: () => null }));
}

const guardado = {};
vi.stubGlobal('localStorage', {
  getItem: (clave) => guardado[clave] ?? null,
  setItem: (clave, valor) => {
    guardado[clave] = String(valor);
  },
  removeItem: (clave) => {
    delete guardado[clave];
  },
  clear: () => {
    for (const clave of Object.keys(guardado)) delete guardado[clave];
  },
});

const Dashboard = (await import('./Dashboard')).default;
const { reiniciaElRefrescoDeHandicap } =
  await import('../services/refrescoDeHandicap');
const { RECORDATORIO_HANDICAP } =
  await import('../services/refrescoDeHandicapApuntes');

const entra = (extra, resto = {}) => {
  sesion = {
    user: usuarioCon(extra),
    loading: false,
    refetch: (...args) => recargarUsuario(...args),
    ...resto,
  };
  render(<Dashboard />);
  return screen.findByTestId('tarjeta');
};

describe('Dashboard · confirma tu ficha federativa', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    reiniciaElRefrescoDeHandicap();
    recargarUsuario.mockResolvedValue(undefined);
    declara.mockResolvedValue({});
  });

  afterEach(cleanup);

  it.each([
    [{ rfeg_record_pending: true }, 'true'],
    [{ rfeg_record_pending: false }, 'false'],
    // Sin el campo no se sabe (la copia del dispositivo no lo guarda)
    [{}, 'null'],
  ])('I1: con %j la tarjeta recibe %s', async (extra, esperado) => {
    expect(await entra(extra)).toHaveAttribute('data-ficha', esperado);
  });

  it('I2: pulsar la fila abre «¿Eres tú?»; al confirmar se cierra y se relee el usuario', async () => {
    await entra({ rfeg_record_pending: true });
    expect(screen.queryByTestId('eres-tu')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('confirma tu ficha'));
    expect(screen.getByTestId('eres-tu')).toBeInTheDocument();
    expect(recargarUsuario).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('soy yo'));

    await waitFor(() => expect(recargarUsuario).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('eres-tu')).not.toBeInTheDocument();
  });

  it('I2c: al confirmar, el «Ahora no» de antes deja de pedir el hándicap', async () => {
    localStorage.setItem(RECORDATORIO_HANDICAP, 'true');
    const tarjeta = await entra({ rfeg_record_pending: true });
    expect(tarjeta).toHaveAttribute('data-handicap', 'true');
    fireEvent.click(screen.getByText('confirma tu ficha'));

    fireEvent.click(screen.getByText('soy yo'));

    await waitFor(() => expect(recargarUsuario).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('tarjeta')).toHaveAttribute(
      'data-handicap',
      'false',
    );
    expect(localStorage.getItem(RECORDATORIO_HANDICAP)).toBeNull();
  });

  it('I2b: cerrarlo sin confirmar no relee nada', async () => {
    await entra({ rfeg_record_pending: true });
    fireEvent.click(screen.getByText('confirma tu ficha'));

    fireEvent.click(screen.getByText('cerrar'));

    expect(screen.queryByTestId('eres-tu')).not.toBeInTheDocument();
    expect(recargarUsuario).not.toHaveBeenCalled();
  });

  it('I3: «No estoy federado», dentro de «¿Eres tú?»: lo guarda, relee el usuario y el diálogo se cierra', async () => {
    const tarjeta = await entra({ rfeg_record_pending: true });
    // La tarjeta de Inicio ya no lleva nada de «No estoy federado»
    expect(tarjeta).toHaveAttribute('data-de-mas', '');
    expect(screen.queryByText('no estoy federado')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('confirma tu ficha'));
    expect(screen.getByTestId('eres-tu')).toHaveAttribute(
      'data-enviando',
      'false',
    );
    fireEvent.click(screen.getByText('no estoy federado'));

    await waitFor(() => expect(recargarUsuario).toHaveBeenCalledTimes(1));
    expect(declara).toHaveBeenCalledTimes(1);
    expect(mockToast.error).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByTestId('eres-tu')).not.toBeInTheDocument(),
    );
  });

  it('I4: sin confirmar (sin red) la tarjeta recibe null, y pulsar ni abre ni manda nada', async () => {
    const tarjeta = await entra(
      { rfeg_record_pending: true },
      { sinConfirmar: true },
    );
    expect(tarjeta).toHaveAttribute('data-ficha', 'null');

    fireEvent.click(screen.getByText('confirma tu ficha'));

    expect(screen.queryByTestId('eres-tu')).not.toBeInTheDocument();
    expect(declara).not.toHaveBeenCalled();
    expect(mockToast.error).toHaveBeenCalledTimes(1);
  });

  it('I4b: con el diálogo abierto, si la sesión deja de estar confirmada, «No estoy federado» tampoco manda nada', async () => {
    sesion = {
      user: usuarioCon({ rfeg_record_pending: true }),
      loading: false,
      refetch: (...args) => recargarUsuario(...args),
    };
    const { rerender } = render(<Dashboard />);
    await screen.findByTestId('tarjeta');
    fireEvent.click(screen.getByText('confirma tu ficha'));
    expect(screen.getByTestId('eres-tu')).toBeInTheDocument();

    sesion = { ...sesion, sinConfirmar: true };
    rerender(<Dashboard />);
    fireEvent.click(screen.getByText('no estoy federado'));

    expect(declara).not.toHaveBeenCalled();
    expect(mockToast.error).toHaveBeenCalledTimes(1);
  });

  it('I5: «Revisar mi nombre» lleva a los datos del perfil', async () => {
    await entra({ rfeg_record_pending: true });
    fireEvent.click(screen.getByText('confirma tu ficha'));

    fireEvent.click(screen.getByText('revisar'));

    expect(navega).toHaveBeenCalledWith('/profile/edit?seccion=datos');
  });

  it.each([
    ['no la tenía pendiente y ahora sí', false, true],
    ['la tenía pendiente y ya no', true, false],
  ])(
    'I6: el refresco pendiente dice que el aviso cambió (%s): se relee la sesión',
    async (_caso, antes, ahora) => {
      localStorage.setItem('refrescar_handicap', 'true');
      refresco.mockResolvedValue({
        needsHandicap: false,
        handicap: 12.4,
        rfegRecordPending: ahora,
      });

      await entra({ rfeg_record_pending: antes });

      await waitFor(() =>
        expect(consultaSesion).toHaveBeenCalledWith({ forzar: true }),
      );
      expect(consultaSesion).toHaveBeenCalledTimes(1);
    },
  );

  it('I6b: si el aviso sigue igual y el hándicap también, la sesión no se relee', async () => {
    localStorage.setItem('refrescar_handicap', 'true');
    refresco.mockResolvedValue({
      needsHandicap: false,
      handicap: 12.4,
      rfegRecordPending: true,
    });

    await entra({ rfeg_record_pending: true });

    await waitFor(() => expect(refresco).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(localStorage.getItem('refrescar_handicap')).toBeNull(),
    );
    expect(consultaSesion).not.toHaveBeenCalled();
  });

  it('I7: el modal del hándicap sabe releer el usuario y a dónde ir a corregir el nombre', async () => {
    await entra({ rfeg_record_pending: true });

    const props = mockModalHandicap.mock.lastCall[0];
    props.onNoEncontrado();
    expect(recargarUsuario).toHaveBeenCalledTimes(1);
    props.alRevisarElNombre();
    expect(navega).toHaveBeenCalledWith('/profile/edit?seccion=datos');
  });
});
