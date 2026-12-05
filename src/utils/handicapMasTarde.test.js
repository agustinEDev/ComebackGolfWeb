import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  DIAS_DE_MAS_TARDE_DEL_HANDICAP,
  aplazaLaFilaDelHandicap,
  laFilaDelHandicapEstaAplazada,
} from './handicapMasTarde';

const DIA = 24 * 60 * 60 * 1000;
const AHORA = Date.UTC(2026, 11, 5, 12);

describe('«Más tarde» en la fila del hándicap (B)', () => {
  beforeEach(() => {
    const datos = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k) => (datos.has(k) ? datos.get(k) : null),
      setItem: (k, v) => datos.set(k, String(v)),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('son 7 días, para esa cuenta', () => {
    expect(DIAS_DE_MAS_TARDE_DEL_HANDICAP).toBe(7);
    aplazaLaFilaDelHandicap('u-1', AHORA);
    expect(laFilaDelHandicapEstaAplazada('u-1', AHORA + 7 * DIA - 1)).toBe(
      true,
    );
    expect(laFilaDelHandicapEstaAplazada('u-1', AHORA + 7 * DIA)).toBe(false);
    expect(laFilaDelHandicapEstaAplazada('u-2', AHORA)).toBe(false);
    expect(
      globalThis.localStorage.getItem('comebackgolf-handicap-mas-tarde:u-1'),
    ).toBe(String(AHORA));
  });
});
