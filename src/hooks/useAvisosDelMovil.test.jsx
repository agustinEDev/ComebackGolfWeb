import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act, renderHook } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router';

const registrar = vi.fn();
const quitar = vi.fn();
vi.mock('../composition', () => ({
  registerPushTokenUseCase: { execute: (...a) => registrar(...a) },
  deletePushTokenUseCase: { execute: (...a) => quitar(...a) },
}));

// La cuenta de la sesión: el «apagados» es suyo en cada móvil
let sesion = { user: { id: 'u-1' } };
vi.mock('./useAuth', () => ({ useAuth: () => sesion }));

const { useAvisosDelMovil, useTokenAlAbrir, useToquesEnLosAvisos } =
  await import('./useAvisosDelMovil');

const UA_DE_LA_APP = 'Mozilla/5.0 (iPhone) AppleWebKit ComebackGolfApp/1.1';

const almacen = () => {
  const datos = new Map();
  return {
    getItem: (k) => (datos.has(k) ? datos.get(k) : null),
    setItem: (k, v) => datos.set(k, String(v)),
    removeItem: (k) => datos.delete(k),
  };
};

let plugin;
let tocado;
const conLaApp = (permiso = 'sin_preguntar') => {
  plugin = {
    estado: vi.fn().mockResolvedValue({ permiso }),
    pide: vi.fn().mockResolvedValue({
      permiso: 'concedido',
      token: 'tok',
      plataforma: 'IOS',
      entorno: 'production',
    }),
    ponNumero: vi.fn(),
    abreAjustes: vi.fn(),
    addListener: vi.fn((nombre, cb) => {
      tocado = cb;
      return Promise.resolve({ remove: vi.fn() });
    }),
  };
  vi.stubGlobal('navigator', {
    ...globalThis.navigator,
    userAgent: UA_DE_LA_APP,
  });
  vi.stubGlobal('Capacitor', { Plugins: { AvisosDelMovil: plugin } });
};

const espera = () => act(async () => {});

describe('useAvisosDelMovil (casos 6, 7 y 11)', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', almacen());
    registrar.mockReset().mockResolvedValue(undefined);
    quitar.mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('fuera de la app: no disponible y no pregunta nada', async () => {
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(result.current.disponible).toBe(false);
    expect(result.current.permiso).toBeNull();
    expect(result.current.activados).toBe(false);
  });

  it('activar concedido: guarda el token con su plataforma y entorno', async () => {
    conLaApp();
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(result.current.permiso).toBe('sin_preguntar');
    let r;
    await act(async () => {
      r = await result.current.activa();
    });
    expect(r).toBe('activados');
    expect(registrar).toHaveBeenCalledWith({
      platform: 'IOS',
      token: 'tok',
      apnsEnvironment: 'production',
    });
    expect(result.current.activados).toBe(true);
  });

  it('activar denegado: no guarda nada y lo dice', async () => {
    conLaApp();
    plugin.pide.mockResolvedValueOnce({
      permiso: 'denegado',
      plataforma: 'IOS',
    });
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    let r;
    await act(async () => {
      r = await result.current.activa();
    });
    expect(r).toBe('denegado');
    expect(registrar).not.toHaveBeenCalled();
    expect(result.current.permiso).toBe('denegado');
  });

  it('si la API falla al guardar, es un fallo y no se dan por activados', async () => {
    conLaApp();
    registrar.mockRejectedValueOnce(new Error('404'));
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    let r;
    await act(async () => {
      r = await result.current.activa();
    });
    expect(r).toBe('fallo');
    expect(result.current.activados).toBe(false);
  });

  it('apagar quita el token y lo recuerda en el móvil', async () => {
    conLaApp('concedido');
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(result.current.activados).toBe(true);
    await act(async () => {
      await result.current.desactiva();
    });
    expect(quitar).toHaveBeenCalled();
    expect(result.current.activados).toBe(false);
    expect(
      globalThis.localStorage.getItem('comebackgolf-avisos-apagados:u-1'),
    ).toBe('1');
  });

  it('si quitarlo falla, sigue encendido', async () => {
    conLaApp('concedido');
    quitar.mockRejectedValueOnce(new Error('red'));
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    let r;
    await act(async () => {
      r = await result.current.desactiva();
    });
    expect(r).toBe(false);
    expect(result.current.activados).toBe(true);
  });
});

