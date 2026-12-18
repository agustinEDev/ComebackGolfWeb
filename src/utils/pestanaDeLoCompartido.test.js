import { describe, it, expect } from 'vitest';
import {
  estadoParaAbrirLoCompartido,
  pestanaDeLoCompartido,
  pestanaPedida,
} from './pestanaDeLoCompartido';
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

describe('estadoParaAbrirLoCompartido', () => {
  const ID = '0b5a6c1e-2d3f-4a5b-8c7d-9e0f1a2b3c4d';
  const general = (rutaParaAbrir) =>
    estadoParaAbrirLoCompartido({
      tipo: 'STANDINGS',
      alcance: 'OVERALL',
      rutaParaAbrir,
    });

  it('la clasificación de un torneo: volver lleva a su ficha', () => {
    expect(general(`/competitions/${ID}/leaderboard`)).toEqual({
      from: 'detail',
    });
  });

  it('decide por la ruta: también con búsqueda, fragmento o una barra final', () => {
    for (const ruta of [
      `/competitions/${ID}/leaderboard?x=1`,
      `/competitions/${ID}/leaderboard#y`,
      `/competitions/${ID}/leaderboard/`,
      `/competitions/${ID}/leaderboard/?x=1#y`,
    ]) {
      expect(general(ruta)).toEqual({ from: 'detail' });
    }
  });

  it('la general con la ruta de antes (la ficha) o cualquier otra pantalla: nada', () => {
    for (const ruta of [
      `/competitions/${ID}`,
      `/competitions/${ID}/leaderboard/x`,
      `/competitions/${ID}/leaderboard//`,
      `/competitions/a/b/leaderboard`,
      `/competitions/${ID}/schedule`,
      `/x/competitions/${ID}/leaderboard`,
      '/competitions//leaderboard',
      null,
    ]) {
      expect(general(ruta)).toBeUndefined();
    }
    expect(estadoParaAbrirLoCompartido(null)).toBeUndefined();
  });

  it('una partida rápida: su pestaña, y sin `from`', () => {
    expect(
      estadoParaAbrirLoCompartido({
        tipo: 'SCORECARD',
        alcance: 'QUICK_MATCH',
        rutaParaAbrir: `/quick-matches/${ID}/shared`,
      }),
    ).toEqual({ pestana: 'scorecard' });
  });
});
