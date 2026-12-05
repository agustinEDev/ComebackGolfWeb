import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  aplazaPorCuenta,
  sigueAplazado,
  claveDeLaCuenta,
  huellaDeLaCuenta,
  borraPorCuenta,
} from './aplazamientoPorCuenta';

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

  it('es de cada cuenta: la clave lleva la huella de su id, no el id', () => {
    aplazaPorCuenta('p:', 'u-1', AHORA);
    expect(sigueAplazado('p:', 'u-2', 7, AHORA)).toBe(false);
    expect(
      globalThis.localStorage.getItem(`p:${huellaDeLaCuenta('u-1')}`),
    ).toBe(String(AHORA));
    expect(globalThis.localStorage.getItem('p:u-1')).toBeNull();
  });

  it('B5: la huella es corta, estable, distinta por cuenta y no deja ver el id', () => {
    const id = '550e8400-e29b-41d4-a716-446655440001';
    const huella = huellaDeLaCuenta(id);
    expect(huella).toBe(huellaDeLaCuenta(id));
    expect(huella).toMatch(/^[0-9a-z]{6,12}$/);
    expect(huella).not.toContain('550e8400');
    expect(huellaDeLaCuenta('550e8400-e29b-41d4-a716-446655440002')).not.toBe(
      huella,
    );
    expect(claveDeLaCuenta('p:', id)).toBe(`p:${huella}`);
    expect(claveDeLaCuenta('p:', '')).toBeNull();
  });

  it('B5: borrar lo de una cuenta no toca lo de otra', () => {
    aplazaPorCuenta('p:', 'u-1', AHORA);
    aplazaPorCuenta('p:', 'u-2', AHORA);
    borraPorCuenta('p:', 'u-1');
    expect(sigueAplazado('p:', 'u-1', 7, AHORA)).toBe(false);
    expect(sigueAplazado('p:', 'u-2', 7, AHORA)).toBe(true);
    expect(() => borraPorCuenta('p:', null)).not.toThrow();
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
