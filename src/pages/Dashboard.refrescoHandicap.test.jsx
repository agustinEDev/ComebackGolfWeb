import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  waitFor,
  act,
  cleanup,
  fireEvent,
} from '@testing-library/react';

/**
 * El refresco del hándicap al entrar, en segundo plano (FE #677).
 *
 * El login lo hacía antes de contestar y esperaba a la RFEG: hasta 20 s, y el
 * 21 sep un minuto (BE #340). Ahora el login lo LANZA sin esperarlo, y
 * el panel solo abre el modal cuando el resultado lo pide, o lo relanza si el
 * apunte sigue puesto. Aquí va con el módulo de verdad, solo con la API falsa.
 */

const refresco = vi.fn();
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
}));

const consultaSesion = vi.fn();
vi.mock('../services/sesionCompartida', async () => ({
  ...(await vi.importActual('../services/sesionCompartida')),
  consultaLaSesion: (...args) => consultaSesion(...args),
}));

const recargarUsuario = vi.fn();
// Objeto CONSTANTE: los efectos del panel dependen de `user`, y uno nuevo en
// cada render los relanzaría sin parar
const sesion = {
  user: {
    id: 'u-1',
    first_name: 'Ana',
    email: 'a@b.c',
    country_code: 'ES',
    handicap: 12.4,
  },
  loading: false,
  refetch: (...args) => recargarUsuario(...args),
};
vi.mock('../hooks/useAuth', () => ({ useAuth: () => sesion }));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave) => clave,
    i18n: { language: 'es' },
    ready: true,
  }),
}));

vi.mock('react-router', () => ({
  useNavigate: () => () => {},
  useLocation: () => ({ pathname: '/dashboard' }),
  Navigate: () => null,
}));

// Un componente ESTABLE por etiqueta: si cada acceso devolviera uno nuevo, React
// lo tomaría por otro tipo y remontaría el panel entero en cada render, dejando
// desconectado lo que el test acaba de encontrar
vi.mock('framer-motion', () => {
  const Caja = ({ children }) => <div>{children}</div>;
  return { motion: new Proxy({}, { get: () => Caja }) };
});

vi.mock('../hooks/useEntryMotion', () => ({
  useEntryMotion: () => ({ animateEntry: false }),
}));

// Deja rastro de con qué se abre: lo que se mira es el motivo
vi.doMock('../components/profile/HandicapRequestModal', () => ({
  default: ({ isOpen, handicapActual }) =>
    isOpen ? (
      <div
        data-testid="modal-handicap"
        data-handicap={String(handicapActual)}
      />
    ) : null,
}));

