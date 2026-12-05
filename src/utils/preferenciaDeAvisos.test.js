import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  aplazaLaTarjeta,
  laTarjetaEstaAplazada,
  apuntaQueLosApago,
  losApagoAqui,
  DIAS_DE_AHORA_NO,
} from './preferenciaDeAvisos';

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

describe('«Ahora no» de la tarjeta de los avisos (caso 5)', () => {
  beforeEach(() => vi.stubGlobal('localStorage', almacen()));
  afterEach(() => vi.unstubAllGlobals());

  it('son 30 días', () => {
    expect(DIAS_DE_AHORA_NO).toBe(30);
  });

  it('sin pulsarlo no está aplazada', () => {
    expect(laTarjetaEstaAplazada(AHORA)).toBe(false);
  });

  it('aplazada justo hasta los 30 días, ni uno más', () => {
    aplazaLaTarjeta(AHORA);
    expect(laTarjetaEstaAplazada(AHORA)).toBe(true);
    expect(laTarjetaEstaAplazada(AHORA + 30 * DIA - 1)).toBe(true);
    expect(laTarjetaEstaAplazada(AHORA + 30 * DIA)).toBe(false);
    expect(laTarjetaEstaAplazada(AHORA + 31 * DIA)).toBe(false);
  });

  it('una fecha guardada en el futuro (reloj cambiado) no la esconde para siempre', () => {
    aplazaLaTarjeta(AHORA + 400 * DIA);
    expect(laTarjetaEstaAplazada(AHORA)).toBe(false);
  });

  it('lo guardado que no es una fecha no aplaza nada', () => {
    globalThis.localStorage.setItem('comebackgolf-avisos-ahora-no', 'hola');
    expect(laTarjetaEstaAplazada(AHORA)).toBe(false);
  });

  it('sin almacenamiento (ventana privada) no revienta: se enseña', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {
        throw new Error('bloqueado');
      },
      removeItem: () => {
        throw new Error('bloqueado');
      },
    });
    expect(() => aplazaLaTarjeta(AHORA)).not.toThrow();
    expect(laTarjetaEstaAplazada(AHORA)).toBe(false);
    expect(() => apuntaQueLosApago(true, 'u-1')).not.toThrow();
    expect(losApagoAqui('u-1')).toBe(false);
  });
});

describe('los avisos apagados: por cuenta y por móvil (caso 7)', () => {
  beforeEach(() => vi.stubGlobal('localStorage', almacen()));
  afterEach(() => vi.unstubAllGlobals());

  it('se apunta y se quita, para esa cuenta', () => {
    expect(losApagoAqui('u-1')).toBe(false);
    apuntaQueLosApago(true, 'u-1');
    expect(losApagoAqui('u-1')).toBe(true);
    apuntaQueLosApago(false, 'u-1');
    expect(losApagoAqui('u-1')).toBe(false);
  });

  it('otra cuenta en el mismo móvil tiene lo suyo', () => {
    apuntaQueLosApago(true, 'u-1');
    expect(losApagoAqui('u-2')).toBe(false);
    apuntaQueLosApago(true, 'u-2');
    apuntaQueLosApago(false, 'u-1');
    expect(losApagoAqui('u-2')).toBe(true);
    expect(losApagoAqui('u-1')).toBe(false);
  });

  it('la clave lleva la cuenta', () => {
    apuntaQueLosApago(true, 'u-1');
    expect(
      globalThis.localStorage.getItem('comebackgolf-avisos-apagados:u-1'),
    ).toBe('1');
    expect(
      globalThis.localStorage.getItem('comebackgolf-avisos-apagados'),
    ).toBeNull();
  });

  it('sin cuenta no se apunta ni se lee nada', () => {
    apuntaQueLosApago(true, null);
    apuntaQueLosApago(true, undefined);
    apuntaQueLosApago(true, '');
    expect(losApagoAqui(null)).toBe(false);
    expect(losApagoAqui('')).toBe(false);
    expect(globalThis.localStorage.setItem).not.toHaveBeenCalled();
  });
});
