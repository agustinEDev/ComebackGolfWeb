import { describe, it, expect } from 'vitest';
import es from './locales/es/quickMatch.json';
import en from './locales/en/quickMatch.json';

// La pista de «Invitar por WhatsApp» en el asistente (ADR-067): corta,
// diciendo que hace falta su barra (sin ella no se añade) y que el enlace se
// le manda por WhatsApp al crear la partida
describe('la pista del hueco por WhatsApp', () => {
  it.each([
    ['es', es, /barra/i],
    ['en', en, /\btee\b/i],
  ])('%s: corta y con la barra', (_idioma, textos, barra) => {
    const pista = textos.create.participants.reservedHint;
    expect(pista.trim().split(/\s+/).length).toBeLessThanOrEqual(22);
    expect(pista).toMatch(barra);
    expect(pista).toMatch(/WhatsApp/);
    expect(pista).not.toMatch(/\d/);
  });
});
