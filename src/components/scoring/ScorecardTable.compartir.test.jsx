import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';

/**
 * «Compartir» la tarjeta de cada uno en un partido de la Ryder (ADR-069), en la
 * CABECERA de su tarjeta (Agustín, opción A del canvas), no en una fila de
 * botones al final.
 *
 *   #   | situación                              | dónde
 *   ----|----------------------------------------|----------------------------------
 *   R1  | móvil, individual                      | en la cabecera de la tarjeta vertical
 *       |                                        | de cada uno con algo que compartir
 *   R2  | móvil, foursomes                       | uno por pareja, en la de su bando
 *   R3  | ordenador (una tabla para todos, sin   | una fila encima de la tabla, antes de
 *       | cabecera por jugador)                  | los hoyos, uno por jugador con su nombre,
 *       |                                        | en el orden de las filas
 *   R6  | foursomes, quien mira es el segundo    | el nombre de la pareja en el orden de
 *       | de la pareja                           | la cabecera (él primero), también encima
 *   R4  | sin nada que compartir                 | ninguno
 *   R5  | sin partido (aún sin id)               | ninguno, aunque haya jugadores
 */
const pantalla = vi.hoisted(() => ({ movil: true }));
vi.mock('../../hooks/useEsMovil', () => ({ useEsMovil: () => pantalla.movil }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => (opts?.name ? `${key}:${opts.name}` : key),
    i18n: { language: 'es' },
  }),
}));
vi.mock('../share/BotonDeCompartir', () => ({
  default: ({ subjectId, etiqueta, texto, compacto }) => (
    <button
      type="button"
      data-testid={`compartir-${subjectId}`}
      data-compacto={String(Boolean(compacto))}
      aria-label={etiqueta}
    >
      {texto ?? 'share.button'}
    </button>
  ),
}));

const ScorecardTable = (await import('./ScorecardTable')).default;

const holes = Array.from({ length: 18 }, (_, i) => ({
  holeNumber: i + 1,
  par: 4,
  strokeIndex: 18 - i,
}));
const singles = [
  { userId: 'u1', userName: 'Ana', team: 'A' },
  { userId: 'u2', userName: 'Luis', team: 'B' },
];
const foursomes = [
  { userId: 'u1', userName: 'Ana', team: 'A' },
  { userId: 'u3', userName: 'Eva', team: 'A' },
  { userId: 'u2', userName: 'Luis', team: 'B' },
  { userId: 'u4', userName: 'Pau', team: 'B' },
];

const pinta = (players, matchFormat, jugadores) =>
  render(
    <ScorecardTable
      holes={holes}
      players={players}
      currentUserId="u1"
      matchFormat={matchFormat}
      compartir={{ scope: 'RYDER_MATCH', targetId: 'm1', jugadores }}
    />,
  );

describe('ScorecardTable · «Compartir» en la cabecera de cada tarjeta', () => {
  beforeEach(() => {
    pantalla.movil = true;
  });

  it('R1: en el móvil, en la cabecera de la tarjeta de cada uno, compacto', () => {
    pinta(singles, 'SINGLES', [
      { id: 'u1', nombre: 'Ana' },
      { id: 'u2', nombre: 'Luis' },
    ]);
    for (const id of ['u1', 'u2']) {
      const cabecera = screen.getByTestId(`tarjeta-vertical-cabecera-${id}`);
      const boton = within(cabecera).getByTestId(`compartir-${id}`);
      expect(boton).toHaveAttribute('data-compacto', 'true');
    }
    expect(
      screen.getByRole('button', { name: 'share.cardOf:Luis' }),
    ).toBeInTheDocument();
  });

  it('R2: en foursomes, uno por pareja en la cabecera de su bando', () => {
    pinta(foursomes, 'FOURSOMES', [{ id: 'u1', nombre: 'Ana / Eva' }]);
    const cabecera = screen.getByTestId('tarjeta-vertical-cabecera-team-a');
    expect(within(cabecera).getByTestId('compartir-u1')).toBeInTheDocument();
    expect(
      within(
        screen.getByTestId('tarjeta-vertical-cabecera-team-b'),
      ).queryByRole('button'),
    ).not.toBeInTheDocument();
    expect(screen.getAllByTestId(/^compartir-/)).toHaveLength(1);
  });

  it('R3: en el ordenador, una fila encima de la tabla, antes de los hoyos', () => {
    pantalla.movil = false;
    pinta(singles, 'SINGLES', [
      { id: 'u1', nombre: 'Ana' },
      { id: 'u2', nombre: 'Luis' },
    ]);
    const fila = screen.getByTestId('compartir-tarjetas');
    expect(within(fila).getByText('Ana')).toBeInTheDocument();
    const primeraTabla = screen.getAllByTestId('vuelta-horizontal')[0];
    expect(
      fila.compareDocumentPosition(primeraTabla) &
        globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it.each([
    ['móvil', true],
    ['ordenador', false],
  ])('R4: en el %s, sin nada que compartir, ninguno', (_, movil) => {
    pantalla.movil = movil;
    pinta(singles, 'SINGLES', []);
    expect(screen.queryAllByTestId(/^compartir-/)).toHaveLength(0);
  });

  it('R5: sin partido, ninguno aunque haya jugadores', () => {
    render(
      <ScorecardTable
        holes={holes}
        players={singles}
        currentUserId="u1"
        matchFormat="SINGLES"
        compartir={{
          scope: 'RYDER_MATCH',
          targetId: undefined,
          jugadores: [{ id: 'u1', nombre: 'Ana' }],
        }}
      />,
    );
    expect(screen.queryAllByTestId(/^compartir-/)).toHaveLength(0);
  });

  it.each([
    ['móvil', true],
    ['ordenador', false],
  ])(
    'R6: en %s, el nombre de la pareja en el orden de la cabecera',
    (_, movil) => {
      pantalla.movil = movil;
      render(
        <ScorecardTable
          holes={holes}
          players={foursomes}
          currentUserId="u3"
          matchFormat="FOURSOMES"
          compartir={{
            scope: 'RYDER_MATCH',
            targetId: 'm1',
            jugadores: [{ id: 'u1', nombre: 'Ana / Eva' }],
          }}
        />,
      );
      expect(
        screen.getByRole('button', { name: 'share.cardOf:Eva / Ana' }),
      ).toBeInTheDocument();
    },
  );
});
