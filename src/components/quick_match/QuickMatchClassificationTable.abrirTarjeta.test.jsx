import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import QuickMatchClassificationTable from './QuickMatchClassificationTable';

/**
 * Tocar a un jugador en la clasificación de la partida rápida abre su tarjeta
 * (tabla aprobada por Agustín, 30 dic 2026): el nombre es un botón que avisa a la
 * pantalla; la tarjeta está en la pestaña de al lado.
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => (opts ? `${key} ${JSON.stringify(opts)}` : key),
    i18n: { language: 'es' },
  }),
}));

const holes = Array.from({ length: 18 }, (_, i) => ({
  holeNumber: i + 1,
  par: 4,
  strokeIndex: i + 1,
}));

const jugador = (id, name) => ({
  participantId: id,
  name,
  handicap: 0,
  team: null,
  isGuest: false,
});

const participants = [jugador('p-1', 'Alice'), jugador('p-2', 'Bob')];
// Bob no ha anotado ningún hoyo
const holeScores = [{ holeNumber: 1, participantId: 'p-1', score: 4 }];

const pinta = (props) =>
  render(
    <QuickMatchClassificationTable
      holes={holes}
      holeScores={holeScores}
      participants={participants}
      currentParticipantId="p-1"
      scoringFormat="STABLEFORD"
      {...props}
    />,
  );

describe('QuickMatchClassificationTable · tocar a un jugador abre su tarjeta', () => {
  it.each(['STABLEFORD', 'MEDAL'])(
    '1, 2 y 7 (%s): cada nombre es un botón con su nombre accesible, también el mío y el de quien no ha anotado',
    (scoringFormat) => {
      const alAbrirTarjeta = vi.fn();
      pinta({ alAbrirTarjeta, scoringFormat });

      const mio = screen.getByTestId('quick-match-abrir-tarjeta-p-1');
      const sinHoyos = screen.getByTestId('quick-match-abrir-tarjeta-p-2');
      expect(mio).toHaveAccessibleName(
        'scoring.classification.openCardOf {"name":"Alice"}',
      );
      expect(sinHoyos.tagName).toBe('BUTTON');
      expect(sinHoyos).toHaveAttribute('type', 'button');

      fireEvent.click(sinHoyos);
      expect(alAbrirTarjeta).toHaveBeenCalledTimes(1);
      expect(alAbrirTarjeta).toHaveBeenCalledWith('p-2');

      fireEvent.click(mio);
      expect(alAbrirTarjeta).toHaveBeenLastCalledWith('p-1');
    },
  );

  it('el dedo cabe (44 px) y el anillo de foco se conserva', () => {
    pinta({ alAbrirTarjeta: vi.fn() });

    const boton = screen.getByTestId('quick-match-abrir-tarjeta-p-2');
    expect(boton.className).toContain('min-h-11');
    expect(boton.className).not.toMatch(/outline-none|outline-0/);
  });

  it('sin a quién avisar, el nombre sin más: ningún botón', () => {
    pinta();

    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('5: en match play no hay filas de jugadores: nada tocable', () => {
    pinta({
      alAbrirTarjeta: vi.fn(),
      scoringFormat: null,
      matchFormat: 'SINGLES',
      standing: { status: '1', leadingTeam: 'A' },
    });

    expect(screen.queryByRole('button')).toBeNull();
  });
});
