import { describe, it, expect } from 'vitest';
import es from './locales/es/quickMatch.json';
import en from './locales/en/quickMatch.json';

// La pista de la casilla «Lo ocupará con el enlace de WhatsApp» (2.ª pasada
// en el Kind): corta, unas 15 palabras, diciendo que hace falta su barra
// (sin ella no se añade) y el plazo para ocuparlo, 48 h tras terminar
describe('la pista del hueco por WhatsApp', () => {
  it.each([
    ['es', es, /barra/i],
    ['en', en, /\btee\b/i],
  ])('%s: corta y con la barra', (_idioma, textos, barra) => {
    const pista = textos.create.participants.reservedHint;
    expect(pista.trim().split(/\s+/).length).toBeLessThanOrEqual(15);
    expect(pista).toMatch(barra);
    expect(pista).toMatch(/\b48 h\b/);
    expect(pista).not.toMatch(/7/);
  });
});
