import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';

/**
 * FE #739 · la tarjeta en el móvil. A 360 px la horizontal no cabía (9 hoyos
 * a ~36 px más los nombres) y se desplazaba de lado dentro de su caja.
 * Decidido por Agustín el 26 sep: una tarjeta por participante, con los hoyos
 * del 1 al 18 de arriba abajo, que se pasan deslizando. En tablet y ordenador
 * sigue la horizontal.
 */
const pantalla = vi.hoisted(() => ({ movil: true }));
vi.mock('../../hooks/useEsMovil', () => ({ useEsMovil: () => pantalla.movil }));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key, opts) => (opts ? `${key} ${JSON.stringify(opts)}` : key),
    i18n: { language: 'es' },
  }),
}));

const ScorecardTable = (await import('./ScorecardTable')).default;

const holes = Array.from({ length: 18 }, (_, i) => ({
  holeNumber: i + 1,
  par: i === 1 ? 3 : 4,
  strokeIndex: 18 - i,
}));

const singles = [
  { userId: 'u1', userName: 'Nacho Noche', team: 'A' },
  { userId: 'u2', userName: 'Luna Noche', team: 'B' },
];

const golpes = (hoyo, porJugador, resultado) => ({
  holeNumber: hoyo,
  playerScores: Object.entries(porJugador).map(([userId, [own, net]]) => ({
    userId,
    ownScore: own,
    netScore: net ?? own,
    ownSubmitted: true,
  })),
  holeResult: resultado,
});

const fila = (tarjeta, hoyo) => screen.getByTestId(`fila-${tarjeta}-${hoyo}`);

