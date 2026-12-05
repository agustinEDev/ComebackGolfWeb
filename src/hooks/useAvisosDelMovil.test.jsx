import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act, renderHook } from '@testing-library/react';

const registrar = vi.fn();
const quitar = vi.fn();
vi.mock('../composition', () => ({
  registerPushTokenUseCase: { execute: (...a) => registrar(...a) },
  deletePushTokenUseCase: { execute: (...a) => quitar(...a) },
}));

// La cuenta de la sesión: lo elegido es suyo en cada móvil
let sesion = { user: { id: 'u-1' } };
vi.mock('./useAuth', () => ({ useAuth: () => sesion }));
// La sesión compartida dice lo mismo que `useAuth`: quién está ahora
vi.mock('../services/sesionCompartida', () => ({
  loQueHaySobreLaSesion: () => sesion,
}));

const { useAvisosDelMovil, useTokenAlAbrir } =
  await import('./useAvisosDelMovil');

const { huellaDeLaCuenta } = await import('../utils/aplazamientoPorCuenta');
const { olvidaLosRegistrosDeAvisos } =
  await import('../services/registrosDeAvisos');

const TOKEN_IOS =
  'a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1';
const UA_DE_LA_APP = 'Mozilla/5.0 (iPhone) AppleWebKit ComebackGolfApp/1.1';
const CLAVE = (cuenta) => `comebackgolf-avisos:${huellaDeLaCuenta(cuenta)}`;

const almacen = () => {
  const datos = new Map();
  return {
    getItem: (k) => (datos.has(k) ? datos.get(k) : null),
    setItem: (k, v) => datos.set(k, String(v)),
    removeItem: (k) => datos.delete(k),
  };
};

let plugin;
const conLaApp = (permiso = 'sin_preguntar') => {
  plugin = {
    estado: vi.fn().mockResolvedValue({ permiso }),
    pide: vi.fn().mockResolvedValue({
      permiso: 'concedido',
      token: TOKEN_IOS,
      plataforma: 'IOS',
      entorno: 'production',
    }),
    ponNumero: vi.fn(),
    abreAjustes: vi.fn(),
    addListener: vi.fn(() => Promise.resolve({ remove: vi.fn() })),
  };
  vi.stubGlobal('navigator', {
    ...globalThis.navigator,
    userAgent: UA_DE_LA_APP,
  });
  vi.stubGlobal('Capacitor', { Plugins: { AvisosDelMovil: plugin } });
};

const espera = () => act(async () => {});

const preparaCadaPrueba = () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', almacen());
    registrar.mockReset().mockResolvedValue(undefined);
    quitar.mockReset().mockResolvedValue(undefined);
    olvidaLosRegistrosDeAvisos();
    sesion = { user: { id: 'u-1' } };
  });
  afterEach(() => {
    sesion = { user: { id: 'u-1' } };
    vi.unstubAllGlobals();
  });
};

