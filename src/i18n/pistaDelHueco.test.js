import { describe, it, expect } from 'vitest';
import es from './locales/es/quickMatch.json';
import en from './locales/en/quickMatch.json';

// La pista de la casilla «Lo ocupará con el enlace de WhatsApp» (2.ª pasada
// en el Kind): corta, unas 12 palabras, y diciendo que hace falta su barra,
// porque sin ella no se añade. El plazo de después de terminar sobra ahí
describe('la pista del hueco por WhatsApp', () => {
  it.each([
    ['es', es, /barra/i],
    ['en', en, /\btee\b/i],
  ])('%s: corta y con la barra', (_idioma, textos, barra) => {
    const pista = textos.create.participants.reservedHint;
    expect(pista.trim().split(/\s+/).length).toBeLessThanOrEqual(14);
    expect(pista).toMatch(barra);
    expect(pista).not.toMatch(/\d/);
  });
});
