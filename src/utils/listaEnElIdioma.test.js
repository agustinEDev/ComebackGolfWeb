import { describe, it, expect, vi, afterEach } from 'vitest';
import { listaEnElIdioma } from './listaEnElIdioma';

// Nombres unidos como en el idioma («Juan P. y Luis G.»), sin romper si
// `Intl.ListFormat` no existe (navegadores viejos) o el idioma viene mal
// escrito, y sin colar nombres vacíos
describe('listaEnElIdioma', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('con Intl, como en el idioma', () => {
    expect(listaEnElIdioma(['Juan P.', 'Luis G.'], 'es')).toBe(
      'Juan P. y Luis G.',
    );
    expect(listaEnElIdioma(['A', 'B', 'C'], 'en')).toBe('A, B, and C');
  });

  it('un idioma mal escrito no rompe: comas y la «y» de su idioma', () => {
    expect(listaEnElIdioma(['Juan', 'Luis', 'Eva'], 'es_ES')).toBe(
      'Juan, Luis y Eva',
    );
    expect(listaEnElIdioma(['Ann', 'Bob'], 'en_GB')).toBe('Ann and Bob');
    expect(listaEnElIdioma(['Ann', 'Bob'], '!!')).toBe('Ann, Bob');
  });

  it('sin Intl.ListFormat, lo mismo a mano', () => {
    vi.spyOn(Intl, 'ListFormat', 'get').mockReturnValue(undefined);
    expect(listaEnElIdioma(['Juan', 'Luis'], 'es')).toBe('Juan y Luis');
    // Sin la coma de Oxford que pondría Intl: se ve que va a mano
    expect(listaEnElIdioma(['A', 'B', 'C'], 'en')).toBe('A, B and C');
    expect(listaEnElIdioma(['Solo'], 'es')).toBe('Solo');
    expect(listaEnElIdioma([], 'es')).toBe('');
  });

  it('quita nombres vacíos, null o que no son texto', () => {
    expect(listaEnElIdioma(['Juan', null, '', '  ', 7, undefined], 'es')).toBe(
      'Juan',
    );
    expect(listaEnElIdioma(null, 'es')).toBe('');
  });
});
