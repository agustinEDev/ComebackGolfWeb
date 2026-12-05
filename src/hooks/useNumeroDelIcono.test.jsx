import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router';

const numero = vi.fn();
vi.mock('../composition', () => ({
  getAppBadgeUseCase: { execute: (...a) => numero(...a) },
}));
// Quién tiene la sesión: el número es de su cuenta
const sesion = vi.hoisted(() => ({ cuenta: 'u-1' }));
vi.mock('../services/sesionCompartida', () => ({
  cuentaDeLaSesion: () => sesion.cuenta,
}));

const {
  useNumeroDelIcono,
  refrescaElNumeroDelIcono,
  reiniciaElNumeroDelIcono,
} = await import('./useNumeroDelIcono');
const { olvidaLasNovedades, ponLasNovedadesACero } =
  await import('../services/novedadesDeActividad');
const { apuntaLaEleccion, olvidaLaMemoriaDeLasElecciones } =
  await import('../utils/preferenciaDeAvisos');

const UA_DE_LA_APP = 'Mozilla/5.0 (iPhone) AppleWebKit ComebackGolfApp/1.1';
let plugin;
const conLaApp = (permiso = 'concedido') => {
  plugin = {
    estado: vi.fn().mockResolvedValue({ permiso }),
    pide: vi.fn(),
    ponNumero: vi.fn(),
  };
  vi.stubGlobal('navigator', {
    ...globalThis.navigator,
    userAgent: UA_DE_LA_APP,
  });
  vi.stubGlobal('Capacitor', { Plugins: { AvisosDelMovil: plugin } });
};

let ir;
const Prueba = () => {
  useNumeroDelIcono();
  ir = useNavigate();
  return null;
};
const monta = () =>
  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route path="*" element={<Prueba />} />
      </Routes>
    </MemoryRouter>,
  );

const espera = () => act(async () => {});

