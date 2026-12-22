import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import LeyendaDeLaTarjeta from './LeyendaDeLaTarjeta';
import {
  Marca,
  marcasDeLasFiguras,
  marcasDeLosHoyos,
} from './marcasDeLaLeyenda';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));

/**
 * La leyenda fija bajo cada tarjeta (Agustín, 22 dic 2026: «hay un código de
 * color que no entiendo»). Solo enseña lo que aparece en ESA tarjeta.
 *
 *   #   caso                                  | resultado
 *   ----|--------------------------------------|----------------------------------
 *   L1  sin marcas                            | no se pinta nada
 *   L2  varias marcas, en cualquier orden     | salen en el orden fijo de la app
 *   L3  cada figura                           | su dibujo pequeño y su nombre
 *   L4  golpe recibido / cedido               | punto / raya, con su texto
 *   L5  cuenta para la pareja                 | el punto lima y su texto
 *   L6  no coincide / sin validar (torneo)    | la casilla roja «5/6» y el golpe atenuado
 *   L7  una marca que no existe               | se ignora
 *   L8  una marca repetida                    | sale una vez
 *   L9  `marcasDeLasFiguras`                  | las figuras de unos golpes, sin el par
 *   L10 sin validar o no coincide             | una línea más: se suman en Golpes, pero
 *                                             | no puntúan hasta validarse
 *   L11 `marcasDeLosHoyos`                    | las marcas de una tarjeta, de sus hoyos
 */
