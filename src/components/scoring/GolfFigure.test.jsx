import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import GolfFigure from './GolfFigure';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => (opts ? `${key} ${JSON.stringify(opts)}` : key),
    i18n: { language: 'en' },
  }),
}));

/**
 * Un solo código de figuras (22 dic 2026), el de las imágenes de WhatsApp:
 *
 *   figura        | forma            | relleno | número
 *   --------------|------------------|---------|-------------
 *   eagle o mejor | doble círculo    | lima    | Deep Forest
 *   birdie        | círculo          | lima    | Deep Forest
 *   par           | sin forma        | -       | tinta
 *   bogey         | cuadrado         | ninguno | tinta
 *   doble o peor  | doble cuadrado   | ninguno | tinta
 *
 * El trazo, en la tinta del tema: ningún rojo, dorado, azul ni morado.
 */
describe('GolfFigure: un solo código de figuras', () => {
  it.each([
    [2, 4, 'eagle', 'circle', 2, 1],
    [3, 4, 'birdie', 'circle', 1, 1],
    [5, 4, 'bogey', 'rect', 1, 0],
    [7, 4, 'doubleBogey', 'rect', 2, 0],
  ])(
    '%i en un par %i: %s, con %s x%i y %i con relleno lima',
    (score, par, figura, forma, cuantas, rellenas) => {
      render(<GolfFigure score={score} par={par} />);
      const fig = screen.getByTestId('golf-figure');

      expect(fig).toHaveAttribute('data-figura', figura);
      expect(fig.querySelectorAll(forma)).toHaveLength(cuantas);
      expect(fig.querySelectorAll('.fill-lime')).toHaveLength(rellenas);
      // El número, en Deep Forest sobre el lima y en la tinta fuera de él
      expect(fig.querySelector('text')).toHaveClass(
        rellenas ? 'fill-forest' : 'fill-current',
      );
      // El trazo es la tinta del tema: ningún color suelto
      expect(fig).toHaveClass('text-tinta');
      expect(fig.innerHTML).not.toMatch(/(red|yellow|blue|purple|amber)-\d/);
    },
  );

  it('la del par lleva su nombre, sin forma', () => {
    render(<GolfFigure score={4} par={4} />);
    const fig = screen.getByTestId('golf-figure');

    expect(fig).toHaveAttribute('data-figura', 'par');
    expect(fig.querySelector('svg')).toBeNull();
  });

  it('la pequeña de la leyenda mide 20 px', () => {
    render(<GolfFigure score={3} par={4} tamano="pequena" />);

    expect(
      screen.getByTestId('golf-figure').querySelector('svg'),
    ).toHaveAttribute('width', '20');
  });
});

describe('GolfFigure', () => {
  it('should render eagle for score 2 under par', () => {
    render(<GolfFigure score={2} par={4} />);
    const fig = screen.getByTestId('golf-figure');
    expect(fig).toHaveAttribute('title', 'figures.eagle');
    expect(fig.querySelector('circle')).not.toBeNull();
  });

  it('should render birdie for score 1 under par', () => {
    render(<GolfFigure score={3} par={4} />);
    const fig = screen.getByTestId('golf-figure');
    expect(fig).toHaveAttribute('title', 'figures.birdie');
    expect(fig.querySelector('circle')).not.toBeNull();
  });

  it('should render par for score equal to par', () => {
    render(<GolfFigure score={4} par={4} />);
    const fig = screen.getByTestId('golf-figure');
    expect(fig).toHaveAttribute('title', 'figures.par');
    expect(fig).toHaveTextContent('4');
    expect(fig.querySelector('svg')).toBeNull();
  });

  it('should render bogey for score 1 over par', () => {
    render(<GolfFigure score={5} par={4} />);
    const fig = screen.getByTestId('golf-figure');
    expect(fig).toHaveAttribute('title', 'figures.bogey');
    expect(fig.querySelector('rect')).not.toBeNull();
  });

  it('should render double bogey for score 2+ over par', () => {
    render(<GolfFigure score={7} par={4} />);
    const fig = screen.getByTestId('golf-figure');
    expect(fig).toHaveAttribute('title', 'figures.doubleBogey');
    expect(fig.querySelectorAll('rect').length).toBe(2);
  });

  it('should leave the cell empty when there is no score', () => {
    // Hueco, no guion: un guion se confundia con la raya, que significa lo
    // contrario —hoyo cerrado sin numero—. Solo queda el texto para lectores.
    render(<GolfFigure score={null} par={4} />);
    const fig = screen.getByTestId('golf-figure');
    expect(fig).not.toHaveAttribute('data-picked-up');
    expect(fig.querySelector('.sr-only')).toHaveTextContent('input.notEntered');
    expect(fig.textContent.replace(/input\.notEntered/, '').trim()).toBe('');
  });

  it('should still show the number when the par is unknown', () => {
    // Sin par no hay figura que dibujar, pero perder el golpe anotado es peor
    // que quedarse sin ella.
    render(<GolfFigure score={4} par={undefined} />);
    expect(screen.getByTestId('golf-figure')).toHaveTextContent('4');
  });

  it('should render ace as eagle', () => {
    render(<GolfFigure score={1} par={3} />);
    const fig = screen.getByTestId('golf-figure');
    expect(fig).toHaveAttribute('title', 'figures.eagle');
    expect(fig.querySelector('circle')).not.toBeNull();
  });

  describe('raya (bola recogida)', () => {
    it('la pinta distinta del hoyo sin anotar', () => {
      // Con el mismo guion gris para los dos, quien mira la tarjeta no sabe si
      // al hoyo le falta el golpe o si ya esta cerrado.
      const { unmount } = render(<GolfFigure score={null} par={4} pickedUp />);
      const raya = screen.getByTestId('golf-figure');
      expect(raya).toHaveAttribute('data-picked-up', 'true');
      expect(raya).toHaveAttribute('title', 'input.pickedUpLabel');
      unmount();

      render(<GolfFigure score={null} par={4} />);
      expect(screen.getByTestId('golf-figure')).not.toHaveAttribute(
        'data-picked-up',
      );
    });

    it('manda sobre el numero si llegan los dos', () => {
      // El numero que acompana a una raya es el doble bogey neto con el que
      // cuenta, no un golpe que se diera: en pantalla va la raya.
      render(<GolfFigure score={6} par={4} pickedUp />);
      const fig = screen.getByTestId('golf-figure');
      expect(fig).toHaveAttribute('data-picked-up', 'true');
      expect(fig).not.toHaveTextContent('6');
    });
  });
});
