import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  act,
  cleanup,
} from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k }),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../../utils/toast', () => ({ default: toast }));

let avisos;
vi.mock('../../hooks/useAvisosDelMovil', () => ({
  useAvisosDelMovil: () => avisos,
}));

const { default: TarjetaDeAvisos } = await import('./TarjetaDeAvisos');

const almacen = () => {
  const datos = new Map();
  return {
    getItem: (k) => (datos.has(k) ? datos.get(k) : null),
    setItem: (k, v) => datos.set(k, String(v)),
    removeItem: (k) => datos.delete(k),
  };
};

const conAvisos = (extra = {}) => {
  avisos = {
    disponible: true,
    cuenta: 'u-1',
    permiso: 'sin_preguntar',
    eleccion: null,
    aplazada: false,
    // Como el del hook: aplaza (los que escuchan se enteran) y queda aplazada
    aplaza: vi.fn(() => {
      avisos.aplazada = true;
    }),
    activados: false,
    ocupado: false,
    activa: vi.fn().mockResolvedValue('activados'),
    desactiva: vi.fn(),
    abreAjustes: vi.fn(),
    ...extra,
  };
};

describe('TarjetaDeAvisos (casos 5, 6 y 11)', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', almacen());
    conAvisos();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('fuera de la app no se pinta', () => {
    conAvisos({ disponible: false, permiso: null });
    render(<TarjetaDeAvisos />);
    expect(screen.queryByTestId('tarjeta-de-avisos')).toBeNull();
  });

  it.each([['denegado'], [null]])(
    'con el permiso %s no se pinta',
    (permiso) => {
      conAvisos({ permiso });
      render(<TarjetaDeAvisos />);
      expect(screen.queryByTestId('tarjeta-de-avisos')).toBeNull();
    },
  );

  it('encendidos por defecto: con el permiso ya concedido, no pregunta', () => {
    conAvisos({ permiso: 'concedido' });
    render(<TarjetaDeAvisos />);
    expect(screen.queryByTestId('tarjeta-de-avisos')).toBeNull();
  });

  it('la cuenta que los apagó en el perfil no la ve, aunque el sistema no haya respondido', () => {
    conAvisos({ permiso: 'sin_preguntar', eleccion: 'apagados' });
    render(<TarjetaDeAvisos />);
    expect(screen.queryByTestId('tarjeta-de-avisos')).toBeNull();
  });

  it('sin preguntar: la pregunta con Activar y Ahora no', () => {
    render(<TarjetaDeAvisos />);
    expect(screen.getByText('avisos.pregunta')).toBeInTheDocument();
    expect(screen.getByText('avisos.activar')).toBeInTheDocument();
    expect(screen.getByText('avisos.ahoraNo')).toBeInTheDocument();
  });

  // Revisión del 8 dic 2026: el «Ahora no» de la tarjeta es el del hook, que
  // avisa a la pantalla al abrir (si no, salía igual tras pulsarlo aquí)
  it('«Ahora no» usa el aplazamiento del hook', () => {
    render(<TarjetaDeAvisos />);
    fireEvent.click(screen.getByText('avisos.ahoraNo'));
    expect(avisos.aplaza).toHaveBeenCalledTimes(1);
  });

  it('aplazada según el hook (el «Ahora no» de la pantalla al abrir): no sale', () => {
    conAvisos({ aplazada: true });
    render(<TarjetaDeAvisos />);
    expect(screen.queryByTestId('tarjeta-de-avisos')).toBeNull();
  });

  it('«Ahora no» la esconde a esta cuenta, también al volver a entrar; otra cuenta la ve', () => {
    const { unmount } = render(<TarjetaDeAvisos />);
    fireEvent.click(screen.getByText('avisos.ahoraNo'));
    expect(screen.queryByTestId('tarjeta-de-avisos')).toBeNull();
    unmount();
    render(<TarjetaDeAvisos />);
    expect(screen.queryByTestId('tarjeta-de-avisos')).toBeNull();
    cleanup();
    conAvisos({ cuenta: 'u-2' });
    render(<TarjetaDeAvisos />);
    expect(screen.getByTestId('tarjeta-de-avisos')).toBeInTheDocument();
  });

  it('Activar concedido: avisa y se va', async () => {
    const { rerender } = render(<TarjetaDeAvisos />);
    await act(async () => {
      fireEvent.click(screen.getByText('avisos.activar'));
    });
    expect(avisos.activa).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('avisos.activados');
    conAvisos({ permiso: 'concedido', eleccion: 'activados', activados: true });
    rerender(<TarjetaDeAvisos />);
    expect(screen.queryByTestId('tarjeta-de-avisos')).toBeNull();
  });

  it('Activar denegado: se queda diciendo Ajustes, con el botón que los abre', async () => {
    avisos.activa.mockResolvedValue('denegado');
    const { rerender } = render(<TarjetaDeAvisos />);
    await act(async () => {
      fireEvent.click(screen.getByText('avisos.activar'));
    });
    conAvisos({ permiso: 'denegado' });
    rerender(<TarjetaDeAvisos />);
    expect(screen.getByText('avisos.denegados')).toBeInTheDocument();
    fireEvent.click(screen.getByText('avisos.abrirAjustes'));
    expect(avisos.abreAjustes).toHaveBeenCalled();
  });

  it('si falla, lo dice y la pregunta sigue', async () => {
    avisos.activa.mockResolvedValue('fallo');
    render(<TarjetaDeAvisos />);
    await act(async () => {
      fireEvent.click(screen.getByText('avisos.activar'));
    });
    expect(toast.error).toHaveBeenCalledWith('avisos.fallo');
    expect(screen.getByText('avisos.pregunta')).toBeInTheDocument();
  });

  it('revisión 2: denegado y vuelve de Ajustes con el permiso concedido: la tarjeta se va (encendidos por defecto)', async () => {
    avisos.activa.mockResolvedValue('denegado');
    const { rerender } = render(<TarjetaDeAvisos />);
    await act(async () => {
      fireEvent.click(screen.getByText('avisos.activar'));
    });
    conAvisos({ permiso: 'denegado' });
    rerender(<TarjetaDeAvisos />);
    expect(screen.getByText('avisos.denegados')).toBeInTheDocument();
    conAvisos({ permiso: 'concedido' });
    rerender(<TarjetaDeAvisos />);
    expect(screen.queryByTestId('tarjeta-de-avisos')).toBeNull();
  });

  it('#4: lo denegado lo ve la cuenta que pulsó Activar, no otra que entre después', async () => {
    avisos.activa.mockResolvedValue('denegado');
    const { rerender } = render(<TarjetaDeAvisos />);
    await act(async () => {
      fireEvent.click(screen.getByText('avisos.activar'));
    });
    conAvisos({ permiso: 'denegado' });
    rerender(<TarjetaDeAvisos />);
    expect(screen.getByText('avisos.denegados')).toBeInTheDocument();
    conAvisos({ permiso: 'denegado', cuenta: 'u-2' });
    rerender(<TarjetaDeAvisos />);
    expect(screen.queryByTestId('tarjeta-de-avisos')).toBeNull();
  });

  it('revisión 2: sin haber pulsado Activar aquí, con el permiso denegado no sale', () => {
    conAvisos({ permiso: 'denegado' });
    render(<TarjetaDeAvisos />);
    expect(screen.queryByTestId('tarjeta-de-avisos')).toBeNull();
  });
});
