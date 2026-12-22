import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  render,
  screen,
  within,
  fireEvent,
  waitFor,
} from '@testing-library/react';

/**
 * La partida de un torneo Stableford o Medal pinta la tarjeta única (Agustín,
 * 22 dic 2026): la misma que la partida rápida, y la validación sin colores.
 *
 *   #    caso                                    | lo que se ve
 *   -----|----------------------------------------|---------------------------------------
 *   P1   en tablet y ordenador                   | una `Tarjeta` tumbada por jugador
 *   P2   en el móvil                             | carrusel, una pestaña por jugador,
 *                                                | la de quien mira la primera
 *   P3   hoyo validado (MATCH)                   | la figura, entera; puntúa
 *   P4   hoyo sin validar (solo un lado)         | la figura atenuada (al 70 %: se lee al
 *                                                | sol), y se dice a quien no lo ve; no
 *                                                | puntúa, pero suma en Golpes
 *   P5   hoyo que no coincide (MISMATCH)         | casilla roja con los dos golpes «4/5»,
 *                                                | sin figura, y se dice a quien no lo ve;
 *                                                | no puntúa; en Golpes suma el del jugador
 *   P6   hoyo sin anotar                         | hueco
 *   P7   la raya, validada                       | la raya; 0 puntos; suma su doble bogey neto
 *   P8   Stableford                              | columna «Pts» con los puntos del hoyo
 *   P9   Medal                                   | columna «Neto» con el neto del hoyo
 *   P10  golpes recibidos                        | sus puntitos bajo la figura
 *   P11  sumas (Agustín, 22 dic, opción A)       | Golpes: todo lo que se ve (validado,
 *                                                | sin validar, y en un descuadre el lado
 *                                                | del jugador; la raya, su doble bogey
 *                                                | neto). Pts o Neto: solo lo validado
 *   P19  golpe cedido (hándicap plus)            | la raya en vez del punto, «Golpe cedido»
 *                                                | y su marca en la leyenda
 *   P20  el corrector de quien organiza          | al abrirse, a la vista y con el foco en
 *                                                | su primer desplegable; al guardar o
 *                                                | cancelar, el foco vuelve a la casilla
 *   P21  las casillas que se tocan               | llenan su celda (sin ancho mínimo
 *                                                | propio) y la tabla les deja 44 px
 *   P12  leyenda                                 | solo lo que aparece en ESA tarjeta
 *   P13  la mía                                  | la cabecera con el realce
 *   P14  no presentado                           | la cabecera sola, sin hoyos ni leyenda
 *   P15  el hándicap del hoyo (API #207)          | su columna «Hcp hoyo»; si no llega en
 *                                                | ningún hoyo (API anterior), sin columna
 *   P18  las barras de cada jugador              | en la cabecera, con su (M)/(F), junto
 *                                                | al hándicap de juego y bajo el nombre
 *                                                | (entero, en su línea); sin color, nada
 *   P16  ningún color para lo validado           | ni verde ni fondo de mejor bola
 *   P17  quien organiza y se juega               | cada hoyo es un botón de 44 px; sus
 *                                                | herramientas, en el pie de la tarjeta
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, params) =>
      params ? `${clave} ${JSON.stringify(params)}` : clave,
    i18n: { language: 'es' },
  }),
}));
vi.mock('../../utils/toast', () => ({
  default: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));
vi.mock('../../composition', () => ({
  retireTeeGroupPlayerUseCase: { execute: vi.fn() },
  deleteTeeGroupHoleUseCase: { execute: vi.fn() },
  correctTeeGroupHoleUseCase: { execute: vi.fn() },
  reopenTeeGroupCardUseCase: { execute: vi.fn() },
  markTeeGroupNoShowUseCase: { execute: vi.fn() },
  validateTeeGroupScoredHolesUseCase: { execute: vi.fn() },
}));
const pantalla = { movil: false };
vi.mock('../../hooks/useEsMovil', () => ({
  useEsMovil: () => pantalla.movil,
}));

const TarjetasDeLaPartida = (await import('./TarjetasDeLaPartida')).default;
const { default: TeeGroupScoringMapper } =
  await import('../../infrastructure/mappers/TeeGroupScoringMapper');

const hoyo = (hole, extra = {}) => ({
  hole,
  par: 4,
  strokes_received: 0,
  own_score: null,
  own_submitted: false,
  marker_score: null,
  marker_submitted: false,
  status: 'PENDING',
  ...extra,
});
const validado = (golpes, extra = {}) => ({
  own_score: golpes,
  own_submitted: true,
  marker_score: golpes,
  marker_submitted: true,
  status: 'MATCH',
  ...extra,
});
// Ana: 1 bogey validado con un golpe recibido · 2 no coincide · 3 raya
// validada · 4 birdie sin validar · 5 par validado · el resto sin anotar
const hoyosDeAna = [
  hoyo(1, validado(5, { strokes_received: 1 })),
  hoyo(2, {
    own_score: 4,
    own_submitted: true,
    marker_score: 5,
    marker_submitted: true,
    status: 'MISMATCH',
  }),
  hoyo(3, validado(null)),
  hoyo(4, { own_score: 3, own_submitted: true }),
  hoyo(5, validado(4)),
  ...Array.from({ length: 13 }, (_, i) => hoyo(i + 6)),
];
const jugador = (userId, cardStatus, holes, extra = {}) => ({
  user_id: userId,
  name: userId.toUpperCase(),
  playing_handicap: 10,
  tee_color: 'YELLOW',
  card_status: cardStatus,
  marks_user_id: null,
  marked_by_user_id: null,
  played: true,
  holes,
  totals: { thru: 3, points: 5, net: 8, to_par_net: 1 },
  ...extra,
});
const sinGolpes = () => Array.from({ length: 18 }, (_, i) => hoyo(i + 1));
const vista = (tipo = 'STABLEFORD', players) =>
  TeeGroupScoringMapper.toScoringViewDTO({
    group_id: 'g-1',
    round_id: 'r-1',
    number: 1,
    tee_time: '09:30',
    status: 'IN_PROGRESS',
    tournament_type: tipo,
    picked_up_allowed: tipo === 'STABLEFORD',
    players: players ?? [
      jugador('bea', 'ENTREGADA', sinGolpes()),
      jugador('ana', 'JUGANDO', hoyosDeAna),
    ],
  });
const pintar = (props = {}) =>
  render(
    <TarjetasDeLaPartida
      scoringView={vista()}
      userId="ana"
      organiza={false}
      onCambio={vi.fn()}
      {...props}
    />,
  );
const hoyoDeAna = (n) => screen.getByTestId(`hoyo-ana-${n}`);
const figuraDe = (n) => within(hoyoDeAna(n)).queryByTestId('golf-figure');
const dibujoDeAna = () => screen.getByTestId('tarjeta-dibujo-ana');

describe('TarjetasDeLaPartida · la tarjeta única', () => {
  beforeEach(() => {
    pantalla.movil = false;
  });

  it('P1: en tablet y ordenador, una tarjeta tumbada por jugador', () => {
    pintar();

    expect(screen.queryByTestId('carrusel-de-tarjetas')).toBeNull();
    expect(
      within(dibujoDeAna()).getAllByTestId('vuelta-horizontal'),
    ).toHaveLength(2);
    expect(screen.getByTestId('tarjeta-dibujo-bea')).toBeInTheDocument();
  });

  it('P2: en el móvil, un carrusel con una pestaña por jugador, la mía la primera', () => {
    pantalla.movil = true;
    pintar();

    const pestanas = within(
      screen.getByTestId('carrusel-de-tarjetas'),
    ).getAllByRole('tab');
    // La de quien mira, la primera y la elegida; las demás, por orden de salida
    expect(pestanas.map((p) => p.textContent)).toEqual(['ANA', 'BEA']);
    expect(pestanas[0]).toHaveAttribute('aria-selected', 'true');
    expect(within(dibujoDeAna()).queryByTestId('vuelta-horizontal')).toBeNull();
    expect(within(dibujoDeAna()).getByTestId('fila-ana-1')).toBeInTheDocument();
  });

  it('P3: el hoyo validado, con su figura entera', () => {
    pintar();

    expect(hoyoDeAna(1)).toHaveAttribute('data-estado', 'match');
    expect(figuraDe(1)).toHaveAttribute('data-figura', 'bogey');
    expect(figuraDe(1).parentElement).not.toHaveClass('opacity-70');
  });

  it('P4: el hoyo sin validar, atenuado; no puntúa', () => {
    pintar();

    expect(hoyoDeAna(4)).toHaveAttribute('data-estado', 'pending');
    expect(figuraDe(4)).toHaveAttribute('data-figura', 'birdie');
    expect(figuraDe(4).parentElement).toHaveClass('opacity-70');
    expect(figuraDe(4).parentElement).not.toHaveClass('opacity-50');
    // Se dice también a quien no lo ve
    expect(hoyoDeAna(4)).toHaveTextContent('scorecard.legend.pending');
    expect(hoyoDeAna(4).querySelector('.sr-only:last-child')).toHaveTextContent(
      /^scorecard\.legend\.pending$/,
    );
    expect(hoyoDeAna(1)).not.toHaveTextContent('scorecard.legend.pending');
    const extras = within(dibujoDeAna()).getAllByTestId('extra');
    expect(extras[3]).toHaveTextContent(/^$/);
  });

  it('P5: el que no coincide, en rojo y con los dos golpes; sin figura', () => {
    pintar();

    expect(hoyoDeAna(2)).toHaveAttribute('data-estado', 'mismatch');
    expect(hoyoDeAna(2)).toHaveTextContent(/^4\/5scorecard\.legend\.mismatch$/);
    expect(hoyoDeAna(2).querySelector('.sr-only')).toHaveTextContent(
      /^scorecard\.legend\.mismatch$/,
    );
    expect(hoyoDeAna(2).querySelector('.bg-error-suave')).toHaveClass(
      'text-error',
    );
    expect(figuraDe(2)).toBeNull();
    expect(within(dibujoDeAna()).getAllByTestId('extra')[1]).toHaveTextContent(
      /^$/,
    );
  });

  it('P6: el hoyo sin anotar, un hueco', () => {
    pintar();

    expect(figuraDe(6)).not.toHaveAttribute('data-figura');
    expect(figuraDe(6)).toHaveTextContent(/^input\.notEntered$/);
  });

  it('P7: la raya validada: la raya, cero puntos y su doble bogey neto en la suma', () => {
    pintar();

    expect(figuraDe(3)).toHaveAttribute('data-picked-up', 'true');
    expect(within(dibujoDeAna()).getAllByTestId('extra')[2]).toHaveTextContent(
      /^0$/,
    );
  });

  it('P8: en Stableford, la columna «Pts» con los puntos de cada hoyo validado', () => {
    pintar();
    const extras = within(dibujoDeAna()).getAllByTestId('extra');

    expect(
      within(dibujoDeAna()).getAllByText('scorecard.pointsShort').length,
    ).toBeGreaterThan(0);
    // Bogey con un golpe recibido: par neto, 2 puntos; par sin golpes, 2
    expect(extras[0]).toHaveTextContent(/^2$/);
    expect(extras[4]).toHaveTextContent(/^2$/);
  });

  it('P9: en Medal, la columna «Neto» con el neto del hoyo', () => {
    pintar({ scoringView: vista('MEDAL') });
    const extras = within(dibujoDeAna()).getAllByTestId('extra');

    expect(
      within(dibujoDeAna()).getAllByText('scorecard.netShort').length,
    ).toBeGreaterThan(0);
    expect(extras[0]).toHaveTextContent(/^4$/);
    expect(extras[4]).toHaveTextContent(/^4$/);
  });

  it('P10: los golpes recibidos, con sus puntitos', () => {
    pintar();

    expect(
      within(hoyoDeAna(1)).getByTestId('stroke-dots').children,
    ).toHaveLength(1);
    expect(within(hoyoDeAna(5)).queryByTestId('stroke-dots')).toBeNull();
  });

  it('P11: Golpes suma todo lo que se ve; Pts, solo lo validado', () => {
    pintar();
    const ana = within(dibujoDeAna());

    // Golpes: 5 (validado) + 4 (descuadre «4/5»: el lado del jugador) + 6 (la
    // raya: par 4 + 2, sin golpes recibidos) + 3 (sin validar) + 4 (validado)
    expect(ana.getByTestId('suma-ida')).toHaveTextContent(/^22$/);
    expect(ana.getByTestId('suma-vuelta')).toHaveTextContent(/^-$/);
    expect(ana.getByTestId('suma-total')).toHaveTextContent(/^22$/);
    // Pts: solo el 1, el 3 (la raya, 0) y el 5
    expect(ana.getByTestId('suma-extra-ida')).toHaveTextContent(/^4$/);
    expect(ana.getByTestId('suma-extra-vuelta')).toHaveTextContent(/^-$/);
    expect(ana.getByTestId('suma-extra-total')).toHaveTextContent(/^4$/);
  });

  it('P11: con 9 hoyos anotados y 5 validados, Golpes suma los 9 y Pts los 5', () => {
    const nueve = Array.from({ length: 18 }, (_, i) =>
      i < 5
        ? hoyo(i + 1, validado(5))
        : i < 9
          ? hoyo(i + 1, { own_score: 6, own_submitted: true })
          : hoyo(i + 1),
    );
    pintar({
      scoringView: vista('STABLEFORD', [jugador('ana', 'JUGANDO', nueve)]),
    });
    const ana = within(dibujoDeAna());

    expect(ana.getByTestId('suma-ida')).toHaveTextContent(/^49$/);
    expect(ana.getByTestId('suma-total')).toHaveTextContent(/^49$/);
    // Cinco bogeys sin golpes recibidos: un punto cada uno
    expect(ana.getByTestId('suma-extra-ida')).toHaveTextContent(/^5$/);
    expect(ana.getByTestId('suma-extra-total')).toHaveTextContent(/^5$/);
    expect(
      ana.getAllByTestId('extra').filter((c) => c.textContent !== ''),
    ).toHaveLength(5);
  });

  it('P11: sin nada validado, Golpes con su suma y Pts sin nada', () => {
    const sinValidar = Array.from({ length: 18 }, (_, i) =>
      i < 3
        ? hoyo(i + 1, { marker_score: 5, marker_submitted: true })
        : hoyo(i + 1),
    );
    pintar({
      scoringView: vista('STABLEFORD', [jugador('ana', 'JUGANDO', sinValidar)]),
    });
    const ana = within(dibujoDeAna());

    // Lo que se ve: el golpe que le puso su marcador
    expect(ana.getByTestId('suma-ida')).toHaveTextContent(/^15$/);
    expect(ana.getByTestId('suma-total')).toHaveTextContent(/^15$/);
    expect(ana.getByTestId('suma-extra-ida')).toHaveTextContent(/^-$/);
    expect(ana.getByTestId('suma-extra-total')).toHaveTextContent(/^-$/);
  });

  it('P11: en un descuadre sin el lado del jugador no hay nada que sumar', () => {
    const descuadres = [
      hoyo(1, {
        own_score: 4,
        own_submitted: true,
        marker_score: 7,
        marker_submitted: true,
        status: 'MISMATCH',
      }),
      hoyo(2, { marker_score: 6, marker_submitted: true, status: 'MISMATCH' }),
      ...Array.from({ length: 16 }, (_, i) => hoyo(i + 3)),
    ];
    pintar({
      scoringView: vista('STABLEFORD', [jugador('ana', 'JUGANDO', descuadres)]),
    });

    expect(within(dibujoDeAna()).getByTestId('suma-total')).toHaveTextContent(
      /^4$/,
    );
  });

  it('P11: en Medal igual, con el Neto solo de lo validado', () => {
    pintar({ scoringView: vista('MEDAL') });
    const ana = within(dibujoDeAna());

    expect(ana.getByTestId('suma-total')).toHaveTextContent(/^22$/);
    // Neto: 5 - 1 (un golpe recibido), 6 (la raya) y 4
    expect(ana.getByTestId('suma-extra-total')).toHaveTextContent(/^14$/);
  });

  it('P11: la leyenda avisa de que lo no validado suma pero no puntúa', () => {
    pintar();

    expect(
      within(dibujoDeAna()).getByText('scorecard.legend.notCountedYet'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('tarjeta-dibujo-bea')).queryByText(
        'scorecard.legend.notCountedYet',
      ),
    ).toBeNull();
  });

  it('P11: en el móvil, la fila de la vuelta sigue aunque no haya nada validado', () => {
    pantalla.movil = true;
    pintar();
    const ana = within(dibujoDeAna());

    expect(ana.getByTestId('suma-ida')).toHaveTextContent(/^22$/);
    expect(ana.getByTestId('suma-vuelta')).toHaveTextContent(/^-$/);
    expect(ana.getByTestId('suma-extra-vuelta')).toHaveTextContent(/^-$/);
  });

  it('P12: la leyenda, solo con lo que aparece en esa tarjeta', () => {
    pintar();
    const marcas = (jugadorId) =>
      within(screen.getByTestId(`tarjeta-dibujo-${jugadorId}`))
        .queryAllByRole('listitem')
        .map((li) => li.dataset.marca);

    expect(marcas('ana')).toEqual([
      'birdie',
      'bogey',
      'strokeReceived',
      'mismatch',
      'pending',
      'nota',
    ]);
    // La de Bea, sin nada anotado, no tiene qué explicar
    expect(marcas('bea')).toEqual([]);
  });

  it('P13: la mía, con el realce en la cabecera', () => {
    pintar();
    const cabeceraDe = (id) =>
      within(screen.getByTestId(`tarjeta-dibujo-${id}`)).getByTestId(
        'cabecera-de-la-tarjeta',
      );

    expect(cabeceraDe('ana')).toHaveClass('bg-realce/65');
    expect(cabeceraDe('bea')).not.toHaveClass('bg-realce/65');
  });

  it('P14: el no presentado, la cabecera sola', () => {
    pintar({
      scoringView: vista('STABLEFORD', [
        jugador('ana', 'JUGANDO', hoyosDeAna),
        jugador('bea', 'NO_PRESENTADO', sinGolpes(), { played: false }),
      ]),
    });
    const bea = within(screen.getByTestId('tarjeta-bea'));

    expect(bea.getByTestId('cabecera-bea')).toHaveTextContent(
      'partida.noShowTotal',
    );
    expect(bea.queryByRole('table')).toBeNull();
    expect(bea.queryByTestId('leyenda-de-la-tarjeta')).toBeNull();
    expect(bea.queryByTestId('hoyo-bea-1')).toBeNull();
  });

  it.each([[false], [true]])(
    'P15: con el hándicap del hoyo, su columna «Hcp hoyo» (móvil: %s)',
    (movil) => {
      pantalla.movil = movil;
      const conIndice = (hoyos) =>
        hoyos.map((h) => ({ ...h, stroke_index: 19 - h.hole }));
      pintar({
        scoringView: vista('STABLEFORD', [
          jugador('bea', 'ENTREGADA', conIndice(sinGolpes())),
          jugador('ana', 'JUGANDO', conIndice(hoyosDeAna)),
        ]),
      });
      const ana = within(dibujoDeAna());

      expect(ana.getAllByTestId('hcp').map((c) => c.textContent)).toEqual(
        Array.from({ length: 18 }, (_, i) => String(18 - i)),
      );
      expect(ana.getAllByText('scorecard.si').length).toBeGreaterThan(0);
    },
  );

  it('P15: si no llega en ningún hoyo (una API anterior), sin esa columna', () => {
    pintar();

    expect(within(dibujoDeAna()).queryAllByTestId('hcp')).toHaveLength(0);
    expect(within(dibujoDeAna()).queryByText('scorecard.si')).toBeNull();
  });

  it('P18: las barras de cada jugador en la cabecera, con su género, junto al hándicap de juego', () => {
    pintar({
      scoringView: vista('STABLEFORD', [
        jugador('bea', 'ENTREGADA', sinGolpes(), {
          tee_color: 'RED',
          tee_gender: 'FEMALE',
        }),
        jugador('ana', 'JUGANDO', hoyosDeAna, { tee_gender: 'MALE' }),
        jugador('cai', 'JUGANDO', sinGolpes(), { tee_color: null }),
      ]),
    });
    const barrasDe = (id) =>
      within(screen.getByTestId(`cabecera-${id}`)).queryByTestId(
        `barras-${id}`,
      );

    expect(barrasDe('ana')).toHaveTextContent(
      /^form\.teeColors\.YELLOW \{"defaultValue":"YELLOW"\} \(M\)$/,
    );
    expect(barrasDe('bea')).toHaveTextContent(
      /^form\.teeColors\.RED \{"defaultValue":"RED"\} \(F\)$/,
    );
    // Junto al hándicap de juego, en la línea de debajo del nombre
    expect(barrasDe('ana').parentElement).toContainElement(
      screen.getByTestId('hcp-de-juego-ana'),
    );
    expect(barrasDe('ana').parentElement).not.toContainElement(
      screen.getByTestId('nombre-ana'),
    );
    // Sin color no se inventa una barra
    expect(barrasDe('cai')).toBeNull();
  });

  it('P16: la validación no es un color: ni verde ni fondo de mejor bola', () => {
    pintar();

    expect(dibujoDeAna().innerHTML).not.toMatch(/text-exito|bg-mejor-bola/);
  });

  it.each([[false], [true]])(
    'P17: quien organiza toca cada hoyo (44 px) y tiene sus herramientas en el pie (móvil: %s)',
    (movil) => {
      pantalla.movil = movil;
      pintar({ organiza: true });

      const boton = hoyoDeAna(1);
      expect(boton.tagName).toBe('BUTTON');
      expect(boton).toHaveClass('min-h-11', 'w-full');
      expect(boton).not.toHaveClass('min-w-11');
      expect(boton).toHaveAccessibleName(
        'partida.correct {"jugador":"ANA","hoyo":1,"golpe":"5"}',
      );
      // El sin validar lo dice también el botón: su etiqueta tapa el texto
      // de la casilla (CodeRabbit, 22 dic)
      expect(hoyoDeAna(4).getAttribute('aria-label')).toMatch(
        /^partida\.correct .*\. scorecard\.legend\.pending$/,
      );
      const pie = within(dibujoDeAna()).getByTestId('pie-de-la-tarjeta');
      expect(
        within(pie).getByRole('button', {
          name: /^partida\.retirePlayer /,
        }),
      ).toBeInTheDocument();
      // La entregada no se toca: se reabre
      expect(screen.getByTestId('hoyo-bea-1').tagName).not.toBe('BUTTON');
      expect(
        within(screen.getByTestId('tarjeta-dibujo-bea')).getByRole('button', {
          name: /^partida\.reopen /,
        }),
      ).toBeInTheDocument();
    },
  );

  it('P19: con hándicap plus cede golpes: la raya, «Golpe cedido» y su marca en la leyenda', () => {
    const plus = [
      hoyo(1, validado(4, { strokes_received: -1 })),
      ...Array.from({ length: 17 }, (_, i) => hoyo(i + 2)),
    ];
    pintar({
      scoringView: vista('STABLEFORD', [
        jugador('ana', 'JUGANDO', plus, { playing_handicap: -1 }),
      ]),
    });
    const puntos = within(hoyoDeAna(1)).getByTestId('stroke-dots');

    expect(puntos).toHaveAttribute('title', 'scorecard.legend.strokeGiven');
    expect(puntos.firstChild).not.toHaveClass('rounded-full');
    expect(
      within(dibujoDeAna())
        .getAllByRole('listitem')
        .map((li) => li.dataset.marca),
    ).toEqual(['strokeGiven']);
  });

  it('P19: con golpes recibidos, «Golpe recibido»', () => {
    pintar();

    expect(within(hoyoDeAna(1)).getByTestId('stroke-dots')).toHaveAttribute(
      'title',
      'scorecard.legend.strokeReceived',
    );
  });

  describe('P20: el corrector de quien organiza', () => {
    const alaVista = vi.fn();
    beforeEach(() => {
      alaVista.mockClear();
      globalThis.Element.prototype.scrollIntoView = alaVista;
    });

    it.each([[false], [true]])(
      'al tocar un hoyo se trae a la vista y el foco va a su primer desplegable (móvil: %s)',
      (movil) => {
        pantalla.movil = movil;
        pintar({ organiza: true });

        fireEvent.click(hoyoDeAna(1));

        const panel = screen.getByTestId('corregir-ana-1');
        expect(panel).toContainElement(document.activeElement);
        expect(document.activeElement).toBe(
          within(panel).getByRole('combobox', { name: 'partida.ownSide' }),
        );
        expect(alaVista).toHaveBeenCalledWith({ block: 'nearest' });
      },
    );

    it('al tocar otro hoyo, el foco pasa al corrector del nuevo', () => {
      pintar({ organiza: true });

      fireEvent.click(hoyoDeAna(1));
      fireEvent.click(hoyoDeAna(5));

      expect(screen.queryByTestId('corregir-ana-1')).toBeNull();
      expect(screen.getByTestId('corregir-ana-5')).toContainElement(
        document.activeElement,
      );
      expect(alaVista).toHaveBeenCalledTimes(2);
    });

    it('al cancelar, el foco vuelve a la casilla', () => {
      pintar({ organiza: true });
      fireEvent.click(hoyoDeAna(1));

      fireEvent.click(screen.getByRole('button', { name: 'partida.cancel' }));

      expect(screen.queryByTestId('corregir-ana-1')).toBeNull();
      expect(document.activeElement).toBe(hoyoDeAna(1));
    });

    it('al guardar, el foco vuelve a la casilla', async () => {
      pintar({ organiza: true });
      fireEvent.click(hoyoDeAna(1));
      fireEvent.change(
        screen.getByRole('combobox', { name: 'partida.ownSide' }),
        { target: { value: '6' } },
      );

      fireEvent.click(screen.getByRole('button', { name: 'partida.save' }));

      await waitFor(() =>
        expect(screen.queryByTestId('corregir-ana-1')).toBeNull(),
      );
      await waitFor(() => expect(document.activeElement).toBe(hoyoDeAna(1)));
    });
  });

  it('P21: las casillas que se tocan llenan su celda y la tabla les deja 44 px', () => {
    pintar({ organiza: true });
    const tablaDe = (id) =>
      screen.getByTestId(`tarjeta-dibujo-${id}`).querySelector('table');

    expect(tablaDe('ana')).toHaveClass('min-w-[43rem]');
    expect(hoyoDeAna(1).closest('td')).toContainElement(hoyoDeAna(1));
    // La entregada no se toca: su tabla, la de siempre
    expect(tablaDe('bea')).toHaveClass('min-w-[36rem]');
    // El descuadre, en una línea
    expect(hoyoDeAna(2).querySelector('.bg-error-suave')).toHaveClass(
      'whitespace-nowrap',
    );
  });

  it('P21: quien solo mira, la tabla de siempre', () => {
    pintar();

    expect(dibujoDeAna().querySelector('table')).toHaveClass('min-w-[36rem]');
  });

  it('P17: quien solo mira no tiene pie ni botones en los hoyos', () => {
    pintar();

    expect(hoyoDeAna(1).tagName).not.toBe('BUTTON');
    expect(screen.queryByTestId('pie-de-la-tarjeta')).toBeNull();
  });
});
