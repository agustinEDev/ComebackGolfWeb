import { describe, it, expect } from 'vitest';
import { textoDeLaInsignia } from './textoDeLaInsignia';
import { textoDeLaInsignia as elDeLaLinea } from './lineaDeActividad';

/**
 * El número del botón de Actividad, en su módulo: lo pinta el arranque (la barra
 * de abajo y la cabecera) sin arrastrar la línea de Actividad, que solo usa su
 * pantalla (#374). La línea lo sigue exportando: es el mismo.
 */
describe('textoDeLaInsignia', () => {
  it.each([
    [0, ''],
    [-1, ''],
    [Number.NaN, ''],
    [1, '1'],
    [9, '9'],
    [10, '9+'],
    [99, '9+'],
  ])('%s es %p', (n, texto) => {
    expect(textoDeLaInsignia(n)).toBe(texto);
  });

  it('la línea de Actividad exporta el mismo', () => {
    expect(elDeLaLinea).toBe(textoDeLaInsignia);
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