describe('useAvisosDelMovil (casos 6, 7 y 11)', () => {
  preparaCadaPrueba();

  it('fuera de la app: no disponible y no pregunta nada', async () => {
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(result.current.disponible).toBe(false);
    expect(result.current.permiso).toBeNull();
    expect(result.current.activados).toBe(false);
  });

  it('activar: guarda el token y apunta «activados» para esta cuenta', async () => {
    conLaApp();
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(result.current.eleccion).toBeNull();
    let r;
    await act(async () => {
      r = await result.current.activa();
    });
    expect(r).toBe('activados');
    expect(registrar).toHaveBeenCalledWith({
      platform: 'IOS',
      token: TOKEN_IOS,
      apnsEnvironment: 'production',
    });
    expect(result.current.activados).toBe(true);
    expect(globalThis.localStorage.getItem(CLAVE('u-1'))).toBe('activados');
  });

  it('activar denegado: no guarda ni apunta nada', async () => {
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
    expect(globalThis.localStorage.getItem(CLAVE('u-1'))).toBeNull();
  });

  it('hallazgo 4: si la API falla al guardar, el interruptor no sale encendido', async () => {
    conLaApp('concedido');
    registrar.mockRejectedValueOnce(new Error('404'));
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    let r;
    await act(async () => {
      r = await result.current.activa();
    });
    expect(r).toBe('fallo');
    expect(result.current.activados).toBe(false);
    expect(globalThis.localStorage.getItem(CLAVE('u-1'))).toBeNull();
  });

  it('hallazgo 4: «activados» guardado de otra carga no basta; hace falta el token guardado bien en esta', async () => {
    conLaApp('concedido');
    globalThis.localStorage.setItem(CLAVE('u-1'), 'activados');
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(result.current.activados).toBe(false);
  });

  it('A: con el permiso ya concedido (por otra cuenta), esta lo ve apagado y lo activa sin la pregunta del sistema', async () => {
    conLaApp('concedido');
    globalThis.localStorage.setItem(CLAVE('u-9'), 'activados');
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(result.current.activados).toBe(false);
    expect(result.current.eleccion).toBeNull();
    await act(async () => {
      await result.current.activa();
    });
    expect(plugin.pide).toHaveBeenCalledTimes(1);
    expect(result.current.activados).toBe(true);
  });

  it('apagar quita el token y lo apunta para esta cuenta', async () => {
    conLaApp('concedido');
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    await act(async () => {
      await result.current.activa();
    });
    await act(async () => {
      await result.current.desactiva();
    });
    expect(quitar).toHaveBeenCalled();
    expect(result.current.activados).toBe(false);
    expect(globalThis.localStorage.getItem(CLAVE('u-1'))).toBe('apagados');
  });

  it('si quitarlo falla, sigue encendido', async () => {
    conLaApp('concedido');
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    await act(async () => {
      await result.current.activa();
    });
    quitar.mockRejectedValueOnce(new Error('red'));
    let r;
    await act(async () => {
      r = await result.current.desactiva();
    });
    expect(r).toBe(false);
    expect(result.current.activados).toBe(true);
  });

  it('revisión 7: cerrar sesión olvida el «guardado bien»: al volver a entrar no sale encendido hasta guardarlo otra vez', async () => {
    conLaApp('concedido');
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    await act(async () => {
      await result.current.activa();
    });
    expect(result.current.activados).toBe(true);
    act(() => olvidaLosRegistrosDeAvisos());
    expect(result.current.activados).toBe(false);
    // Lo elegido en este móvil sigue: no lo borra cerrar sesión
    expect(result.current.eleccion).toBe('activados');
  });

  it('cada cuenta en el mismo móvil ve lo suyo, también con el hook montado', async () => {
    conLaApp('concedido');
    const { result, rerender } = renderHook(() => useAvisosDelMovil());
    await espera();
    await act(async () => {
      await result.current.activa();
    });
    expect(result.current.activados).toBe(true);
    sesion = { user: { id: 'u-2' } };
    rerender();
    expect(result.current.activados).toBe(false);
    expect(result.current.eleccion).toBeNull();
    sesion = { user: { id: 'u-1' } };
    rerender();
    expect(result.current.activados).toBe(true);
  });
});

