import { describe, it, expect } from 'vitest';
import {
  normalizaIdioma,
  decideElIdioma,
  zonaQueGuardar,
  zonaQueSePuedeMandar,
} from './preferenciasDeLaCuenta';

describe('normalizaIdioma', () => {
  it.each([
    ['es', 'es'],
    ['en', 'en'],
    ['ES', 'es'],
    ['es-ES', 'es'],
    ['en_GB', 'en'],
    [' en-US ', 'en'],
  ])('%s -> %s', (entrada, salida) => {
    expect(normalizaIdioma(entrada)).toBe(salida);
  });

  it.each([['fr'], ['fr-FR'], [''], [null], [undefined], [42], ['esp']])(
    'lo que no es es ni en (%s) no es un idioma de la cuenta',
    (entrada) => {
      expect(normalizaIdioma(entrada)).toBeNull();
    },
  );
});

describe('decideElIdioma (caso 1 de la tabla)', () => {
  it('la cuenta con otro idioma manda: la interfaz cambia y no se guarda nada', () => {
    expect(
      decideElIdioma({ idiomaDeLaCuenta: 'en', idiomaDeLaInterfaz: 'es' }),
    ).toEqual({ ponEnLaInterfaz: 'en', guardaEnLaCuenta: null });
  });

  it('la cuenta con el mismo idioma: nada que hacer', () => {
    expect(
      decideElIdioma({ idiomaDeLaCuenta: 'es', idiomaDeLaInterfaz: 'es-ES' }),
    ).toEqual({ ponEnLaInterfaz: null, guardaEnLaCuenta: null });
  });

  it('la cuenta sin idioma: se le guarda el de la interfaz, normalizado', () => {
    expect(
      decideElIdioma({ idiomaDeLaCuenta: null, idiomaDeLaInterfaz: 'en-GB' }),
    ).toEqual({ ponEnLaInterfaz: null, guardaEnLaCuenta: 'en' });
  });

  it('una cuenta con un idioma que no se conoce cuenta como sin idioma', () => {
    expect(
      decideElIdioma({ idiomaDeLaCuenta: 'fr', idiomaDeLaInterfaz: 'es' }),
    ).toEqual({ ponEnLaInterfaz: null, guardaEnLaCuenta: 'es' });
  });

  it('sin idioma en ninguno de los dos, nada', () => {
    expect(
      decideElIdioma({ idiomaDeLaCuenta: null, idiomaDeLaInterfaz: 'fr' }),
    ).toEqual({ ponEnLaInterfaz: null, guardaEnLaCuenta: null });
  });
});

describe('zonaQueGuardar (caso 3 de la tabla)', () => {
  it('solo si es distinta de la guardada', () => {
    expect(
      zonaQueGuardar({
        zonaDeLaCuenta: 'Europe/Madrid',
        zonaDelDispositivo: 'Europe/Madrid',
      }),
    ).toBeNull();
    expect(
      zonaQueGuardar({
        zonaDeLaCuenta: 'Europe/Madrid',
        zonaDelDispositivo: 'America/Mexico_City',
      }),
    ).toBe('America/Mexico_City');
  });

  it('la cuenta sin zona: se guarda la del dispositivo', () => {
    expect(
      zonaQueGuardar({
        zonaDeLaCuenta: null,
        zonaDelDispositivo: 'Asia/Tokyo',
      }),
    ).toBe('Asia/Tokyo');
  });

  it('la mayúscula cuenta: es otra zona para el servidor', () => {
    expect(
      zonaQueGuardar({
        zonaDeLaCuenta: 'europe/madrid',
        zonaDelDispositivo: 'Europe/Madrid',
      }),
    ).toBe('Europe/Madrid');
  });

  it.each([[''], [null], [undefined], ['x'.repeat(65)], [7]])(
    'el dispositivo sin una zona que se pueda mandar (%s): nada',
    (zona) => {
      expect(
        zonaQueGuardar({ zonaDeLaCuenta: null, zonaDelDispositivo: zona }),
      ).toBeNull();
    },
  );
});

describe('zonaQueSePuedeMandar', () => {
  it('un texto de 1 a 64, tal cual', () => {
    expect(zonaQueSePuedeMandar('Europe/Madrid')).toBe('Europe/Madrid');
    expect(zonaQueSePuedeMandar('x'.repeat(64))).toBe('x'.repeat(64));
  });
  it.each([[''], ['x'.repeat(65)], [null], [3]])('%s no', (zona) => {
    expect(zonaQueSePuedeMandar(zona)).toBeNull();
  });
});