describe('ScorecardTable · en el móvil, una tarjeta vertical por participante (#739)', () => {
  beforeEach(() => {
    pantalla.movil = true;
  });

  it('T1: individual, dos tarjetas de 18 hoyos y ninguna tabla horizontal', () => {
    render(
      <ScorecardTable
        holes={holes}
        players={singles}
        currentUserId="u1"
        matchFormat="SINGLES"
      />,
    );

    expect(screen.getByTestId('carrusel-de-tarjetas')).toBeInTheDocument();
    expect(screen.getAllByRole('tabpanel')).toHaveLength(2);
    for (const tarjeta of ['u1', 'u2']) {
      for (let h = 1; h <= 18; h += 1)
        expect(fila(tarjeta, h)).toBeInTheDocument();
    }
    expect(screen.queryAllByTestId('vuelta-horizontal')).toHaveLength(0);
  });

  it('T2: cada fila dice el par, el HCP y los golpes de esa tarjeta', () => {
    const scores = [golpes(2, { u1: [2], u2: [4] }, { winner: 'A' })];
    render(
      <ScorecardTable
        holes={holes}
        players={singles}
        scores={scores}
        currentUserId="u1"
        matchFormat="SINGLES"
      />,
    );

    const deNacho = fila('u1', 2);
    expect(within(deNacho).getByTestId('par')).toHaveTextContent('3');
    expect(within(deNacho).getByTestId('hcp')).toHaveTextContent('17');
    expect(within(deNacho).getByTestId('golf-figure')).toHaveTextContent('2');
    expect(within(fila('u2', 2)).getByTestId('golf-figure')).toHaveTextContent(
      '4',
    );
  });

  it('T3: el resultado del hoyo, visto desde cada tarjeta', () => {
    const scores = [
      golpes(1, { u1: [3], u2: [4] }, { winner: 'A' }),
      golpes(2, { u1: [3], u2: [3] }, { winner: 'HALVED' }),
    ];
    render(
      <ScorecardTable
        holes={holes}
        players={singles}
        scores={scores}
        currentUserId="u1"
        matchFormat="SINGLES"
      />,
    );

    expect(within(fila('u1', 1)).getByTestId('resultado')).toHaveTextContent(
      'scorecard.holeWon',
    );
    expect(within(fila('u2', 1)).getByTestId('resultado')).toHaveTextContent(
      'scorecard.holeLost',
    );
    expect(within(fila('u1', 2)).getByTestId('resultado')).toHaveTextContent(
      'scorecard.holeHalved',
    );
    // Un hoyo sin jugar no dice nada
    expect(within(fila('u1', 3)).getByTestId('resultado')).toHaveTextContent(
      '',
    );
  });

  it('T4: fourball, cuatro tarjetas y marcado el hoyo donde contó su bola', () => {
    const fourball = [
      { userId: 'a1', userName: 'Nacho', team: 'A' },
      { userId: 'a2', userName: 'Agustín', team: 'A' },
      { userId: 'b1', userName: 'Luna', team: 'B' },
      { userId: 'b2', userName: 'Óscar', team: 'B' },
    ];
    const scores = [
      golpes(
        1,
        { a1: [3], a2: [5], b1: [4], b2: [4] },
        { winner: 'A', bestBallPlayerA: ['a1'], bestBallPlayerB: ['b1'] },
      ),
    ];
    render(
      <ScorecardTable
        holes={holes}
        players={fourball}
        scores={scores}
        currentUserId="a1"
        matchFormat="FOURBALL"
      />,
    );

    expect(screen.getAllByRole('tabpanel')).toHaveLength(4);
    expect(fila('a1', 1).dataset.mejorBola).toBe('true');
    expect(fila('a2', 1).dataset.mejorBola).toBe('false');
  });

  it('T5: foursomes, una tarjeta por pareja', () => {
    const foursomes = [
      { userId: 'a1', userName: 'Nacho', team: 'A' },
      { userId: 'a2', userName: 'Agustín', team: 'A' },
      { userId: 'b1', userName: 'Luna', team: 'B' },
      { userId: 'b2', userName: 'Óscar', team: 'B' },
    ];
    render(
      <ScorecardTable
        holes={holes}
        players={foursomes}
        currentUserId="a1"
        matchFormat="FOURSOMES"
      />,
    );

    expect(screen.getAllByRole('tabpanel')).toHaveLength(2);
    expect(
      screen.getByRole('tab', { name: 'Nacho / Agustín' }),
    ).toBeInTheDocument();
  });

  it('T6: Ida, Vuelta y Total de cada tarjeta', () => {
    const scores = [
      golpes(1, { u1: [5], u2: [4] }, { winner: 'B' }),
      golpes(10, { u1: [3], u2: [4] }, { winner: 'A' }),
    ];
    render(
      <ScorecardTable
        holes={holes}
        players={singles}
        scores={scores}
        currentUserId="u1"
        matchFormat="SINGLES"
      />,
    );

    const tarjeta = screen.getByTestId('tarjeta-vertical-u1');
    expect(within(tarjeta).getByTestId('suma-ida')).toHaveTextContent('5');
    expect(within(tarjeta).getByTestId('suma-vuelta')).toHaveTextContent('3');
    expect(within(tarjeta).getByTestId('suma-total')).toHaveTextContent('8');
  });

  it('T7: el interruptor bruto/neto también cambia los golpes en el móvil', () => {
    const conGolpes = singles.map((p) => ({
      ...p,
      strokesReceived: p.userId === 'u1' ? [1] : [],
    }));
    const scores = [golpes(1, { u1: [5, 4], u2: [4] }, { winner: 'HALVED' })];
    render(
      <ScorecardTable
        holes={holes}
        players={conGolpes}
        scores={scores}
        currentUserId="u1"
        matchFormat="SINGLES"
      />,
    );

    expect(within(fila('u1', 1)).getByTestId('golf-figure')).toHaveTextContent(
      '5',
    );
    fireEvent.click(screen.getByRole('switch'));
    expect(within(fila('u1', 1)).getByTestId('golf-figure')).toHaveTextContent(
      '4',
    );
  });

  it('T8: en tablet y ordenador, la tarjeta horizontal de siempre', () => {
    pantalla.movil = false;
    render(
      <ScorecardTable
        holes={holes}
        players={singles}
        currentUserId="u1"
        matchFormat="SINGLES"
      />,
    );

    expect(
      screen.queryByTestId('carrusel-de-tarjetas'),
    ).not.toBeInTheDocument();
    expect(screen.getAllByTestId('vuelta-horizontal')).toHaveLength(2);
  });
});

