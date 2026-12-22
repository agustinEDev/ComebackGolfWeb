import { describe, it, expect } from 'vitest';
import { Figura, figuraDelGolpe } from './figuraDelGolpe';

/**
 * La figura de un golpe (22 dic 2026: un solo código para toda la app, el de
 * las imágenes de WhatsApp).
 *
 *   golpes - par | figura
 *   -------------|--------------------------
 *   -2 o menos   | eagle (el hoyo en uno también)
 *   -1           | birdie
 *    0           | par
 *   +1           | bogey
 *   +2 o más     | doble bogey
 *   sin golpe    | ninguna
 *   sin par      | ninguna
 */
describe('figuraDelGolpe', () => {
  it.each([
    [1, 3, Figura.EAGLE],
    [2, 5, Figura.EAGLE],
    [3, 5, Figura.EAGLE],
    [3, 4, Figura.BIRDIE],
    [4, 4, Figura.PAR],
    [5, 4, Figura.BOGEY],
    [6, 4, Figura.DOBLE_BOGEY],
    [9, 3, Figura.DOBLE_BOGEY],
  ])('%i golpes en un par %i: %s', (golpes, par, figura) => {
    expect(figuraDelGolpe(golpes, par)).toBe(figura);
  });

  it.each([
    [null, 4],
    [undefined, 4],
    [4, null],
    [4, undefined],
  ])('sin golpe o sin par (%s, %s) no hay figura', (golpes, par) => {
    expect(figuraDelGolpe(golpes, par)).toBeNull();
  });
});