describe('el interruptor es de cada cuenta en cada móvil (5 dic 2026)', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', almacen());
    quitar.mockReset().mockResolvedValue(undefined);
    sesion = { user: { id: 'u-1' } };
  });
  afterEach(() => {
    sesion = { user: { id: 'u-1' } };
    vi.unstubAllGlobals();
  });

  it('apagado por una cuenta, la otra lo ve encendido; y al volver la primera, apagado', async () => {
    conLaApp('concedido');
    const { result, rerender } = renderHook(() => useAvisosDelMovil());
    await espera();
    await act(async () => {
      await result.current.desactiva();
    });
    expect(result.current.activados).toBe(false);
    // Entra otra cuenta en el mismo móvil, con el hook montado
    sesion = { user: { id: 'u-2' } };
    rerender();
    expect(result.current.activados).toBe(true);
    // Vuelve la primera: lo suyo sigue (cerrar sesión no lo borra)
    sesion = { user: { id: 'u-1' } };
    rerender();
    expect(result.current.activados).toBe(false);
  });
});

describe('useTokenAlAbrir', () => {
  const Prueba = () => {
    useTokenAlAbrir();
    return null;
  };
  beforeEach(() => {
    vi.stubGlobal('localStorage', almacen());
    registrar.mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('con el permiso concedido vuelve a mandar el token, sin preguntar', async () => {
    conLaApp('concedido');
    render(<Prueba />);
    await espera();
    expect(registrar).toHaveBeenCalledTimes(1);
  });

  it('sin preguntar todavía, no pide nada (eso es la tarjeta)', async () => {
    conLaApp('sin_preguntar');
    render(<Prueba />);
    await espera();
    expect(plugin.pide).not.toHaveBeenCalled();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('apagados por esta cuenta en este móvil, no se manda', async () => {
    conLaApp('concedido');
    globalThis.localStorage.setItem('comebackgolf-avisos-apagados:u-1', '1');
    render(<Prueba />);
    await espera();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('los apagó OTRA cuenta en este móvil: a esta sí se le manda', async () => {
    conLaApp('concedido');
    globalThis.localStorage.setItem('comebackgolf-avisos-apagados:u-9', '1');
    render(<Prueba />);
    await espera();
    expect(registrar).toHaveBeenCalledTimes(1);
  });

  it('sin cuenta no se manda (no se sabe lo que eligió)', async () => {
    conLaApp('concedido');
    sesion = { user: null };
    try {
      render(<Prueba />);
      await espera();
      expect(registrar).not.toHaveBeenCalled();
    } finally {
      sesion = { user: { id: 'u-1' } };
    }
  });

  it('fuera de la app no hace nada', async () => {
    render(<Prueba />);
    await espera();
    expect(registrar).not.toHaveBeenCalled();
  });
});

describe('useToquesEnLosAvisos (caso 10)', () => {
  const Donde = () => <span data-testid="ruta">{useLocation().pathname}</span>;
  const Prueba = () => {
    useToquesEnLosAvisos();
    return <Donde />;
  };
  afterEach(() => vi.unstubAllGlobals());

  it('a una ruta de la web navega; a otra cosa, no', async () => {
    conLaApp();
    const { getByTestId } = render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="*" element={<Prueba />} />
        </Routes>
      </MemoryRouter>,
    );
    await espera();
    act(() => tocado({ ruta: 'https://evil.example/feed' }));
    expect(getByTestId('ruta').textContent).toBe('/dashboard');
    act(() => tocado({ ruta: '//evil.example' }));
    expect(getByTestId('ruta').textContent).toBe('/dashboard');
    act(() => tocado({ ruta: '/player/invitations' }));
    expect(getByTestId('ruta').textContent).toBe('/player/invitations');
  });
});
