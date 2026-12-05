import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { olvidaLoDeLaCuentaEnEsteMovil } from './loDeLaCuentaEnEsteMovil';
import {
  apuntaLaEleccion,
  aplazaLaTarjeta,
  eleccionDeAvisos,
  laTarjetaEstaAplazada,
} from './preferenciaDeAvisos';
import {
  aplazaLaFilaDelHandicap,
  laFilaDelHandicapEstaAplazada,
} from './handicapMasTarde';

const AHORA = Date.UTC(2026, 11, 5, 12);

describe('olvidaLoDeLaCuentaEnEsteMovil (B5)', () => {
  beforeEach(() => {
    const datos = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k) => (datos.has(k) ? datos.get(k) : null),
      setItem: (k, v) => datos.set(k, String(v)),
      removeItem: (k) => datos.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('borra las tres cosas de esa cuenta y deja las de otra', () => {
    for (const cuenta of ['u-1', 'u-2']) {
      apuntaLaEleccion(cuenta, 'apagados');
      aplazaLaTarjeta(cuenta, AHORA);
      aplazaLaFilaDelHandicap(cuenta, AHORA);
    }
    olvidaLoDeLaCuentaEnEsteMovil('u-1');
    expect(eleccionDeAvisos('u-1')).toBeNull();
    expect(laTarjetaEstaAplazada('u-1', AHORA)).toBe(false);
    expect(laFilaDelHandicapEstaAplazada('u-1', AHORA)).toBe(false);
    expect(eleccionDeAvisos('u-2')).toBe('apagados');
    expect(laTarjetaEstaAplazada('u-2', AHORA)).toBe(true);
    expect(laFilaDelHandicapEstaAplazada('u-2', AHORA)).toBe(true);
  });
});
