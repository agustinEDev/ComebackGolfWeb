import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  apuntaElCodigoPedido,
  haceCuantoSePidioElCodigo,
  olvidaElCodigoPedido,
  VIDA_DEL_CODIGO_MS,
} from './codigoDeConfirmacionPedido';

/**
 * Cuándo se pidió el código del correo, por cuenta (ADR-061): al abrir otra vez la
 * ventana en sus 10 minutos, se va directa al campo del código.
 *
 *   #   situación                                   | se espera
 *   G1  apuntado hace 3 min                         | 3 min
 *   G2  apuntado hace 10 min o más                  | null (y se borra)
 *   G3  otra cuenta                                 | null
 *   G4  olvidado                                    | null
 *   G5  sessionStorage que lanza (al leer o escribir)| null, sin romper
 *   G6  lo guardado no es un número, o es futuro    | null
 *   G7  sin cuenta                                  | ni apunta ni lee
 */
const AHORA = 1_800_000_000_000;

describe('codigoDeConfirmacionPedido', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('G1 Dado un código pedido hace 3 min, Cuando se pregunta, Entonces 3 min', () => {
    apuntaElCodigoPedido('u1', AHORA - 180_000);

    expect(haceCuantoSePidioElCodigo('u1', AHORA)).toBe(180_000);
  });

  it('G2 Dado uno de hace 10 min, Cuando se pregunta, Entonces ya no vale y se borra', () => {
    apuntaElCodigoPedido('u1', AHORA - VIDA_DEL_CODIGO_MS);

    expect(haceCuantoSePidioElCodigo('u1', AHORA)).toBeNull();
    expect(sessionStorage.length).toBe(0);
    expect(VIDA_DEL_CODIGO_MS).toBe(600_000);
  });

  it('G3 Dado uno de otra cuenta, Cuando se pregunta, Entonces nada', () => {
    apuntaElCodigoPedido('u1', AHORA);

    expect(haceCuantoSePidioElCodigo('u2', AHORA)).toBeNull();
  });

  it('G4 Dado uno olvidado, Cuando se pregunta, Entonces nada', () => {
    apuntaElCodigoPedido('u1', AHORA);
    olvidaElCodigoPedido('u1');

    expect(haceCuantoSePidioElCodigo('u1', AHORA)).toBeNull();
  });

  it('G5 Dado un sessionStorage que lanza, Cuando se usa, Entonces no rompe', () => {
    const roto = {
      getItem: () => {
        throw new Error('x');
      },
      setItem: () => {
        throw new Error('x');
      },
      removeItem: () => {
        throw new Error('x');
      },
    };
    vi.stubGlobal('sessionStorage', roto);

    expect(() => apuntaElCodigoPedido('u1', AHORA)).not.toThrow();
    expect(() => olvidaElCodigoPedido('u1')).not.toThrow();
    expect(haceCuantoSePidioElCodigo('u1', AHORA)).toBeNull();
  });

  it.each([['basura'], [String(AHORA + 60_000)]])(
    'G6 Dado lo guardado %s, Cuando se pregunta, Entonces nada',
    (guardado) => {
      apuntaElCodigoPedido('u1', AHORA);
      const clave = sessionStorage.key(0);
      sessionStorage.setItem(clave, guardado);

      expect(haceCuantoSePidioElCodigo('u1', AHORA)).toBeNull();
    },
  );

  it('G7 Sin cuenta, ni apunta ni lee', () => {
    apuntaElCodigoPedido(undefined, AHORA);

    expect(sessionStorage.length).toBe(0);
    expect(haceCuantoSePidioElCodigo(undefined, AHORA)).toBeNull();
  });
});
