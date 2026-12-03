import { describe, it, expect } from 'vitest';
import { faltaElNombre } from './nombreDeLaCuenta';

/**
 * Si a la cuenta le falta el nombre o los apellidos (ADR-016).
 *
 *   #   cuenta                                  | falta
 *   ----|-----------------------------------------|------
 *   N1  null / undefined                        | no
 *   N2  DTO con los dos                         | no
 *   N3  DTO con uno vacío o en blanco           | sí
 *   N4  DTO con null                            | sí
 *   N5  DTO sin los campos (backend antiguo)    | no
 *   N6  entidad (firstName) vacía               | sí
 *   N7  entidad con los dos                     | no
 */
describe('faltaElNombre', () => {
  it.each([
    [null, false],
    [undefined, false],
    [{ first_name: 'Ana', last_name: 'Pérez' }, false],
    [{ first_name: '', last_name: 'Pérez' }, true],
    [{ first_name: 'Ana', last_name: '   ' }, true],
    [{ first_name: null, last_name: 'Pérez' }, true],
    [{ id: 'u' }, false],
    [{ firstName: '', lastName: 'Pérez' }, true],
    [{ firstName: 'Ana', lastName: 'Pérez' }, false],
  ])('%o → %s', (cuenta, esperado) => {
    expect(faltaElNombre(cuenta)).toBe(esperado);
  });
});
