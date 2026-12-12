import { describe, it, expect } from 'vitest';
import { sinReducidas } from './sinReducidas';

describe('sinReducidas', () => {
  it('quita las reducidas y deja las enteras', () => {
    expect(
      sinReducidas([
        { id: 'a', limited: true },
        { id: 'b', limited: false },
        { id: 'c' },
      ]).map((c) => c.id),
    ).toEqual(['b', 'c']);
  });

  it.each([[null], [undefined], [{}]])('sin lista (%p), vacía', (lista) => {
    expect(sinReducidas(lista)).toEqual([]);
  });
});
