import { describe, it, expect } from 'vitest';
import { textoDeLaInsignia } from './textoDeLaInsignia';

/**
 * El número del botón de Actividad, en su módulo: lo pinta el arranque (la barra
 * de abajo y la cabecera) sin arrastrar la línea de Actividad, que solo usa su
 * pantalla (#374).
 */
describe('textoDeLaInsignia (case 1)', () => {
  it.each([
    [0, ''],
    [-1, ''],
    [null, ''],
    [undefined, ''],
    [Number.NaN, ''],
    [1, '1'],
    [5, '5'],
    [9, '9'],
    [10, '9+'],
    [42, '9+'],
  ])('%s -> %j', (n, texto) => {
    expect(textoDeLaInsignia(n)).toBe(texto);
  });
});

describe('el arranque no arrastra la línea de Actividad', () => {
  it('la insignia de novedades (barra de abajo y cabecera) no la importa', () => {
    const fuente = Object.values(
      import.meta.glob('../../components/feed/InsigniaDeNovedades.jsx', {
        query: '?raw',
        import: 'default',
        eager: true,
      }),
    )[0];
    expect(fuente).toContain("from '../../domain/services/textoDeLaInsignia'");
    expect(fuente).not.toContain('lineaDeActividad');
  });
});