/**
 * FE #414 · el hándicap de juego en la cabecera de cada tarjeta del móvil. En
 * la misma línea que el nombre: una línea más hacía crecer la tarjeta. Si no
 * cabe, se corta el nombre; nunca se desplaza de lado.
 */
describe('ScorecardTable · el hándicap de juego en el móvil (#414)', () => {
  beforeEach(() => {
    pantalla.movil = true;
  });

  // «HCP 12»: con «Hcp de juego 12» la pareja de foursomes no cabía en una línea
  const hcp = (valor) =>
    `scorecard.playingHandicapShort ${JSON.stringify({ value: valor })}`;

  it('T1: la cabecera de cada tarjeta dice su hándicap de juego', () => {
    const conHandicap = singles.map((p, i) => ({
      ...p,
      playingHandicap: i === 0 ? -2 : 14,
    }));
    render(
      <ScorecardTable
        holes={holes}
        players={conHandicap}
        currentUserId="u1"
        matchFormat="SINGLES"
      />,
    );

    expect(
      within(screen.getByTestId('tarjeta-vertical-u1')).getByTestId(
        'hcp-de-juego-u1',
      ),
    ).toHaveTextContent(hcp('+2'));
    expect(
      within(screen.getByTestId('tarjeta-vertical-u2')).getByTestId(
        'hcp-de-juego-u2',
      ),
    ).toHaveTextContent(hcp('14'));
  });

  it('T2: foursomes, los dos de la pareja en su tarjeta, cada uno junto a su nombre', () => {
    const foursomes = [
      { userId: 'a1', userName: 'Nacho', team: 'A', playingHandicap: 8 },
      { userId: 'a2', userName: 'Agustín', team: 'A', playingHandicap: -1 },
      { userId: 'b1', userName: 'Luna', team: 'B', playingHandicap: 20 },
      { userId: 'b2', userName: 'Óscar', team: 'B', playingHandicap: 3 },
    ];
    render(
      <ScorecardTable
        holes={holes}
        players={foursomes}
        currentUserId="a1"
        matchFormat="FOURSOMES"
      />,
    );

    const tarjeta = within(screen.getByTestId('tarjeta-vertical-team-a'));
    expect(tarjeta.getByTestId('jugador-a1')).toHaveTextContent(
      `Nacho${hcp('8')}`,
    );
    expect(tarjeta.getByTestId('jugador-a2')).toHaveTextContent(
      `Agustín${hcp('+1')}`,
    );
    // La pestaña sigue diciendo solo los nombres
    expect(
      screen.getByRole('tab', { name: 'Nacho / Agustín' }),
    ).toBeInTheDocument();
  });

  it('T3: en la línea del nombre; si no cabe, se corta el nombre', () => {
    const largo = [
      {
        userId: 'u1',
        userName: 'Maximiliano Fernández de la Vega',
        team: 'A',
        playingHandicap: 12,
      },
    ];
    render(
      <ScorecardTable
        holes={holes}
        players={largo}
        currentUserId="u1"
        matchFormat="SINGLES"
      />,
    );

    const tarjeta = within(screen.getByTestId('tarjeta-vertical-u1'));
    const jugador = tarjeta.getByTestId('jugador-u1');
    const valor = tarjeta.getByTestId('hcp-de-juego-u1');
    const nombre = within(jugador).getByText(
      'Maximiliano Fernández de la Vega',
    );
    // Nombre y valor, hermanos en la misma fila flexible
    expect(valor.parentElement).toBe(jugador);
    expect(nombre.parentElement).toBe(jugador);
    expect(jugador.className).toMatch(/\binline-flex\b/);
    expect(jugador.className).toContain('max-w-full');
    expect(jugador.className).not.toContain('flex-col');
    expect(nombre.className).toMatch(/\btruncate\b/);
    expect(nombre.className).toContain('min-w-0');
    expect(valor.className).toContain('whitespace-nowrap');
    expect(valor.className).toContain('shrink-0');
  });

  it('T5: foursomes, la pareja en UNA línea que no se parte: se cortan los nombres', () => {
    const foursomes = [
      {
        userId: 'a1',
        userName: 'Maximiliano Fernández de la Vega',
        team: 'A',
        playingHandicap: 8,
      },
      {
        userId: 'a2',
        userName: 'Bartolomé Rodríguez-Villanueva',
        team: 'A',
        playingHandicap: -1,
      },
      { userId: 'b1', userName: 'Luna', team: 'B', playingHandicap: 20 },
      { userId: 'b2', userName: 'Óscar', team: 'B', playingHandicap: 3 },
    ];
    render(
      <ScorecardTable
        holes={holes}
        players={foursomes}
        currentUserId="a1"
        matchFormat="FOURSOMES"
      />,
    );

    const tarjeta = within(screen.getByTestId('tarjeta-vertical-team-a'));
    const a1 = tarjeta.getByTestId('jugador-a1');
    const a2 = tarjeta.getByTestId('jugador-a2');
    const linea = a1.parentElement;
    // Los dos en la misma fila flexible, que no salta de línea
    expect(a2.parentElement).toBe(linea);
    expect(linea.className).toMatch(/(^|\s)flex(\s|$)/);
    expect(linea.className).toContain('flex-nowrap');
    expect(linea.className).toContain('whitespace-nowrap');
    expect(linea.className).toContain('min-w-0');
    expect(linea.className).not.toMatch(/flex-wrap(\s|$)|break-words|flex-col/);
    // Cada miembro encoge cortando su nombre; su HCP no encoge
    for (const [jugador, id] of [
      [a1, 'a1'],
      [a2, 'a2'],
    ]) {
      expect(jugador.className).toContain('min-w-0');
      expect(
        within(jugador).getByText(
          foursomes.find((p) => p.userId === id).userName,
        ).className,
      ).toMatch(/\btruncate\b/);
      expect(tarjeta.getByTestId(`hcp-de-juego-${id}`).className).toContain(
        'shrink-0',
      );
    }
    // La barra entre los dos tampoco encoge ni se pierde
    const barra = a1.nextElementSibling;
    expect(barra).not.toBe(a2);
    expect(barra.textContent.trim()).toBe('/');
    expect(barra.className).toContain('shrink-0');
    expect(barra.nextElementSibling).toBe(a2);
  });

  it('T4: sin hándicap de juego, la cabecera solo dice el nombre', () => {
    render(
      <ScorecardTable
        holes={holes}
        players={singles}
        currentUserId="u1"
        matchFormat="SINGLES"
      />,
    );

    expect(screen.queryAllByTestId(/^hcp-de-juego-/)).toHaveLength(0);
    expect(screen.getByTestId('jugador-u1').textContent).toBe('Nacho Noche');
    expect(screen.getByTestId('tarjeta-vertical-u1')).not.toHaveTextContent(
      'undefined',
    );
  });
});

