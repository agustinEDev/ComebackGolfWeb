import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  guardaLaEntradaPorEnlace,
  rutaDeLaEntradaPorEnlace,
  olvidaLaEntradaPorEnlace,
  tomaLaEntradaPorEnlace,
} from './entradaPorEnlace';

/**
 * Quien abre un enlace de invitación sin sesión y pulsa «Crear cuenta»,
 * «Iniciar sesión» (o elige su hueco) deja apuntado que quería entrar: al
 * volver con sesión, la página del enlace completa la entrada sola.
 *
 *   #   | caso                                         | resultado
 *   ----|----------------------------------------------|-----------------------------
 *   G1  | guardar y mirar                              | solo el token
 *   G2  | guardar otra                                 | sustituye a la anterior
 *   G3  | token sin forma de uno                       | no se guarda; borra la anterior
 *   G4  | a los 30 min                                 | ya no vale y se borra; justo
 *       |                                              | antes, sí
 *   G5  | tomarla con su token                         | la da y se gasta
 *   G6  | tomarla con otro token                       | null, y la otra se queda
 *   G7  | sin sessionStorage (lanza)                   | ni guarda ni rompe: null
 *   G8  | contenido roto o manipulado en el almacén    | null y se borra
 *   G9  | la ruta a la que volver                      | /i/<token>, o null
 *   C1  | lo compartido (`tipo: 'c'`)                  | /c/<ref>, igual de caduco
 *   C2  | una referencia sin forma de una              | no se guarda
 *   C3  | tomarla: la de /c/ no es la de /i/           | solo con su tipo
 */
const A = 'AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_';
const B = 'ZyXwVuTsRqPoNmLkJiHgFe.ZyXwVuTsRqPoNmLkJiHgFe';
const T0 = 1_000_000;
const TREINTA_MINUTOS = 30 * 60 * 1000;

describe('la entrada por enlace pendiente', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('G1: guarda el token, y solo el token', () => {
    guardaLaEntradaPorEnlace({ token: A }, T0);
    expect(rutaDeLaEntradaPorEnlace(T0)).toBe(`/i/${A}`);
    expect(
      Object.keys(JSON.parse(sessionStorage.getItem('entrada_por_enlace'))),
    ).toEqual(['token', 'hasta']);
  });

  it('G2: guardar otra sustituye', () => {
    guardaLaEntradaPorEnlace({ token: A }, T0);
    guardaLaEntradaPorEnlace({ token: B }, T0);
    expect(rutaDeLaEntradaPorEnlace(T0)).toBe(`/i/${B}`);
  });

  it('G3: un token sin forma no se guarda, y la anterior se borra', () => {
    guardaLaEntradaPorEnlace({ token: A }, T0);
    guardaLaEntradaPorEnlace({ token: '../evil' }, T0);
    // Ni se escribe: no solo se descarta al leer
    expect(sessionStorage.getItem('entrada_por_enlace')).toBeNull();
    expect(rutaDeLaEntradaPorEnlace(T0)).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it('G4: caduca a los 30 minutos', () => {
    guardaLaEntradaPorEnlace({ token: A }, T0);
    expect(rutaDeLaEntradaPorEnlace(T0 + TREINTA_MINUTOS - 1)).not.toBeNull();
    expect(rutaDeLaEntradaPorEnlace(T0 + TREINTA_MINUTOS)).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it('G5: tomarla con su token la da y la gasta', () => {
    guardaLaEntradaPorEnlace({ token: A }, T0);
    expect(tomaLaEntradaPorEnlace(A, T0)).toEqual({ token: A });
    expect(rutaDeLaEntradaPorEnlace(T0)).toBeNull();
  });

  it('G6: con otro token no da nada y deja la suya', () => {
    guardaLaEntradaPorEnlace({ token: A }, T0);
    expect(tomaLaEntradaPorEnlace(B, T0)).toBeNull();
    expect(rutaDeLaEntradaPorEnlace(T0)).toBe(`/i/${A}`);
  });

  it('G7: sin sessionStorage no rompe', () => {
    vi.stubGlobal('sessionStorage', {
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
    expect(() => guardaLaEntradaPorEnlace({ token: A }, T0)).not.toThrow();
    expect(rutaDeLaEntradaPorEnlace(T0)).toBeNull();
    expect(tomaLaEntradaPorEnlace(A, T0)).toBeNull();
    expect(rutaDeLaEntradaPorEnlace(T0)).toBeNull();
    expect(() => olvidaLaEntradaPorEnlace()).not.toThrow();
  });

  it.each([
    ['no es JSON'],
    [JSON.stringify({ token: '//evil.com', hasta: T0 + 1000 })],
    [JSON.stringify({ token: A, hasta: 'mañana' })],
    [JSON.stringify(null)],
  ])('G8: %s no vale y se borra', (crudo) => {
    sessionStorage.setItem('entrada_por_enlace', crudo);
    expect(rutaDeLaEntradaPorEnlace(T0)).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it('G9: la ruta de vuelta', () => {
    expect(rutaDeLaEntradaPorEnlace(T0)).toBeNull();
    guardaLaEntradaPorEnlace({ token: A }, T0);
    expect(rutaDeLaEntradaPorEnlace(T0)).toBe(`/i/${A}`);
  });

  it('olvidarla la borra', () => {
    guardaLaEntradaPorEnlace({ token: A }, T0);
    olvidaLaEntradaPorEnlace();
    expect(rutaDeLaEntradaPorEnlace(T0)).toBeNull();
  });

  const REF = 'AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';

  it('C1: lo compartido vuelve a /c/<ref>, con la misma caducidad', () => {
    guardaLaEntradaPorEnlace({ token: REF, tipo: 'c' }, T0);
    expect(rutaDeLaEntradaPorEnlace(T0)).toBe(`/c/${REF}`);
    expect(rutaDeLaEntradaPorEnlace(T0 + TREINTA_MINUTOS - 1)).toBe(
      `/c/${REF}`,
    );
    expect(rutaDeLaEntradaPorEnlace(T0 + TREINTA_MINUTOS)).toBeNull();
  });

  it('C2: una referencia sin forma (o un token de /i/ como /c/) no se guarda', () => {
    guardaLaEntradaPorEnlace({ token: 'corta', tipo: 'c' }, T0);
    expect(rutaDeLaEntradaPorEnlace(T0)).toBeNull();
    guardaLaEntradaPorEnlace({ token: A, tipo: 'c' }, T0);
    expect(rutaDeLaEntradaPorEnlace(T0)).toBeNull();
    guardaLaEntradaPorEnlace({ token: REF, tipo: 'x' }, T0);
    expect(rutaDeLaEntradaPorEnlace(T0)).toBeNull();
  });

  it('C3: se toma solo con su tipo', () => {
    guardaLaEntradaPorEnlace({ token: REF, tipo: 'c' }, T0);
    expect(tomaLaEntradaPorEnlace(REF, T0, 'i')).toBeNull();
    expect(tomaLaEntradaPorEnlace(REF, T0, 'c')).toEqual({
      token: REF,
      tipo: 'c',
    });
    expect(rutaDeLaEntradaPorEnlace(T0)).toBeNull();
  });
});
