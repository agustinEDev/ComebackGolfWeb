import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { aplazaPorCuenta, sigueAplazado } from './aplazamientoPorCuenta';

const DIA = 24 * 60 * 60 * 1000;
const AHORA = Date.UTC(2026, 11, 5, 12);

const almacen = () => {
  const datos = new Map();
  return {
    getItem: vi.fn((k) => (datos.has(k) ? datos.get(k) : null)),
    setItem: vi.fn((k, v) => datos.set(k, String(v))),
    removeItem: vi.fn((k) => datos.delete(k)),
  };
};

describe('aplazamientoPorCuenta', () => {
  beforeEach(() => vi.stubGlobal('localStorage', almacen()));
  afterEach(() => vi.unstubAllGlobals());

  it('aplazado hasta el plazo, ni un instante más', () => {
    aplazaPorCuenta('p:', 'u-1', AHORA);
    expect(sigueAplazado('p:', 'u-1', 7, AHORA)).toBe(true);
    expect(sigueAplazado('p:', 'u-1', 7, AHORA + 7 * DIA - 1)).toBe(true);
    expect(sigueAplazado('p:', 'u-1', 7, AHORA + 7 * DIA)).toBe(false);
  });

  it('es de cada cuenta: la clave lleva su id', () => {
    aplazaPorCuenta('p:', 'u-1', AHORA);
    expect(sigueAplazado('p:', 'u-2', 7, AHORA)).toBe(false);
    expect(globalThis.localStorage.getItem('p:u-1')).toBe(String(AHORA));
  });

  it('una fecha futura o ilegible no aplaza', () => {
    aplazaPorCuenta('p:', 'u-1', AHORA + 100 * DIA);
    expect(sigueAplazado('p:', 'u-1', 7, AHORA)).toBe(false);
    globalThis.localStorage.setItem('p:u-1', 'hola');
    expect(sigueAplazado('p:', 'u-1', 7, AHORA)).toBe(false);
  });

  it('sin cuenta no se guarda ni se lee', () => {
    aplazaPorCuenta('p:', null, AHORA);
    aplazaPorCuenta('p:', '', AHORA);
    expect(globalThis.localStorage.setItem).not.toHaveBeenCalled();
    expect(sigueAplazado('p:', null, 7, AHORA)).toBe(false);
  });

  it('sin almacenamiento no revienta', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('x');
      },
      setItem: () => {
        throw new Error('x');
      },
    });
    expect(() => aplazaPorCuenta('p:', 'u-1', AHORA)).not.toThrow();
    expect(sigueAplazado('p:', 'u-1', 7, AHORA)).toBe(false);
  });
});
