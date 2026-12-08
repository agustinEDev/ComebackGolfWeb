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
  cuentaDeLaSesion: () => sesion.user?.id ?? null,
}));
// El número del icono se pide tras guardar el token (va por su cuenta)
const refrescaIcono = vi.hoisted(() => vi.fn());
vi.mock('./useNumeroDelIcono', () => ({
  refrescaElNumeroDelIcono: () => refrescaIcono(),
}));

const { useAvisosDelMovil, useTokenAlAbrir } =
  await import('./useAvisosDelMovil');

const { huellaDeLaCuenta } = await import('../utils/aplazamientoPorCuenta');
const { olvidaLosRegistrosDeAvisos, ponRegistroDeAvisos } =
  await import('../services/registrosDeAvisos');
const {
  olvidaLaMemoriaDeLasElecciones,
  aplazaLaTarjeta,
  laTarjetaEstaAplazada,
} = await import('../utils/preferenciaDeAvisos');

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
    olvidaLaMemoriaDeLasElecciones();
    refrescaIcono.mockReset();
    sesion = { user: { id: 'u-1' } };
  });
  afterEach(() => {
    sesion = { user: { id: 'u-1' } };
    vi.unstubAllGlobals();
  });
};

const apaga = (cuenta) =>
  globalThis.localStorage.setItem(CLAVE(cuenta), 'apagados');