/**
 * La leyenda de la tarjeta del partido (22 dic 2026): solo lo que se dibuja en
 * ella, que cambia entre bruto y neto.
 *
 *   #   caso                                   | leyenda de esa tarjeta
 *   ----|---------------------------------------|-----------------------------------
 *   R1  en bruto                               | la figura del bruto; sin golpes
 *                                              | recibidos, que solo se pintan en neto
 *   R2  en neto                                | la figura del neto y «Golpe recibido»
 *   R3  la raya, también en neto               | ninguna figura: no se dibuja la de
 *                                              | su doble bogey neto
 *   R4  fourball                               | «Cuenta para la pareja» en la tarjeta
 *                                              | de quien puso la bola, no en la otra
 *   R5  más de dos golpes recibidos en un hoyo | dos puntitos: el tope común
 */
describe('ScorecardTable · la leyenda de la tarjeta del móvil', () => {
  beforeEach(() => {
    pantalla.movil = true;
  });

  const hoyoCon = (hoyo, porJugador, resultado = null) => ({
    holeNumber: hoyo,
    playerScores: Object.entries(porJugador).map(([userId, datos]) => ({
      userId,
      ownSubmitted: true,
      ...datos,
    })),
    holeResult: resultado,
  });
  const marcasDe = (tarjeta) =>
    within(screen.getByTestId(`tarjeta-vertical-${tarjeta}`))
      .queryAllByRole('listitem')
      .map((li) => li.dataset.marca);
  // Con golpes recibidos: sin ellos no hay interruptor de bruto y neto
  const conGolpes = singles.map((p) =>
    p.userId === 'u1' ? { ...p, strokesReceived: [1] } : p,
  );
  const pinta = (scores, props = {}) =>
    render(
      <ScorecardTable
        holes={holes}
        players={conGolpes}
        scores={scores}
        currentUserId="u1"
        matchFormat="SINGLES"
        {...props}
      />,
    );
  const aNeto = () =>
    fireEvent.click(
      screen.getAllByRole('switch', { name: 'scorecard.grossNet' })[0],
    );
  // Hoyo 1, par 4: birdie en bruto y, con un golpe recibido, eagle en neto
  const conGolpe = [
    hoyoCon(1, {
      u1: { ownScore: 3, netScore: 2, strokesReceivedThisHole: 1 },
      u2: { ownScore: 4, netScore: 4 },
    }),
  ];

  it('R1: en bruto, la figura del bruto y sin golpes recibidos', () => {
    pinta(conGolpe);

    expect(marcasDe('u1')).toEqual(['birdie']);
    expect(marcasDe('u2')).toEqual([]);
  });

  it('R2: en neto, la figura del neto y «Golpe recibido»', () => {
    pinta(conGolpe);
    aNeto();

    expect(marcasDe('u1')).toEqual(['eagle', 'strokeReceived']);
    expect(marcasDe('u2')).toEqual([]);
  });

  it('R3: la raya no anuncia la figura de su neto', () => {
    pinta([
      hoyoCon(1, {
        u1: { ownScore: null, netScore: 6, strokesReceivedThisHole: 0 },
        u2: { ownScore: 4, netScore: 4 },
      }),
    ]);
    aNeto();

    expect(within(fila('u1', 1)).getByTestId('golf-figure')).toHaveAttribute(
      'data-picked-up',
      'true',
    );
    expect(marcasDe('u1')).toEqual([]);
  });

  it('R4: en fourball, «Cuenta para la pareja» solo en la tarjeta de quien puso la bola', () => {
    const fourball = [
      { userId: 'a1', userName: 'Nacho', team: 'A' },
      { userId: 'a2', userName: 'Agustín', team: 'A' },
      { userId: 'b1', userName: 'Luna', team: 'B' },
      { userId: 'b2', userName: 'Óscar', team: 'B' },
    ];
    pinta(
      [
        hoyoCon(
          1,
          {
            a1: { ownScore: 4, netScore: 4 },
            a2: { ownScore: 5, netScore: 5 },
            b1: { ownScore: 4, netScore: 4 },
            b2: { ownScore: 4, netScore: 4 },
          },
          {
            winner: 'HALVED',
            bestBallPlayerA: ['a1'],
            bestBallPlayerB: ['b1'],
          },
        ),
      ],
      { players: fourball, currentUserId: 'a1', matchFormat: 'FOURBALL' },
    );

    expect(marcasDe('a1')).toEqual(['countsForPair']);
    expect(marcasDe('a2')).toEqual(['bogey']);
    expect(marcasDe('b1')).toEqual(['countsForPair']);
    expect(marcasDe('b2')).toEqual([]);
  });

  it('R5: los golpes recibidos, con los puntitos comunes y su tope de dos', () => {
    pinta([
      hoyoCon(1, {
        u1: { ownScore: 7, netScore: 4, strokesReceivedThisHole: 3 },
        u2: { ownScore: 4, netScore: 4 },
      }),
    ]);
    aNeto();
    const puntos = within(fila('u1', 1)).getByTestId('stroke-dots');

    expect(puntos.children).toHaveLength(2);
    expect(puntos).toHaveAttribute('title', 'scorecard.legend.strokeReceived');
    expect(within(fila('u2', 1)).queryByTestId('stroke-dots')).toBeNull();
  });
});
