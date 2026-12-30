import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';

/**
 * La tarjeta de quien se tocó en la clasificación (tabla aprobada por Agustín, 30
 * dic 2026): en el móvil el carrusel arranca en la suya; apiladas, se trae a la
 * vista; y el foco pasa a las tarjetas, porque el botón tocado ya no existe.
 */
const pantalla = vi.hoisted(() => ({ movil: true }));
vi.mock('../../hooks/useEsMovil', () => ({ useEsMovil: () => pantalla.movil }));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => (opts ? `${key} ${JSON.stringify(opts)}` : key),
    i18n: { language: 'es' },
  }),
}));

const QuickMatchScorecardTable = (await import('./QuickMatchScorecardTable'))
  .default;

const holes = Array.from({ length: 18 }, (_, i) => ({
  holeNumber: i + 1,
  par: 4,
  strokeIndex: i + 1,
}));

const jugador = (id, name, team = null) => ({
  participantId: id,
  name,
  handicap: 0,
  team,
  isGuest: false,
});

const tres = [
  jugador('p-1', 'Alice'),
  jugador('p-2', 'Bob'),
  jugador('p-3', 'Carol'),
];

const pinta = (props) =>
  render(
    <QuickMatchScorecardTable
      holes={holes}
      holeScores={[]}
      participants={tres}
      currentParticipantId="p-1"
      {...props}
    />,
  );

const elegida = () =>
  screen
    .getAllByRole('tab')
    .find((tab) => tab.getAttribute('aria-selected') === 'true');

describe('QuickMatchScorecardTable · la tarjeta que se pidió', () => {
  const aLaVista = vi.fn();
  const antes = globalThis.Element.prototype.scrollIntoView;
  beforeEach(() => {
    pantalla.movil = true;
    aLaVista.mockClear();
    globalThis.Element.prototype.scrollIntoView = function alVerla() {
      aLaVista(
        this.querySelector('[data-testid^="quick-match-player-card-"]')?.dataset
          .testid,
      );
    };
  });
  afterEach(() => {
    globalThis.Element.prototype.scrollIntoView = antes;
  });

  it('1: en el móvil el carrusel arranca en la suya, y el foco pasa a su nombre', () => {
    pinta({ tarjetaInicial: 'p-3' });

    expect(elegida()).toHaveTextContent('Carol');
    // A su nombre en el carrusel: un control de verdad, con su anillo
    expect(elegida()).toHaveFocus();
    // Y el carrusel a la vista, por si se tocó con la página desplazada
    expect(aLaVista).toHaveBeenCalledTimes(1);
  });

  it('sin pedir ninguna, arranca en la primera (la mía) y no se lleva el foco', () => {
    pinta();

    expect(elegida()).toHaveTextContent('Alice');
    expect(screen.queryByTestId('quick-match-tarjeta-pedida')).toBeNull();
    expect(aLaVista).not.toHaveBeenCalled();
  });

  it('una que no existe (ya no juega) no rompe: la primera', () => {
    pinta({ tarjetaInicial: 'p-9' });

    expect(elegida()).toHaveTextContent('Alice');
  });

  it('4: en foursomes la tarjeta es de la pareja: la de quien se tocó es la de su bando', () => {
    pinta({
      participants: [
        jugador('a-1', 'Ana', 'A'),
        jugador('a-2', 'Ada', 'A'),
        jugador('b-1', 'Bea', 'B'),
        jugador('b-2', 'Blas', 'B'),
      ],
      currentParticipantId: 'a-1',
      scoringFormat: null,
      matchFormat: 'FOURSOMES',
      // La compañera que NO guarda la bola del bando
      tarjetaInicial: 'b-2',
    });

    expect(elegida()).toHaveTextContent('Bea');
    expect(elegida()).toHaveTextContent('Blas');
  });

  it('apiladas (escritorio): la suya se trae a la vista, y solo al llegar', () => {
    pantalla.movil = false;
    const { rerender } = pinta({ tarjetaInicial: 'p-2' });

    expect(aLaVista).toHaveBeenCalledTimes(1);
    expect(aLaVista).toHaveBeenCalledWith('quick-match-player-card-p-2');
    expect(screen.getByTestId('quick-match-tarjeta-pedida')).toHaveFocus();

    // El sondeo repinta: no vuelve a moverla
    rerender(
      <QuickMatchScorecardTable
        holes={holes}
        holeScores={[{ holeNumber: 1, participantId: 'p-2', score: 4 }]}
        participants={tres}
        currentParticipantId="p-1"
        tarjetaInicial="p-2"
      />,
    );
    expect(aLaVista).toHaveBeenCalledTimes(1);
  });
});
