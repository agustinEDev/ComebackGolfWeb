import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FiltrosDeLista from './FiltrosDeLista';

/**
 * Los filtros de una lista: botones con `aria-pressed`, no pestañas.
 *
 *   L1  el elegido va marcado; los demás, no
 *   L2  al tocar uno avisa con su valor (también el ya elegido: quien lo usa
 *       decide si eso lo quita)
 *   L3  el grupo tiene nombre
 *   L4  en una fila y a partes iguales mientras caben; si un texto no cabe en
 *       su parte, la cápsula no se estrecha por debajo de él y la última baja
 *       a una segunda fila (envuelve, no desborda). Cada una, 44 px de alto
 *       (2 dic 2026: «Finalizados» se salía con la Montserrat de verdad)
 *   L5  en el móvil, letra de 11 px (en rem: crece con la del móvil), poco
 *       margen y algo más juntas: con la letra de Android al 145 %,
 *       «Finalizados» cabe en un móvil de 360 px (2 dic 2026, muestra elegida
 *       por Agustín). Desde `sm`, como antes: 14 px, `px-2`, sin apretar
 */
const OPCIONES = [
  { valor: 'A', texto: 'Activos' },
  { valor: 'P', texto: 'Próximos' },
  { valor: 'F', texto: 'Finalizados' },
];

const pinta = (valor, alCambiar = vi.fn()) =>
  render(
    <FiltrosDeLista
      nombre="Filtrar"
      opciones={OPCIONES}
      valor={valor}
      alCambiar={alCambiar}
    />,
  );

describe('FiltrosDeLista', () => {
  it('L1: marca solo el elegido', () => {
    pinta('P');

    expect(screen.getByRole('button', { name: 'Próximos' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    for (const otro of ['Activos', 'Finalizados']) {
      expect(screen.getByRole('button', { name: otro })).toHaveAttribute(
        'aria-pressed',
        'false',
      );
    }
  });

  it('L1b: sin ninguno elegido, ninguno marcado', () => {
    pinta('ALL');

    expect(screen.queryByRole('button', { pressed: true })).toBeNull();
  });

  it('L2: al tocar uno avisa con su valor, también si ya era el elegido', () => {
    const alCambiar = vi.fn();
    pinta('P', alCambiar);

    fireEvent.click(screen.getByRole('button', { name: 'Finalizados' }));
    fireEvent.click(screen.getByRole('button', { name: 'Próximos' }));

    expect(alCambiar.mock.calls).toEqual([['F'], ['P']]);
  });

  it('L3: el grupo se llama como se le dice', () => {
    pinta('A');

    expect(screen.getByRole('group', { name: 'Filtrar' })).toBeInTheDocument();
  });

  it('L4: a partes iguales mientras caben; si no, envuelven en vez de desbordar', () => {
    pinta('A');

    expect(screen.getByRole('group').className.split(' ')).toEqual(
      expect.arrayContaining(['flex', 'flex-wrap']),
    );
    for (const boton of screen.getAllByRole('button')) {
      const clases = boton.className.split(' ');
      // flex-1: parten de cero y crecen igual (tercios); min-w-fit: nunca
      // más estrechas que su texto, que no se parte
      expect(clases).toEqual(
        expect.arrayContaining([
          'min-h-[44px]',
          'flex-1',
          'min-w-fit',
          'whitespace-nowrap',
        ]),
      );
      expect(clases).not.toContain('min-w-0');
    }
  });

  it('L5: en el móvil, 11 px en rem, poco margen y algo más junta; desde sm, como antes', () => {
    pinta('A');

    for (const boton of screen.getAllByRole('button')) {
      const clases = boton.className.split(' ');
      expect(clases).toEqual(
        expect.arrayContaining([
          'text-[0.6875rem]',
          'px-1',
          'tracking-tight',
          'sm:text-sm',
          'sm:px-2',
          'sm:tracking-normal',
        ]),
      );
      // Sin variante, solo lo del móvil
      expect(clases).not.toContain('text-sm');
      expect(clases).not.toContain('px-2');
    }
  });
});