// Deja rastro del recordatorio y un botón para abrir el modal desde él
vi.doMock('../components/dashboard/PendingActionsCard', () => ({
  default: ({ handicapPending, onHandicapAction, onHandicapLater }) => (
    <div data-testid="recordatorio" data-pendiente={String(handicapPending)}>
      <button type="button" onClick={onHandicapAction}>
        configurar
      </button>
      <button type="button" onClick={onHandicapLater}>
        mas tarde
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
const { RECORDATORIO_HANDICAP } =
  await import('../services/refrescoDeHandicapApuntes');
const { reiniciaElRefrescoDeHandicap } =
  await import('../services/refrescoDeHandicap');

const panelPintado = () => screen.findByText('quickActions.title');

describe('Dashboard · refresco del hándicap al entrar (FE #677)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    // Una petición colgada de un test no puede quedarse "en vuelo" para el siguiente
    reiniciaElRefrescoDeHandicap();
  });

  // Sin esto el panel del test anterior sigue montado y `findByText` encuentra
  // su copia, ya desmontada: pasa solo y falla en grupo
  afterEach(cleanup);

  it('D1: con el apunte pendiente, lo relanza una vez; si no hace falta pedirlo y cambió, recarga la sesión y no abre nada', async () => {
    localStorage.setItem('refrescar_handicap', 'true');
    refresco.mockResolvedValue({ needsHandicap: false, handicap: 18 });

    render(<Dashboard />);

    await waitFor(() =>
      expect(consultaSesion).toHaveBeenCalledWith({ forzar: true }),
    );
    expect(refresco).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('modal-handicap')).not.toBeInTheDocument();
    expect(localStorage.getItem('refrescar_handicap')).toBeNull();
  });

  it('D2: si hace falta y no tiene ninguno, abre el modal sin hándicap', async () => {
    localStorage.setItem('refrescar_handicap', 'true');
    refresco.mockResolvedValue({ needsHandicap: true, handicap: null });

    render(<Dashboard />);

    expect(await screen.findByTestId('modal-handicap')).toHaveAttribute(
      'data-handicap',
      'null',
    );
  });

  it('D3: si hace falta y ya tiene uno, el modal lo sabe', async () => {
    localStorage.setItem('refrescar_handicap', 'true');
    refresco.mockResolvedValue({ needsHandicap: true, handicap: 18 });

    render(<Dashboard />);

    expect(await screen.findByTestId('modal-handicap')).toHaveAttribute(
      'data-handicap',
      '18',
    );
  });

  // Sin red, la copia del dispositivo no trae el hándicap (fase 3, FE-06): no se lanza
  // el refresco con un «antes» falso; se lanza cuando el servidor confirma la sesión
  it('D4b: sin conexión (sesión sin confirmar) no lo relanza con un hándicap de antes inventado', async () => {
    localStorage.setItem('refrescar_handicap', 'true');
    const anterior = sesion.user;
    sesion.user = { id: 'u-1', first_name: 'Ana' };
    sesion.sinConfirmar = true;
    try {
      render(<Dashboard />);
      await panelPintado();
      expect(refresco).not.toHaveBeenCalled();
      expect(localStorage.getItem('refrescar_handicap')).toBe('true');
    } finally {
      sesion.user = anterior;
      sesion.sinConfirmar = false;
    }
  });

  it('D4: sin el apunte no lo pide', async () => {
    render(<Dashboard />);

    await panelPintado();
    expect(refresco).not.toHaveBeenCalled();
  });

  it('D5: si nuestra API falla no afirma nada, y el apunte se queda para la próxima', async () => {
    localStorage.setItem('refrescar_handicap', 'true');
    refresco.mockRejectedValue(new Error('sin cobertura'));

    render(<Dashboard />);

    await waitFor(() => expect(refresco).toHaveBeenCalled());
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByTestId('modal-handicap')).not.toBeInTheDocument();
    expect(localStorage.getItem('refrescar_handicap')).toBe('true');
  });

  it('D6: una RFEG que no contesta no retiene el panel', async () => {
    localStorage.setItem('refrescar_handicap', 'true');
    refresco.mockReturnValue(new Promise(() => {}));

    render(<Dashboard />);

    expect(await panelPintado()).toBeInTheDocument();
  });

  it('D8: si la RFEG devuelve el mismo hándicap, no recarga el usuario', async () => {
    // Recargarlo relanza las cuatro peticiones del panel: en el refresco diario
    // de siempre, que devuelve lo mismo, eso es pedirlo todo dos veces
    localStorage.setItem('refrescar_handicap', 'true');
    refresco.mockResolvedValue({ needsHandicap: false, handicap: 12.4 });

    render(<Dashboard />);

    await waitFor(() =>
      expect(localStorage.getItem('refrescar_handicap')).toBeNull(),
    );
    expect(consultaSesion).not.toHaveBeenCalled();
  });

  it('D9: si el usuario cambia con el refresco en vuelo, se pide una sola vez y no se pierde la respuesta', async () => {
    localStorage.setItem('refrescar_handicap', 'true');
    let responder;
    refresco.mockReturnValue(
      new Promise((resolver) => {
        responder = resolver;
      }),
    );

    const { rerender } = render(<Dashboard />);
    await waitFor(() => expect(refresco).toHaveBeenCalledTimes(1));

    // Llega el usuario recién pedido: otro objeto, mismos datos
    const anterior = sesion.user;
    sesion.user = { ...anterior };
    rerender(<Dashboard />);
    await act(async () => {
      responder({ needsHandicap: true, handicap: null });
    });

    try {
      expect(refresco).toHaveBeenCalledTimes(1);
      expect(await screen.findByTestId('modal-handicap')).toBeInTheDocument();
    } finally {
      sesion.user = anterior;
    }
  });

  it('D10: si falló, se vuelve a intentar cuando cambia el usuario, sin esperar a otro montaje', async () => {
    localStorage.setItem('refrescar_handicap', 'true');
    refresco.mockRejectedValueOnce(new Error('sin cobertura'));
    refresco.mockResolvedValueOnce({ needsHandicap: true, handicap: null });

    const { rerender } = render(<Dashboard />);
    await waitFor(() => expect(refresco).toHaveBeenCalledTimes(1));
    await act(async () => {
      await Promise.resolve();
    });

    const anterior = sesion.user;
    sesion.user = { ...anterior };
    try {
      rerender(<Dashboard />);
      expect(await screen.findByTestId('modal-handicap')).toBeInTheDocument();
      expect(refresco).toHaveBeenCalledTimes(2);
    } finally {
      sesion.user = anterior;
    }
  });

  it('D11: si el panel se cierra antes de la respuesta, el siguiente la encuentra', async () => {
    // Nadie ha visto el resultado todavía: se guarda y lo abre el próximo panel
    localStorage.setItem('refrescar_handicap', 'true');
    let responder;
    refresco.mockReturnValue(
      new Promise((resolver) => {
        responder = resolver;
      }),
    );

    const { unmount } = render(<Dashboard />);
    await waitFor(() => expect(refresco).toHaveBeenCalledTimes(1));
    unmount();
    await act(async () => {
      responder({ needsHandicap: true, handicap: null });
    });
    render(<Dashboard />);

    expect(await screen.findByTestId('modal-handicap')).toBeInTheDocument();
    expect(refresco).toHaveBeenCalledTimes(1);
  });

  it('D14: si el login lo lanzó y se fue a otra página, al abrir el panel sale el modal sin volver a pedirlo', async () => {
    localStorage.setItem('pedir_handicap', JSON.stringify({ handicap: 18 }));

    render(<Dashboard />);

    expect(await screen.findByTestId('modal-handicap')).toHaveAttribute(
      'data-handicap',
      '18',
    );
    expect(refresco).not.toHaveBeenCalled();
    expect(localStorage.getItem('pedir_handicap')).toBeNull();
  });

  it('D14b: sin red (sesión sin confirmar) el modal guardado espera a la red, sin gastarse', async () => {
    localStorage.setItem('pedir_handicap', JSON.stringify({ handicap: 18 }));
    const anterior = sesion.user;
    sesion.user = { id: 'u-1', first_name: 'Ana' };
    sesion.sinConfirmar = true;
    try {
      render(<Dashboard />);
      await panelPintado();
      // El modal ofrece la RFEG según el país, que la copia del dispositivo no trae
      expect(screen.queryByTestId('modal-handicap')).not.toBeInTheDocument();
      expect(localStorage.getItem('pedir_handicap')).not.toBeNull();
    } finally {
      sesion.user = anterior;
      sesion.sinConfirmar = false;
    }
  });

  it('D12: un 4xx no se va a arreglar solo: se borra el apunte y no se reintenta', async () => {
    // Un 404 (el endpoint no existe, o el usuario ya no) repetido en cada
    // visita al panel sería un POST fallido tras otro, para nada
    localStorage.setItem('refrescar_handicap', 'true');
    refresco.mockRejectedValue(
      Object.assign(new Error('Not Found'), { status: 404 }),
    );

    const { rerender } = render(<Dashboard />);
    await waitFor(() =>
      expect(localStorage.getItem('refrescar_handicap')).toBeNull(),
    );

    const anterior = sesion.user;
    sesion.user = { ...anterior };
    try {
      rerender(<Dashboard />);
      await act(async () => {
        await Promise.resolve();
      });
      expect(refresco).toHaveBeenCalledTimes(1);
    } finally {
      sesion.user = anterior;
    }
  });

  it('D13: un 5xx sí puede arreglarse solo: el apunte se queda', async () => {
    localStorage.setItem('refrescar_handicap', 'true');
    refresco.mockRejectedValue(
      Object.assign(new Error('Service Unavailable'), { status: 503 }),
    );

    render(<Dashboard />);

    await waitFor(() => expect(refresco).toHaveBeenCalled());
    await act(async () => {
      await Promise.resolve();
    });
    expect(localStorage.getItem('refrescar_handicap')).toBe('true');
  });

  it('D7: un apunte viejo de needs_handicap ya no abre nada por sí solo', async () => {
    // Lo escribía la versión anterior; su información es de otro día
    localStorage.setItem('needs_handicap', 'true');

    render(<Dashboard />);

    await panelPintado();
    expect(screen.queryByTestId('modal-handicap')).not.toBeInTheDocument();
    expect(localStorage.getItem('needs_handicap')).toBeNull();
  });

  it('D15: si un refresco dice que ya no hace falta, el recordatorio se retira con el panel abierto', async () => {
    localStorage.setItem(RECORDATORIO_HANDICAP, 'true');
    localStorage.setItem('refrescar_handicap', 'true');
    refresco.mockResolvedValue({ needsHandicap: false, handicap: 12.4 });

    render(<Dashboard />);

    await waitFor(() =>
      expect(screen.getByTestId('recordatorio')).toHaveAttribute(
        'data-pendiente',
        'false',
      ),
    );
  });

  it('D16: abrir el modal desde el recordatorio le pasa el hándicap guardado', async () => {
    // Tras una recarga no hay resultado de refresco a mano: sin esto, el modal
    // volvía a decir «no tienes hándicap» a quien tiene 12.4
    localStorage.setItem(RECORDATORIO_HANDICAP, 'true');

    render(<Dashboard />);
    fireEvent.click(await screen.findByText('configurar'));

    expect(await screen.findByTestId('modal-handicap')).toHaveAttribute(
      'data-handicap',
      '12.4',
    );
  });

  // Caso 13 (Kind, 5 dic 2026): «Pon tu hándicap» sale siempre que la cuenta no
  // tiene hándicap, en cualquier dispositivo, como lo cuenta el número del icono.
  // Antes dependía del recordatorio guardado en ESE móvil
  describe('caso 13: la cuenta sin hándicap', () => {
    const conHandicap = sesion.user.handicap;
    afterEach(() => {
      sesion.user.handicap = conHandicap;
      delete sesion.sinConfirmar;
    });

    it('sin recordatorio en este móvil, la fila sale igual', async () => {
      sesion.user.handicap = null;
      render(<Dashboard />);
      expect(await screen.findByTestId('recordatorio')).toHaveAttribute(
        'data-pendiente',
        'true',
      );
    });

    it('con hándicap y sin recordatorio, no sale', async () => {
      render(<Dashboard />);
      expect(await screen.findByTestId('recordatorio')).toHaveAttribute(
        'data-pendiente',
        'false',
      );
    });

    it('con la sesión sin confirmar (la copia sin red no trae el hándicap), no se afirma', async () => {
      sesion.user.handicap = undefined;
      sesion.sinConfirmar = true;
      render(<Dashboard />);
      expect(await screen.findByTestId('recordatorio')).toHaveAttribute(
        'data-pendiente',
        'false',
      );
    });
  });

  // B (Agustín, 5 dic 2026): «Más tarde» esconde la fila 7 días a esa cuenta en
  // ese móvil; después vuelve si sigue sin hándicap. El número del icono la
  // sigue contando (lo cuenta la API)
  describe('B: «Más tarde» en la fila del hándicap', () => {
    const conHandicap = sesion.user.handicap;
    const idDeVerdad = sesion.user.id;
    const DIA = 24 * 60 * 60 * 1000;
    afterEach(() => {
      sesion.user.handicap = conHandicap;
      sesion.user.id = idDeVerdad;
      vi.useRealTimers();
    });

    const pendiente = async () =>
      (await screen.findByTestId('recordatorio')).getAttribute(
        'data-pendiente',
      );

    it('la esconde, también al volver a Inicio, y vuelve a los 7 días', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-05T10:00:00Z'));
      sesion.user.handicap = null;
      const { unmount } = render(<Dashboard />);
      expect(await pendiente()).toBe('true');
      fireEvent.click(screen.getByText('mas tarde'));
      expect(await pendiente()).toBe('false');
      unmount();

      render(<Dashboard />);
      expect(await pendiente()).toBe('false');
      cleanup();

      vi.setSystemTime(new Date(Date.parse('2026-12-05T10:00:00Z') + 7 * DIA));
      render(<Dashboard />);
      expect(await pendiente()).toBe('true');
    });

    it('#12: vuelve a los 7 días sin volver a montar el panel', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-05T10:00:00Z'));
      sesion.user.handicap = null;
      const { rerender } = render(<Dashboard />);
      fireEvent.click(await screen.findByText('mas tarde'));
      expect(await pendiente()).toBe('false');
      vi.setSystemTime(new Date(Date.parse('2026-12-05T10:00:00Z') + 7 * DIA));
      rerender(<Dashboard />);
      expect(await pendiente()).toBe('true');
    });

    it('#12: sin almacenamiento también vuelve a los 7 días', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-05T10:00:00Z'));
      sesion.user.handicap = null;
      const setItem = vi
        .spyOn(localStorage, 'setItem')
        .mockImplementation(() => {
          throw new Error('lleno');
        });
      try {
        const { rerender } = render(<Dashboard />);
        fireEvent.click(await screen.findByText('mas tarde'));
        expect(await pendiente()).toBe('false');
        vi.setSystemTime(
          new Date(Date.parse('2026-12-05T10:00:00Z') + 7 * DIA - 1),
        );
        rerender(<Dashboard />);
        expect(await pendiente()).toBe('false');
        vi.setSystemTime(
          new Date(Date.parse('2026-12-05T10:00:00Z') + 7 * DIA),
        );
        rerender(<Dashboard />);
        expect(await pendiente()).toBe('true');
      } finally {
        setItem.mockRestore();
      }
    });

    it('es de esa cuenta: otra en el mismo móvil la sigue viendo', async () => {
      sesion.user.handicap = null;
      const { unmount } = render(<Dashboard />);
      fireEvent.click(await screen.findByText('mas tarde'));
      expect(await pendiente()).toBe('false');
      unmount();
      sesion.user.id = 'u-2';
      render(<Dashboard />);
      expect(await pendiente()).toBe('true');
    });

    it('esconde también el recordatorio guardado del modal', async () => {
      localStorage.setItem(RECORDATORIO_HANDICAP, 'true');
      render(<Dashboard />);
      expect(await pendiente()).toBe('true');
      fireEvent.click(screen.getByText('mas tarde'));
      expect(await pendiente()).toBe('false');
    });
  });
});
