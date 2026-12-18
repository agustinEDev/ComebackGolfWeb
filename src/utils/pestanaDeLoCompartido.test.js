import { describe, it, expect } from 'vitest';
import { pestanaDeLoCompartido } from './pestanaDeLoCompartido';

/**
 * La pestaña con que «Ver en Comeback Golf» abre la pantalla de lo compartido (P1-P6).
 * Solo la partida rápida tiene pestañas de clasificación y de tarjeta; en lo demás,
 * ninguna (la pantalla abre como siempre).
 */
describe('pestanaDeLoCompartido', () => {
  it('P1: la clasificación de una partida rápida, su clasificación', () => {
    expect(
      pestanaDeLoCompartido({ tipo: 'STANDINGS', alcance: 'QUICK_MATCH' }),
    ).toBe('classification');
  });

  it('P2: la tarjeta de una partida rápida, su tarjeta', () => {
    expect(
      pestanaDeLoCompartido({ tipo: 'SCORECARD', alcance: 'QUICK_MATCH' }),
    ).toBe('scorecard');
  });

  it('P6: estadísticas, torneos o una ficha rara: ninguna', () => {
    for (const ficha of [
      { tipo: 'STATS', alcance: 'PROFILE' },
      { tipo: 'STANDINGS', alcance: 'OVERALL' },
      { tipo: 'STANDINGS', alcance: 'ROUND' },
      { tipo: 'STANDINGS', alcance: 'RYDER_MATCH' },
      { tipo: 'SCORECARD', alcance: 'STROKE_GROUP' },
      { tipo: 'STATS', alcance: 'QUICK_MATCH' },
      { tipo: 'STANDINGS' },
      {},
      null,
      undefined,
    ]) {
      expect(pestanaDeLoCompartido(ficha)).toBeNull();
    }
  });
});
