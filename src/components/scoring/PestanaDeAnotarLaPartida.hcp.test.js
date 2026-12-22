import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * La casilla de anotar de la partida de un torneo enseña el hándicap del hoyo
 * de la barra de quien anota (22 dic 2026). La API ya lo manda en la vista de
 * la partida (#207) y el mapeador lo lleva a `holeCard`; aquí se pasaba `null`
 * a mano, así que nunca salía.
 */
const fuente = readFileSync(
  resolve(process.cwd(), 'src/components/scoring/PestanaDeAnotarLaPartida.jsx'),
  'utf8',
);

describe('PestanaDeAnotarLaPartida · el hándicap del hoyo', () => {
  it('la casilla lo recibe de la tarjeta de quien anota, no un `null` fijo', () => {
    expect(fuente).not.toMatch(/strokeIndex=\{null\}/);
    expect(fuente).toMatch(
      /strokeIndex=\{\s*hoyoDeLaTarjetaDe\(scoringView\.players, userId, currentHole\)\s*\?\.strokeIndex \?\? null\s*\}/,
    );
  });
});
