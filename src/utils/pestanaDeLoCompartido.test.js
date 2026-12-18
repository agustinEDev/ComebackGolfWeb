import { describe, it, expect } from 'vitest';
import { pestanaDeLoCompartido, pestanaPedida } from './pestanaDeLoCompartido';
import {
  PESTANAS_DE_LA_RAPIDA,
  PESTANAS_DE_LA_VISTA_DE_LA_RAPIDA,
} from './pestanasDeLaAnotacion';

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

describe('pestanaPedida', () => {
  const PESTANAS = ['classification', 'scorecard'];

  it('la del state, si es de la pantalla', () => {
    expect(pestanaPedida({ pestana: 'scorecard' }, PESTANAS)).toBe('scorecard');
  });

  it('nada con un state vacío, que no es objeto o una pestaña rara', () => {
    for (const state of [
      null,
      undefined,
      'scorecard',
      7,
      {},
      { pestana: 7 },
      { pestana: ['scorecard'] },
      { pestana: { toString: () => 'scorecard' } },
      { pestana: '__proto__' },
      { pestana: 'constructor' },
      { pestana: 'input' },
      { pestana: '' },
    ]) {
      expect(pestanaPedida(state, PESTANAS)).toBeNull();
    }
  });

  it('las de lo compartido son pestañas de la vista y de la anotación', () => {
    for (const ficha of [
      { tipo: 'STANDINGS', alcance: 'QUICK_MATCH' },
      { tipo: 'SCORECARD', alcance: 'QUICK_MATCH' },
    ]) {
      const pestana = pestanaDeLoCompartido(ficha);
      expect(PESTANAS_DE_LA_VISTA_DE_LA_RAPIDA).toContain(pestana);
      expect(PESTANAS_DE_LA_RAPIDA).toContain(pestana);
    }
  });
});