describe('LeyendaDeLaTarjeta', () => {
  it('L1: sin marcas no pinta nada', () => {
    const { container } = render(<LeyendaDeLaTarjeta marcas={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('L2: salen en el orden fijo, no en el que llegan', () => {
    render(
      <LeyendaDeLaTarjeta
        marcas={[
          Marca.SIN_VALIDAR,
          Marca.PAREJA,
          Marca.GOLPE_RECIBIDO,
          Marca.DOBLE_BOGEY,
          Marca.EAGLE,
        ]}
      />,
    );

    const lista = screen.getByRole('list', { name: 'scorecard.legend.title' });
    expect(
      within(lista)
        .getAllByRole('listitem')
        .map((li) => li.dataset.marca),
    ).toEqual([
      Marca.EAGLE,
      Marca.DOBLE_BOGEY,
      Marca.GOLPE_RECIBIDO,
      Marca.PAREJA,
      Marca.SIN_VALIDAR,
      // y, por lo que aún no puntúa, su nota al final
      'nota',
    ]);
  });

  it.each([
    [Marca.EAGLE, 'eagle', 'figures.eagle'],
    [Marca.BIRDIE, 'birdie', 'figures.birdie'],
    [Marca.BOGEY, 'bogey', 'figures.bogey'],
    [Marca.DOBLE_BOGEY, 'doubleBogey', 'figures.doubleBogey'],
  ])('L3: %s, con su dibujo pequeño y su nombre', (marca, figura, texto) => {
    render(<LeyendaDeLaTarjeta marcas={[marca]} />);
    const fila = screen.getByRole('listitem');

    expect(within(fila).getByTestId('golf-figure')).toHaveAttribute(
      'data-figura',
      figura,
    );
    expect(fila.querySelector('svg')).toHaveAttribute('width', '20');
    expect(fila).toHaveTextContent(texto);
  });

  it('L4: golpe recibido, un punto; cedido, una raya', () => {
    render(
      <LeyendaDeLaTarjeta
        marcas={[Marca.GOLPE_RECIBIDO, Marca.GOLPE_CEDIDO]}
      />,
    );
    const [recibido, cedido] = screen.getAllByRole('listitem');

    expect(recibido).toHaveTextContent('scorecard.legend.strokeReceived');
    expect(
      within(recibido).getByTestId('muestra-de-golpes').firstChild,
    ).toHaveClass('rounded-full');
    expect(cedido).toHaveTextContent('scorecard.legend.strokeGiven');
    expect(
      within(cedido).getByTestId('muestra-de-golpes').firstChild,
    ).not.toHaveClass('rounded-full');
  });

  it('L5: cuenta para la pareja, el punto lima', () => {
    render(<LeyendaDeLaTarjeta marcas={[Marca.PAREJA]} />);
    const fila = screen.getByRole('listitem');

    expect(within(fila).getByTestId('punto-de-la-pareja')).toHaveClass(
      'bg-lime',
    );
    expect(fila).toHaveTextContent('scorecard.legend.countsForPair');
  });

  it('L6: no coincide con el marcador y sin validar', () => {
    render(
      <LeyendaDeLaTarjeta marcas={[Marca.DESCUADRE, Marca.SIN_VALIDAR]} />,
    );
    const [descuadre, sinValidar, nota] = screen.getAllByRole('listitem');
    expect(nota).toHaveAttribute('data-marca', 'nota');

    expect(descuadre).toHaveTextContent('scorecard.legend.mismatch');
    expect(descuadre.querySelector('[aria-hidden="true"]')).toHaveClass(
      'bg-error-suave',
      'text-error',
    );
    expect(sinValidar).toHaveTextContent('scorecard.legend.pending');
    // Al 70 %: al 50 % no llegaba a 4,5:1 y al sol no se leía
    expect(sinValidar.querySelector('[aria-hidden="true"]')).toHaveClass(
      'opacity-70',
    );
  });

  it('L7 y L8: lo que no existe se ignora y lo repetido sale una vez', () => {
    render(
      <LeyendaDeLaTarjeta marcas={['inventada', Marca.BIRDIE, Marca.BIRDIE]} />,
    );

    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it.each([
    [[Marca.SIN_VALIDAR], true],
    [[Marca.DESCUADRE], true],
    [[Marca.BIRDIE, Marca.GOLPE_RECIBIDO, Marca.PAREJA], false],
  ])('L10: con %j, la nota de que aún no puntúan: %s', (marcas, conNota) => {
    render(<LeyendaDeLaTarjeta marcas={marcas} />);
    const nota = screen
      .getAllByRole('listitem')
      .find((li) => li.dataset.marca === 'nota');

    if (!conNota) {
      expect(nota).toBeUndefined();
      return;
    }
    expect(nota).toHaveTextContent(/^scorecard\.legend\.notCountedYet$/);
    // En su línea, la última
    expect(nota).toHaveClass('basis-full');
    expect(screen.getAllByRole('listitem').at(-1)).toBe(nota);
  });

  it('L11: las marcas de una tarjeta, a partir de sus hoyos', () => {
    expect(marcasDeLosHoyos([])).toEqual([]);
    expect(
      marcasDeLosHoyos([
        { golpes: 3, par: 4, recibidos: 1 },
        { golpes: null, par: 4, recibidos: 0, descuadre: true },
        { golpes: 6, par: 4, recibidos: -1, sinValidar: true },
        { golpes: 4, par: 4, mejorBola: true },
      ]),
    ).toEqual([
      Marca.BIRDIE,
      Marca.DOBLE_BOGEY,
      Marca.GOLPE_RECIBIDO,
      Marca.GOLPE_CEDIDO,
      Marca.PAREJA,
      Marca.DESCUADRE,
      Marca.SIN_VALIDAR,
    ]);
    // Sin golpes de hándicap ni marcas, solo las figuras
    expect(marcasDeLosHoyos([{ golpes: 5, par: 4 }])).toEqual([Marca.BOGEY]);
  });

  it('L9: las figuras de unos golpes, sin el par ni los huecos', () => {
    expect(
      marcasDeLasFiguras([
        { golpes: 3, par: 4 },
        { golpes: 4, par: 4 },
        { golpes: 6, par: 4 },
        { golpes: null, par: 4 },
        { golpes: 5, par: null },
        { golpes: 3, par: 4 },
      ]),
    ).toEqual([Marca.BIRDIE, Marca.DOBLE_BOGEY]);
  });
});
