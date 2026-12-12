import { describe, it, expect } from 'vitest';
import { esNoEncontrada } from './noEncontrada';

describe('esNoEncontrada', () => {
  it('un 404 de la API, sí', () => {
    expect(esNoEncontrada({ status: 404, deLaApi: true })).toBe(true);
    expect(esNoEncontrada({ response: { status: 404 }, deLaApi: true })).toBe(
      true,
    );
  });

  it.each([
    [{ status: 404 }],
    [{ status: 403, deLaApi: true }],
    [null],
    [undefined],
  ])('%o, no', (error) => {
    expect(esNoEncontrada(error)).toBe(false);
  });
});
