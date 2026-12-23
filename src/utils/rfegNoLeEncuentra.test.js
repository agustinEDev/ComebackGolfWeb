import { describe, it, expect } from 'vitest';
import { esQueNoLeEncuentra } from './rfegNoLeEncuentra';

describe('esQueNoLeEncuentra (23 dic 2026)', () => {
  it.each([
    [{ status: 404, deLaApi: true }, true],
    [{ status: 404, deLaApi: false }, false],
    [{ status: 404 }, false],
    [{ status: 503, deLaApi: true }, false],
    [{ status: 429, deLaApi: true }, false],
    [{ deLaApi: true }, false],
    [new Error('sin red'), false],
    [null, false],
    [undefined, false],
  ])('%j → %s', (error, esperado) => {
    expect(esQueNoLeEncuentra(error)).toBe(esperado);
  });
});
