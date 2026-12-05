import { describe, it, expect, vi, beforeEach } from 'vitest';
// Como en la app: la respuesta de la interfaz al transporte, registrada antes de nada
import './interfazDelTransporte';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Lo que se borra de la cuenta en un cierre duro (revocación, sesión caducada,
 * CSRF). `infrastructure/http/deviceRevocationLogout` no importa los servicios
 * que guardan cosas de la cuenta (infrastructure/http no importa services):
 * tiene un registro de limpiezas y este módulo de la composition root lo rellena.
 *
 * Si el registro se queda sin rellenar no falla nada a la vista: la siguiente
 * persona que entre en ese móvil vería las partidas sin cobertura, el modal del
 * hándicap, el número de Actividad o, sin cobertura, el nombre y el correo de la
 * cuenta anterior. Por eso se vigila aquí que main.jsx lo cargue el primero y
 * que estén las cuatro.
 */

const orden = vi.hoisted(() => []);
vi.mock('../services/loUltimoConocido', () => ({
  olvidaLoDeEstaCuenta: vi.fn(() => orden.push('loUltimoConocido')),
}));
vi.mock('../utils/anotacionEnCurso', () => ({
  olvidaLaAnotacionEnCurso: vi.fn(() => orden.push('anotacionEnCurso')),
}));
vi.mock('../services/refrescoDeHandicapApuntes', () => ({
  olvidaElRefrescoDeHandicap: vi.fn(() => orden.push('refrescoDeHandicap')),
}));
vi.mock('../services/novedadesDeActividad', () => ({
  olvidaLasNovedades: vi.fn(() => orden.push('novedades')),
}));
vi.mock('../services/sesionCompartida', async (original) => ({
  ...(await original()),
  olvidaLaCopiaParaArrancarSinCobertura: vi.fn(() =>
    orden.push('sesionConocida'),
  ),
}));
vi.mock('../services/marcadoresVistos', () => ({
  olvidaLosMarcadores: vi.fn(() => orden.push('marcadores')),
}));
vi.mock('../services/preferenciasConocidas', () => ({
  olvidaLasPreferencias: vi.fn(() => orden.push('preferencias')),
}));
vi.mock('../services/registrosDeAvisos', () => ({
  olvidaLosRegistrosDeAvisos: vi.fn(() => orden.push('registrosDeAvisos')),
}));
vi.mock('../utils/avisosDelMovil', () => ({
  ponElNumeroEnElIcono: vi.fn((n) => orden.push(`icono:${n}`)),
}));
vi.mock('../utils/toast', () => ({
  default: {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
    dismiss: vi.fn(),
  },
}));
vi.mock('../utils/sentryHelpers', () => ({ clearUserContext: vi.fn() }));
vi.mock('i18next', () => ({ default: { t: vi.fn((clave) => clave) } }));

await import('./limpiezaAlCerrarLaSesion');
const { limpiaLaCuenta, handleDeviceRevocationLogout } =
  await import('../infrastructure/http/deviceRevocationLogout');
const { olvidaElCierreDeEstaCarga } =
  await import('../utils/cierreDeEstaCarga');
const { anotaLaCuentaDeEstaPestana, olvidaLaCuentaDeEstaPestana } =
  await import('../utils/vueltaTrasEntrar');

describe('limpiezaAlCerrarLaSesion', () => {
  beforeEach(() => {
    orden.length = 0;
    olvidaElCierreDeEstaCarga();
    vi.stubGlobal('localStorage', {
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });
    delete globalThis.window.location;
    globalThis.window.location = { href: '', pathname: '/dashboard' };
    olvidaLaCuentaDeEstaPestana();
    anotaLaCuentaDeEstaPestana('u-1');
  });

  it('main.jsx lo importa el primero, antes que nada que pueda cerrar la sesión', () => {
    const main = readFileSync(
      resolve(globalThis.process.cwd(), 'src/main.jsx'),
      'utf8',
    );
    const primerImport = main
      .split('\n')
      .find((linea) => linea.startsWith('import '));

    expect(primerImport).toBe(
      "import './composition/limpiezaAlCerrarLaSesion';",
    );
  });

  it('limpiaLaCuenta borra las cinco cosas de la cuenta, en el orden de siempre (C1: también la anotación en curso)', () => {
    limpiaLaCuenta();

    expect(orden).toEqual([
      'loUltimoConocido',
      'refrescoDeHandicap',
      'novedades',
      'sesionConocida',
      'anotacionEnCurso',
      'marcadores',
      'preferencias',
      'registrosDeAvisos',
      'icono:0',
    ]);
  });

  it('un cierre forzado de verdad (dispositivo revocado) las ejecuta', () => {
    vi.useFakeTimers();
    try {
      handleDeviceRevocationLogout();
    } finally {
      vi.useRealTimers();
    }

    expect(orden).toEqual([
      'loUltimoConocido',
      'refrescoDeHandicap',
      'novedades',
      'sesionConocida',
      'anotacionEnCurso',
      'marcadores',
      'preferencias',
      'registrosDeAvisos',
      'icono:0',
    ]);
  });
});