describe('el número del icono (casos 8 y 9)', () => {
  beforeEach(() => {
    reiniciaElNumeroDelIcono();
    olvidaLaMemoriaDeLasElecciones();
    sesion.cuenta = 'u-1';
    const datos = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k) => (datos.has(k) ? datos.get(k) : null),
      setItem: (k, v) => datos.set(k, String(v)),
      removeItem: (k) => datos.delete(k),
    });
    numero.mockReset().mockResolvedValue(6);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('fuera de la app no pide nada', async () => {
    monta();
    await espera();
    expect(numero).not.toHaveBeenCalled();
  });

  it('al abrir, el número de la API va al icono', async () => {
    conLaApp();
    monta();
    await espera();
    expect(numero).toHaveBeenCalledTimes(1);
    expect(plugin.ponNumero).toHaveBeenCalledWith({ numero: 6 });
  });

  const vuelveALaApp = () =>
    act(async () => {
      Object.defineProperty(globalThis.document, 'visibilityState', {
        configurable: true,
        get: () => 'visible',
      });
      globalThis.document.dispatchEvent(
        new globalThis.Event('visibilitychange'),
      );
    });

  it('M1: al volver a la app se vuelve a pedir, como mucho cada 10 s', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-05T10:00:00Z'));
    conLaApp();
    monta();
    await espera();
    expect(numero).toHaveBeenCalledTimes(1);
    // Salir y volver enseguida (o el iPhone que lo dispara varias veces): nada
    await vuelveALaApp();
    vi.setSystemTime(new Date('2026-12-05T10:00:09Z'));
    await vuelveALaApp();
    expect(numero).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date('2026-12-05T10:00:10Z'));
    await vuelveALaApp();
    expect(numero).toHaveBeenCalledTimes(2);
  });

  it('M1: lo que pide Actividad al darse por vista no espera', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-05T10:00:00Z'));
    conLaApp();
    monta();
    await espera();
    await act(async () => {
      await refrescaElNumeroDelIcono();
    });
    expect(numero).toHaveBeenCalledTimes(2);
  });

  it('al navegar, como mucho una vez cada 15 s', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-05T10:00:00Z'));
    conLaApp();
    monta();
    await espera();
    await act(async () => ir('/feed'));
    expect(numero).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date('2026-12-05T10:00:16Z'));
    await act(async () => ir('/friends'));
    expect(numero).toHaveBeenCalledTimes(2);
  });

  it('una petición a la vez', async () => {
    conLaApp();
    const a = refrescaElNumeroDelIcono();
    const b = refrescaElNumeroDelIcono();
    expect(a).toBe(b);
    await a;
    expect(numero).toHaveBeenCalledTimes(1);
  });

  it('cerrar sesión: un número que llega tarde no lo pisa (el 0 lo pone la limpieza)', async () => {
    conLaApp();
    let suelta;
    numero.mockReturnValueOnce(new Promise((r) => (suelta = r)));
    const enCurso = refrescaElNumeroDelIcono();
    olvidaLasNovedades();
    suelta(9);
    await enCurso;
    expect(plugin.ponNumero).not.toHaveBeenCalledWith({ numero: 9 });
  });

  it('si la API falla, el icono se queda como estaba', async () => {
    conLaApp();
    numero.mockRejectedValueOnce(new Error('red'));
    await refrescaElNumeroDelIcono();
    expect(plugin.ponNumero).not.toHaveBeenCalled();
  });

  it('hallazgo 1: Actividad se da por vista con una petición en vuelo: al acabar sale otra y gana el número nuevo', async () => {
    conLaApp();
    let sueltaLaVieja;
    numero
      .mockReturnValueOnce(new Promise((r) => (sueltaLaVieja = r)))
      .mockResolvedValueOnce(2);
    const vieja = refrescaElNumeroDelIcono();
    // La vieja ya está pidiendo el número
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    expect(numero).toHaveBeenCalledTimes(1);
    ponLasNovedadesACero();
    const nueva = refrescaElNumeroDelIcono();
    // No se junta con la de antes: es de otra generación
    expect(nueva).not.toBe(vieja);
    // Y sale DESPUÉS de la vieja, no a la vez
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    expect(numero).toHaveBeenCalledTimes(1);
    sueltaLaVieja(7);
    await vieja;
    await nueva;
    expect(numero).toHaveBeenCalledTimes(2);
    expect(plugin.ponNumero).not.toHaveBeenCalledWith({ numero: 7 });
    expect(plugin.ponNumero).toHaveBeenLastCalledWith({ numero: 2 });
  });

  it('hallazgo 1: dentro de la misma generación se sigue juntando en una', async () => {
    conLaApp();
    const a = refrescaElNumeroDelIcono();
    const b = refrescaElNumeroDelIcono();
    expect(a).toBe(b);
    await a;
    expect(numero).toHaveBeenCalledTimes(1);
  });

  // #1 (Agustín, 5 dic 2026): el número solo para una cuenta con los avisos
  // encendidos en este móvil (por defecto, con el permiso concedido)
  it('#1: con los avisos apagados por esta cuenta, ni se pide ni se pinta', async () => {
    conLaApp();
    apuntaLaEleccion('u-1', 'apagados');
    await refrescaElNumeroDelIcono();
    expect(numero).not.toHaveBeenCalled();
    expect(plugin.ponNumero).not.toHaveBeenCalled();
    // Ni se pregunta al plugin
    expect(plugin.estado).not.toHaveBeenCalled();
  });

  it('#1: sin el permiso del sistema concedido, tampoco', async () => {
    conLaApp('sin_preguntar');
    await refrescaElNumeroDelIcono();
    expect(numero).not.toHaveBeenCalled();
  });

  it('#1: por defecto (sin elección) y con permiso, sí', async () => {
    conLaApp();
    await refrescaElNumeroDelIcono();
    expect(plugin.ponNumero).toHaveBeenCalledWith({ numero: 6 });
  });

  it('#1: apagados con una petición en vuelo: su número ya no se pinta', async () => {
    conLaApp();
    let suelta;
    numero.mockReturnValueOnce(new Promise((r) => (suelta = r)));
    const enCurso = refrescaElNumeroDelIcono();
    await Promise.resolve();
    await Promise.resolve();
    apuntaLaEleccion('u-1', 'apagados');
    suelta(5);
    await enCurso;
    expect(plugin.ponNumero).not.toHaveBeenCalledWith({ numero: 5 });
  });

  it('#9: cambia la cuenta con la de A en vuelo: la de A no pinta y se pide la de B', async () => {
    conLaApp();
    let sueltaA;
    numero
      .mockReturnValueOnce(new Promise((r) => (sueltaA = r)))
      .mockResolvedValueOnce(3);
    const deA = refrescaElNumeroDelIcono();
    await Promise.resolve();
    await Promise.resolve();
    sesion.cuenta = 'u-2';
    const deB = refrescaElNumeroDelIcono();
    expect(deB).not.toBe(deA);
    sueltaA(8);
    await deA;
    await deB;
    expect(plugin.ponNumero).not.toHaveBeenCalledWith({ numero: 8 });
    expect(plugin.ponNumero).toHaveBeenLastCalledWith({ numero: 3 });
  });
});
