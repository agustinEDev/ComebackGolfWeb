import { describe, it, expect } from 'vitest';
import { puedeVerLoDeDentro } from './puedeVerLoDeDentro';

/**
 * Quién puede pedir lo que cuelga de un torneo, con la regla de la API para un
 * privado (12 dic 2026): aprobada o invitada, o sin inscripción; quien solo
 * pidió entrar o está fuera, no.
 */
describe('puedeVerLoDeDentro', () => {
  it.each([['APPROVED'], ['INVITED'], [null], [undefined]])(
    '%s: sí',
    (enrollment_status) => {
      expect(puedeVerLoDeDentro({ enrollment_status })).toBe(true);
    },
  );

  it.each([['REQUESTED'], ['REJECTED'], ['CANCELLED'], ['WITHDRAWN']])(
    '%s: no',
    (enrollment_status) => {
      expect(puedeVerLoDeDentro({ enrollment_status })).toBe(false);
    },
  );
});