describe('useAvisosDelMovil: encendidos por defecto (Agustín, 5 dic 2026)', () => {
  preparaCadaPrueba();

  it('fuera de la app: no disponible y no pregunta nada', async () => {
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(result.current.disponible).toBe(false);
    expect(result.current.permiso).toBeNull();
    expect(result.current.activados).toBe(false);
  });

  it('activar: guarda el token, apunta «activados», sale encendido y pide el número', async () => {
    conLaApp();
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    // Contestada la pregunta, el sistema ya lo sabe (el permiso se relee)
    plugin.estado.mockResolvedValue({ permiso: 'concedido' });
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
    expect(refrescaIcono).toHaveBeenCalled();
  });

  it('activar denegado: no guarda ni apunta nada', async () => {
    conLaApp();
    plugin.pide.mockResolvedValueOnce({
      permiso: 'denegado',
      plataforma: 'IOS',
    });
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    plugin.estado.mockResolvedValue({ permiso: 'denegado' });
    let r;
    await act(async () => {
      r = await result.current.activa();
    });
    expect(r).toBe('denegado');
    expect(registrar).not.toHaveBeenCalled();
    expect(result.current.permiso).toBe('denegado');
    expect(globalThis.localStorage.getItem(CLAVE('u-1'))).toBeNull();
  });

  it('si la API falla al guardar, el interruptor no sale encendido', async () => {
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
  });

  it('#8: cambia la cuenta mientras el sistema pregunta: no se manda ni se apunta', async () => {
    conLaApp();
    let suelta;
    plugin.pide.mockReturnValueOnce(new Promise((r) => (suelta = r)));
    apaga('u-2');
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    let promesa;
    act(() => {
      promesa = result.current.activa();
    });
    sesion = { user: { id: 'u-2' } };
    await act(async () => {
      suelta({
        permiso: 'concedido',
        token: TOKEN_IOS,
        plataforma: 'IOS',
        entorno: 'production',
      });
      await promesa;
    });
    expect(registrar).not.toHaveBeenCalled();
    expect(globalThis.localStorage.getItem(CLAVE('u-1'))).toBeNull();
  });

  it('#8: cambia la cuenta con el PUT de «Activar» en vuelo: se quita y no se apunta', async () => {
    conLaApp();
    let suelta;
    registrar.mockReturnValueOnce(new Promise((r) => (suelta = r)));
    apaga('u-2');
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    let promesa;
    act(() => {
      promesa = result.current.activa();
    });
    await espera();
    sesion = { user: { id: 'u-2' } };
    await act(async () => {
      suelta();
      await promesa;
    });
    expect(quitar).toHaveBeenCalledTimes(1);
    expect(globalThis.localStorage.getItem(CLAVE('u-1'))).toBeNull();
  });

  it('con el permiso concedido no basta: sale encendido cuando el token se ha guardado bien', async () => {
    conLaApp('concedido');
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(result.current.activados).toBe(false);
  });

  it('apagar: DELETE, «apagados», número del icono a 0 y apagado', async () => {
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
    expect(plugin.ponNumero).toHaveBeenLastCalledWith({ numero: 0 });
  });

  it('si quitarlo falla, sigue encendido y el número no se toca', async () => {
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
    expect(plugin.ponNumero).not.toHaveBeenCalledWith({ numero: 0 });
  });

  it('cerrar sesión olvida el «guardado bien»; lo elegido en el móvil sigue', async () => {
    conLaApp('concedido');
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    await act(async () => {
      await result.current.activa();
    });
    act(() => olvidaLosRegistrosDeAvisos());
    expect(result.current.activados).toBe(false);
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

describe('useAvisosDelMovil: la pantalla al abrir y la tarjeta dicen lo mismo (ADR-019)', () => {
  preparaCadaPrueba();

  it('H1: «Continuar» en un sitio (la pantalla) cambia el permiso en el otro (la tarjeta)', async () => {
    conLaApp('sin_preguntar');
    const pantalla = renderHook(() => useAvisosDelMovil());
    const tarjeta = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(tarjeta.result.current.permiso).toBe('sin_preguntar');
    // Tras contestar, el sistema ya lo sabe
    plugin.estado.mockResolvedValue({ permiso: 'concedido' });
    await act(async () => {
      await pantalla.result.current.activa();
    });
    await espera();
    expect(tarjeta.result.current.permiso).toBe('concedido');
  });

  it('H1: denegado en la pantalla: la tarjeta también lo sabe', async () => {
    conLaApp('sin_preguntar');
    plugin.pide.mockResolvedValueOnce({
      permiso: 'denegado',
      plataforma: 'IOS',
    });
    const pantalla = renderHook(() => useAvisosDelMovil());
    const tarjeta = renderHook(() => useAvisosDelMovil());
    await espera();
    plugin.estado.mockResolvedValue({ permiso: 'denegado' });
    await act(async () => {
      await pantalla.result.current.activa();
    });
    await espera();
    expect(tarjeta.result.current.permiso).toBe('denegado');
  });

  // Revisión del 8 dic 2026: una lectura vieja del permiso que llega tarde no
  // pisa la respuesta que ya dio «Activar»
  it('H1b: solo vale la última lectura del permiso', async () => {
    conLaApp('sin_preguntar');
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    // Una lectura que se queda colgada (contestará «sin_preguntar» tarde)
    let sueltaLaVieja;
    plugin.estado.mockImplementationOnce(
      () =>
        new Promise((r) => {
          sueltaLaVieja = () => r({ permiso: 'sin_preguntar' });
        }),
    );
    act(() => ponRegistroDeAvisos('otra-cuenta', null));
    // Ahora el sistema dice concedido y «Activar» lo confirma
    plugin.estado.mockResolvedValue({ permiso: 'concedido' });
    await act(async () => {
      await result.current.activa();
    });
    await espera();
    expect(result.current.permiso).toBe('concedido');
    await act(async () => sueltaLaVieja());
    await espera();
    expect(result.current.permiso).toBe('concedido');
  });

  // Segunda revisión: lo que contestó «Activar» manda sobre cualquier lectura
  // aún en vuelo, también la más nueva
  it('H1c: una lectura en vuelo al acabar «Activar» no pisa su respuesta', async () => {
    conLaApp('sin_preguntar');
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    // Desde aquí, cada lectura se queda colgada y contesta tarde «sin_preguntar»
    const sueltas = [];
    plugin.estado.mockImplementation(
      () =>
        new Promise((r) => {
          sueltas.push(() => r({ permiso: 'sin_preguntar' }));
        }),
    );
    await act(async () => {
      await result.current.activa();
    });
    expect(result.current.permiso).toBe('concedido');
    expect(sueltas.length).toBeGreaterThan(0);
    await act(async () => sueltas.forEach((s) => s()));
    await espera();
    expect(result.current.permiso).toBe('concedido');
  });

  it('H2: «Ahora no» de la pantalla es el MISMO aplazamiento de 30 días que el de la tarjeta, y lo ven todos', async () => {
    conLaApp('sin_preguntar');
    const pantalla = renderHook(() => useAvisosDelMovil());
    const tarjeta = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(tarjeta.result.current.aplazada).toBe(false);
    act(() => pantalla.result.current.aplaza());
    expect(laTarjetaEstaAplazada('u-1')).toBe(true);
    expect(tarjeta.result.current.aplazada).toBe(true);
    expect(pantalla.result.current.aplazada).toBe(true);
  });

  it('H3: el «Ahora no» de la tarjeta (de antes) también aplaza la pantalla; solo a esa cuenta', async () => {
    conLaApp('sin_preguntar');
    aplazaLaTarjeta('u-1');
    const { result, rerender } = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(result.current.aplazada).toBe(true);
    sesion = { user: { id: 'u-2' } };
    rerender();
    expect(result.current.aplazada).toBe(false);
  });
});

describe('useTokenAlAbrir: al abrir la app', () => {
  preparaCadaPrueba();
  const Prueba = () => {
    useTokenAlAbrir();
    return null;
  };

  it('por defecto (sin elección) y con el permiso concedido: se manda, sin preguntar', async () => {
    conLaApp('concedido');
    render(<Prueba />);
    await espera();
    expect(registrar).toHaveBeenCalledTimes(1);
  });

  it('una cuenta nueva en un móvil con el permiso concedido está encendida (aunque otra los apagara)', async () => {
    conLaApp('concedido');
    apaga('u-9');
    render(<Prueba />);
    await espera();
    expect(registrar).toHaveBeenCalledTimes(1);
  });

  it('«apagados» por esta cuenta: no se manda ni se pregunta al plugin', async () => {
    conLaApp('concedido');
    apaga('u-1');
    render(<Prueba />);
    await espera();
    expect(registrar).not.toHaveBeenCalled();
    expect(plugin.estado).not.toHaveBeenCalled();
  });

  it('sin preguntar todavía: nunca pregunta al abrir (eso es la tarjeta)', async () => {
    conLaApp('sin_preguntar');
    render(<Prueba />);
    await espera();
    expect(plugin.pide).not.toHaveBeenCalled();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('denegado: nada', async () => {
    conLaApp('denegado');
    render(<Prueba />);
    await espera();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('sin cuenta, o fuera de la app, nada', async () => {
    sesion = { user: null };
    conLaApp('concedido');
    render(<Prueba />);
    await espera();
    expect(registrar).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    vi.stubGlobal('localStorage', almacen());
    sesion = { user: { id: 'u-1' } };
    render(<Prueba />);
    await espera();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('con la sesión sin confirmar no se manda; al confirmarse, sí', async () => {
    conLaApp('concedido');
    sesion = { user: { id: 'u-1' }, sinConfirmar: true };
    const { rerender } = render(<Prueba />);
    await espera();
    expect(registrar).not.toHaveBeenCalled();
    sesion = { user: { id: 'u-1' }, sinConfirmar: false };
    rerender(<Prueba />);
    await espera();
    expect(registrar).toHaveBeenCalledTimes(1);
  });

  it('los apaga mientras se guarda el token al abrir: se quita el que acaba de guardarse', async () => {
    conLaApp('concedido');
    let suelta;
    registrar.mockReturnValueOnce(new Promise((r) => (suelta = r)));
    render(<Prueba />);
    await espera();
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

  it('apagados justo antes del PUT (tras mirar el permiso): no se manda', async () => {
    conLaApp('concedido');
    let sueltaEstado;
    plugin.estado.mockReturnValueOnce(new Promise((r) => (sueltaEstado = r)));
    render(<Prueba />);
    await espera();
    apaga('u-1');
    await act(async () => {
      sueltaEstado({ permiso: 'concedido' });
    });
    expect(registrar).not.toHaveBeenCalled();
  });

  it('si el PUT falla, no cambia lo elegido y no sale encendido', async () => {
    conLaApp('concedido');
    registrar.mockRejectedValueOnce(new Error('red'));
    render(<Prueba />);
    await espera();
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(globalThis.localStorage.getItem(CLAVE('u-1'))).toBeNull();
    expect(result.current.activados).toBe(false);
  });

  it('guardado bien al abrir: sale encendido y pide el número', async () => {
    conLaApp('concedido');
    render(<Prueba />);
    await espera();
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(result.current.activados).toBe(true);
    expect(refrescaIcono).toHaveBeenCalled();
  });

  it('M2: A sale y entra B (con los suyos apagados) antes del PUT: no se manda nada', async () => {
    conLaApp('concedido');
    apaga('u-2');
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

  it('#6: entra B (apagados) con el PUT de A en vuelo: nadie más es dueño del token, se quita', async () => {
    conLaApp('concedido');
    apaga('u-2');
    let suelta;
    registrar.mockReturnValueOnce(new Promise((r) => (suelta = r)));
    const { rerender } = render(<Prueba />);
    await espera();
    sesion = { user: { id: 'u-2' } };
    rerender(<Prueba />);
    await act(async () => {
      suelta();
    });
    expect(quitar).toHaveBeenCalledTimes(1);
  });

  it('#6: entra B (encendido) con el PUT de A en vuelo: el de A, al acabar tarde, no quita el de B', async () => {
    conLaApp('concedido');
    let suelta;
    registrar.mockReturnValueOnce(new Promise((r) => (suelta = r)));
    const { rerender } = render(<Prueba />);
    await espera();
    sesion = { user: { id: 'u-2' } };
    rerender(<Prueba />);
    await espera();
    // B ya mandó el suyo
    expect(registrar).toHaveBeenCalledTimes(2);
    await act(async () => {
      suelta();
    });
    expect(quitar).not.toHaveBeenCalled();
    const { result } = renderHook(() => useAvisosDelMovil());
    await espera();
    expect(result.current.activados).toBe(true);
  });

  it('M2: desmontado y vuelto a montar con la misma cuenta (StrictMode): el primero no quita el token', async () => {
    conLaApp('concedido');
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
});
