import { describe, it, expect } from 'vitest';
import { fichaFederativa } from './FichaFederativa';

describe('fichaFederativa (23 dic 2026)', () => {
  it('V1: traduce una ficha completa', () => {
    expect(
      fichaFederativa({
        licence: 'GC01234567',
        full_name: 'LUCAS MATEO PRADO TORRES CALVO',
        club: 'CLUB DE PRUEBA',
        federation: 'CANARIAS',
        handicap: 14.2,
      }),
    ).toEqual({
      licence: 'GC01234567',
      fullName: 'LUCAS MATEO PRADO TORRES CALVO',
      club: 'CLUB DE PRUEBA',
      federation: 'CANARIAS',
      handicap: 14.2,
    });
  });

  it('V2: lo que falta queda en null (o nombre vacío), no en undefined', () => {
    expect(fichaFederativa({ licence: 'GC01234567' })).toEqual({
      licence: 'GC01234567',
      fullName: '',
      club: null,
      federation: null,
      handicap: null,
    });
  });

  it('V3: un club o una federación en blanco es no tenerlos', () => {
    const ficha = fichaFederativa({
      licence: 'GC01234567',
      club: '',
      federation: '',
    });
    expect(ficha.club).toBeNull();
    expect(ficha.federation).toBeNull();
  });

  it('V4: un hándicap que no es un número no se enseña; el 0 sí', () => {
    expect(
      fichaFederativa({ licence: 'GC01234567', handicap: '14,2' }).handicap,
    ).toBeNull();
    expect(
      fichaFederativa({ licence: 'GC01234567', handicap: 0 }).handicap,
    ).toBe(0);
  });

  it.each([
    [null],
    [undefined],
    ['GC01234567'],
    [{}],
    [{ licence: '' }],
    [{ licence: 1234567 }],
  ])('V5: sin licencia (%j) no hay ficha', (dato) => {
    expect(fichaFederativa(dato)).toBeNull();
  });
});