describe('useTokenAlAbrir (A y hallazgo 2)', () => {
  preparaCadaPrueba();
  const Prueba = () => {
    useTokenAlAbrir();
    return null;
  };

  it('la cuenta que los activó en este móvil: se vuelve a mandar, sin preguntar', async () => {
    conLaApp('concedido');
    globalThis.localStorage.setItem(CLAVE('u-1'), 'activados');
    render(<Prueba />);
    await espera();
    expect(registrar).toHaveBeenCalledTimes(1);
  });

  it('A: una cuenta que nunca los activó aquí no lo manda, aunque el permiso esté concedido', async () => {
    conLaApp('concedido');
    globalThis.localStorage.setItem(CLAVE('u-9'), 'activados');
    render(<Prueba />);
    await espera();
    expect(registrar).not.toHaveBeenCalled();
    expect(plugin.pide).not.toHaveBeenCalled();
    // Ni se pregunta al plugin: esta cuenta no ha elegido nada aquí
    expect(plugin.estado).not.toHaveBeenCalled();
  });

  it('apagados por esta cuenta, no se manda', async () => {
    conLaApp('concedido');
    globalThis.localStorage.setItem(CLAVE('u-1'), 'apagados');
    render(<Prueba />);
    await espera();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('con el permiso ya no concedido, no se manda', async () => {
    conLaApp('denegado');
    globalThis.localStorage.setItem(CLAVE('u-1'), 'activados');
    render(<Prueba />);
    await espera();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('revisión 3: con la sesión sin confirmar (abierta sin red) no se manda; al confirmarse, sí', async () => {
    conLaApp('concedido');
    globalThis.localStorage.setItem(CLAVE('u-1'), 'activados');
    sesion = { user: { id: 'u-1' }, sinConfirmar: true };
    const { rerender } = render(<Prueba />);
    await espera();
    expect(registrar).not.toHaveBeenCalled();
    sesion = { user: { id: 'u-1' }, sinConfirmar: false };
    rerender(<Prueba />);
    await espera();
    expect(registrar).toHaveBeenCalledTimes(1);
  });

  it('sin cuenta, nada', async () => {
    conLaApp('concedido');
    sesion = { user: null };
    render(<Prueba />);
    await espera();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('fuera de la app, nada', async () => {
    globalThis.localStorage.setItem(CLAVE('u-1'), 'activados');
    render(<Prueba />);
    await espera();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('hallazgo 2: los apaga mientras se guarda el token al abrir: se quita el que acaba de guardarse, y sigue apagado', async () => {
    conLaApp('concedido');
    globalThis.localStorage.setItem(CLAVE('u-1'), 'activados');
    let suelta;
    registrar.mockReturnValueOnce(new Promise((r) => (suelta = r)));
    render(<Prueba />);
    await espera();
    expect(registrar).toHaveBeenCalledTimes(1);
    // Apaga en el perfil mientras tanto
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    await act(async () => {
      await result.current.desactiva();
    });
    expect(quitar).toHaveBeenCalledTimes(1);
    await act(async () => {
      suelta();
    });
    expect(quitar).toHaveBeenCalledTimes(2);
    expect(globalThis.localStorage.getItem(CLAVE('u-1'))).toBe('apagados');
    expect(result.current.activados).toBe(false);
  });

  it('M2: A sale y entra B antes del PUT: no se manda nada (ni a nombre de B)', async () => {
    conLaApp('concedido');
    globalThis.localStorage.setItem(CLAVE('u-1'), 'activados');
    let sueltaEstado;
    plugin.estado.mockReturnValueOnce(new Promise((r) => (sueltaEstado = r)));
    const { rerender } = render(<Prueba />);
    await espera();
    sesion = { user: { id: 'u-2' } };
    rerender(<Prueba />);
    await act(async () => {
      sueltaEstado({ permiso: 'concedido' });
    });
    expect(registrar).not.toHaveBeenCalled();
  });

  it('M2: desmontado antes del PUT (misma cuenta): ese intento ya no manda nada', async () => {
    conLaApp('concedido');
    globalThis.localStorage.setItem(CLAVE('u-1'), 'activados');
    let sueltaEstado;
    plugin.estado.mockReturnValueOnce(new Promise((r) => (sueltaEstado = r)));
    const { unmount } = render(<Prueba />);
    await espera();
    unmount();
    await act(async () => {
      sueltaEstado({ permiso: 'concedido' });
    });
    expect(registrar).not.toHaveBeenCalled();
  });

  it('M2: entra B con el PUT de A en vuelo: al acabar se quita, y B no sale encendido', async () => {
    conLaApp('concedido');
    globalThis.localStorage.setItem(CLAVE('u-1'), 'activados');
    let suelta;
    registrar.mockReturnValueOnce(new Promise((r) => (suelta = r)));
    const { rerender } = render(<Prueba />);
    await espera();
    expect(registrar).toHaveBeenCalledTimes(1);
    sesion = { user: { id: 'u-2' } };
    rerender(<Prueba />);
    await act(async () => {
      suelta();
    });
    expect(quitar).toHaveBeenCalledTimes(1);
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(result.current.activados).toBe(false);
    // B no había elegido nada: no se le manda el suyo
    expect(registrar).toHaveBeenCalledTimes(1);
  });

  it('M2: desmontado y vuelto a montar con la misma cuenta (StrictMode): el primero no quita el token del segundo', async () => {
    conLaApp('concedido');
    globalThis.localStorage.setItem(CLAVE('u-1'), 'activados');
    let suelta;
    registrar.mockReturnValueOnce(new Promise((r) => (suelta = r)));
    const { unmount } = render(<Prueba />);
    await espera();
    unmount();
    render(<Prueba />);
    await act(async () => {
      suelta();
    });
    await espera();
    expect(quitar).not.toHaveBeenCalled();
  });

  it('hallazgo 2: apagados justo antes del PUT (tras mirar el permiso), no se manda', async () => {
    conLaApp('concedido');
    globalThis.localStorage.setItem(CLAVE('u-1'), 'activados');
    let sueltaEstado;
    plugin.estado.mockReturnValueOnce(new Promise((r) => (sueltaEstado = r)));
    render(<Prueba />);
    await espera();
    globalThis.localStorage.setItem(CLAVE('u-1'), 'apagados');
    await act(async () => {
      sueltaEstado({ permiso: 'concedido' });
    });
    expect(registrar).not.toHaveBeenCalled();
  });

  it('hallazgo 2: si el PUT al abrir falla, no cambia lo elegido y el interruptor no sale encendido', async () => {
    conLaApp('concedido');
    globalThis.localStorage.setItem(CLAVE('u-1'), 'activados');
    registrar.mockRejectedValueOnce(new Error('red'));
    render(<Prueba />);
    await espera();
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(globalThis.localStorage.getItem(CLAVE('u-1'))).toBe('activados');
    expect(result.current.activados).toBe(false);
  });

  it('hallazgo 4: tras guardarlo bien al abrir, el interruptor sale encendido', async () => {
    conLaApp('concedido');
    globalThis.localStorage.setItem(CLAVE('u-1'), 'activados');
    render(<Prueba />);
    await espera();
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(result.current.activados).toBe(true);
  });
});
