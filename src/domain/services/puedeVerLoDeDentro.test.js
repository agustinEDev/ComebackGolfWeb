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

  // Quien lo organiza (o un admin) lo ve siempre, aunque su fila de jugador
  // esté retirada o cancelada
  it.each([['WITHDRAWN'], ['CANCELLED'], ['REJECTED'], ['REQUESTED']])(
    'el creador con %s: sí',
    (enrollment_status) => {
      expect(
        puedeVerLoDeDentro(
          { enrollment_status, creatorId: 'u-1' },
          { userId: 'u-1' },
        ),
      ).toBe(true);
    },
  );

  it('un admin con WITHDRAWN: sí', () => {
    expect(
      puedeVerLoDeDentro(
        { enrollment_status: 'WITHDRAWN', creatorId: 'otro' },
        { userId: 'u-1', esAdmin: true },
      ),
    ).toBe(true);
  });

  it('otro jugador retirado, aunque haya creador: no', () => {
    expect(
      puedeVerLoDeDentro(
        { enrollment_status: 'WITHDRAWN', creatorId: 'otro' },
        { userId: 'u-1' },
      ),
    ).toBe(false);
  });
});
