import { describe, it, expect, vi, afterEach } from 'vitest';
import { jornadaDe } from './jornadaDeLaTarjeta';
import { rutaDeSuTarjeta } from './rutasDeUnAmigo';

const t = (clave) => clave;

describe('jornadaDe', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('dice el día de calendario y la sesión, en el idioma de quien mira', () => {
    const tarjeta = { roundDate: '2030-10-12', sessionType: 'MORNING' };

    expect(jornadaDe(tarjeta, t, 'es')).toBe(
      'sáb, 12 oct · partida.session.MORNING',
    );
    expect(jornadaDe(tarjeta, t, 'en')).toBe(
      'Sat, Oct 12 · partida.session.MORNING',
    );
  });

  it.each(['America/Los_Angeles', 'Pacific/Kiritimati'])(
    'es el mismo día de calendario mirando desde %s',
    (zona) => {
      vi.stubEnv('TZ', zona);

      expect(
        jornadaDe({ roundDate: '2030-10-12', sessionType: 'MORNING' }, t, 'es'),
      ).toBe('sáb, 12 oct · partida.session.MORNING');
    },
  );

  it('sin fecha o sin sesión conocida, dice lo que sabe, sin «null» ni claves', () => {
    const sinTraducir = (clave, opciones) => opciones?.defaultValue ?? clave;

    expect(
      jornadaDe({ roundDate: null, sessionType: 'MORNING' }, t, 'es'),
    ).toBe('partida.session.MORNING');
    expect(
      jornadaDe({ roundDate: '2030-10-12', sessionType: null }, t, 'es'),
    ).toBe('sáb, 12 oct');
    expect(
      jornadaDe(
        { roundDate: '2030-10-12', sessionType: 'NUEVA' },
        sinTraducir,
        'es',
      ),
    ).toBe('sáb, 12 oct');
  });

  it('con una fecha que no entiende, la deja como llegó', () => {
    expect(
      jornadaDe({ roundDate: 'mal', sessionType: 'EVENING' }, t, 'es'),
    ).toBe('mal · partida.session.EVENING');
  });
});

describe('rutaDeSuTarjeta', () => {
  it('lleva a la partida con el jugador marcado', () => {
    expect(rutaDeSuTarjeta('c 1', 'g/1', 'ana')).toBe(
      '/competitions/c%201/groups/g%2F1?jugador=ana',
    );
  });

  it('sin saber de quién, a la partida sin más', () => {
    expect(rutaDeSuTarjeta('c1', 'g1', null)).toBe(
      '/competitions/c1/groups/g1',
    );
  });
});
