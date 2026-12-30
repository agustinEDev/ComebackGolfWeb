import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

/**
 * De la fila de la clasificación a la tarjeta (29 dic 2026, tabla aprobada).
 *
 * | Caso                                         | Qué pasa                              |
 * |----------------------------------------------|---------------------------------------|
 * | Una tarjeta que puedo abrir                  | El nombre enlaza a su partida         |
 * | Sin nada anotado (lista vacía)               | El nombre, sin enlace                 |
 * | Sin sesión (fila sin id)                     | Sin enlace                            |
 * | Sin saber la competición                     | Sin enlace                            |
 * | Varias jornadas                              | Botón que despliega la lista y elijo  |
 * | Otra fila con varias                         | Solo una lista abierta cada vez       |
 * | Mi fila fuera del corte del scratch          | También enlaza                        |
 * | Una API anterior, sin `playedCards`          | Sin enlace, sin romperse              |
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, params) =>
      params ? `${clave} ${JSON.stringify(params)}` : clave,
    i18n: { language: 'es' },
  }),
}));

const Clasificacion = (await import('./Clasificacion')).default;

const MANANA = {
  groupId: 'g-manana',
  roundId: 'r1',
  roundDate: '2030-10-12',
  sessionType: 'MORNING',
};
const TARDE = {
  groupId: 'g-tarde',
  roundId: 'r2',
  roundDate: '2030-10-13',
  sessionType: 'AFTERNOON',
};
const fila = (userId, playedCards, extra = {}) => ({
  position: 1,
  tied: false,
  userId,
  name: `Jugador ${userId}`,
  category: null,
  handicap: 10,
  value: 36,
  cards: 1,
  thru: 18,
  status: 'CLASIFICADO',
  playedCards,
  ...extra,
});
const pintar = async (rows, props = {}, extra = {}) => {
  const pedir = vi.fn().mockResolvedValue({
    tournamentType: 'STABLEFORD',
    scale: 'NETA',
    rule: 'ACCUMULATED',
    category: null,
    rows,
    me: null,
    ...extra,
  });
  render(
    <MemoryRouter>
      <Clasificacion
        pedir={pedir}
        userId="yo"
        activa
        competitionId="c1"
        {...props}
      />
    </MemoryRouter>,
  );
  await screen.findByRole('table', { name: 'partida.standingsTable' });
};

describe('Clasificacion · tocar a un jugador abre su tarjeta', () => {
  beforeEach(() => vi.clearAllMocks());

  it('con una tarjeta, el nombre enlaza a su partida con él marcado', async () => {
    await pintar([fila('ana', [MANANA])]);

    const enlace = screen.getByTestId('abrir-tarjeta-ana');
    expect(enlace).toHaveAttribute(
      'href',
      '/competitions/c1/groups/g-manana?jugador=ana',
    );
    expect(enlace).toHaveTextContent('Jugador ana');
    expect(enlace).toHaveAccessibleName(
      'partida.openCardOf {"nombre":"Jugador ana"}',
    );
    expect(screen.getByTestId('fila-ana')).toHaveAttribute('data-abre', 'true');
  });

  it('sin nada anotado, el nombre no enlaza', async () => {
    await pintar([fila('ana', [])]);

    const suFila = screen.getByTestId('fila-ana');
    expect(suFila).toHaveTextContent('Jugador ana');
    expect(within(suFila).queryByRole('link')).toBeNull();
    expect(within(suFila).queryByRole('button')).toBeNull();
    expect(suFila).not.toHaveAttribute('data-abre');
  });

  it('sin sesión, la fila llega sin id y no enlaza', async () => {
    await pintar([fila(null, [MANANA])], { userId: undefined });

    expect(screen.queryByRole('link')).toBeNull();
  });

  it('sin saber de qué competición es, no enlaza', async () => {
    await pintar([fila('ana', [MANANA])], { competitionId: null });

    expect(screen.queryByRole('link')).toBeNull();
  });

  it('con una API anterior, sin el campo, no enlaza ni se rompe', async () => {
    await pintar([fila('ana', undefined)]);

    expect(screen.getByTestId('fila-ana')).toHaveTextContent('Jugador ana');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('con varias jornadas, despliega la lista y cada una lleva a su partida', async () => {
    await pintar([fila('ana', [MANANA, TARDE])]);

    const boton = screen.getByTestId('elegir-tarjeta-ana');
    expect(boton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('jornadas-de-ana')).toBeNull();

    fireEvent.click(boton);

    expect(boton).toHaveAttribute('aria-expanded', 'true');
    const lista = screen.getByRole('list', {
      name: 'partida.chooseRound {"nombre":"Jugador ana"}',
    });
    expect(boton).toHaveAttribute('aria-controls', lista.id);
    const enlaces = within(lista).getAllByRole('link');
    expect(enlaces.map((e) => e.getAttribute('href'))).toEqual([
      '/competitions/c1/groups/g-manana?jugador=ana',
      '/competitions/c1/groups/g-tarde?jugador=ana',
    ]);
    // Por calendario, con su día y su sesión
    expect(enlaces[0]).toHaveTextContent('12');
    expect(enlaces[0]).toHaveTextContent('partida.session.MORNING');
    expect(enlaces[1]).toHaveTextContent('13');
    expect(enlaces[1]).toHaveTextContent('partida.session.AFTERNOON');

    fireEvent.click(boton);

    expect(boton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('jornadas-de-ana')).toBeNull();
  });

  it('solo una lista abierta cada vez', async () => {
    await pintar([
      fila('ana', [MANANA, TARDE]),
      fila('luis', [MANANA, TARDE], { position: 2 }),
    ]);

    fireEvent.click(screen.getByTestId('elegir-tarjeta-ana'));
    fireEvent.click(screen.getByTestId('elegir-tarjeta-luis'));

    expect(screen.queryByTestId('jornadas-de-ana')).toBeNull();
    expect(screen.getByTestId('jornadas-de-luis')).toBeInTheDocument();
    expect(screen.getByTestId('elegir-tarjeta-ana')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('mi fila fuera del corte del scratch también enlaza', async () => {
    await pintar(
      [fila('ana', [MANANA])],
      {},
      { me: fila('yo', [TARDE], { position: 30 }) },
    );

    const mia = screen.getByTestId('fila-fuera-del-corte');
    expect(within(mia).getByRole('link')).toHaveAttribute(
      'href',
      '/competitions/c1/groups/g-tarde?jugador=yo',
    );
  });

  // Lo que salió de la revisión (29 dic 2026)
  it('la partida desde la que miro no se enlaza: sus tarjetas ya están en su pestaña', async () => {
    await pintar(
      [
        fila('ana', [MANANA]),
        fila('luis', [TARDE], { position: 2 }),
        fila('eva', [MANANA, TARDE], { position: 3 }),
      ],
      { estaPartida: 'g-manana' },
    );

    expect(screen.queryByTestId('abrir-tarjeta-ana')).toBeNull();
    expect(screen.getByTestId('fila-ana')).not.toHaveAttribute('data-abre');
    expect(screen.getByTestId('abrir-tarjeta-luis')).toBeInTheDocument();
    // Con dos jornadas y una aquí mismo, queda la otra: enlace directo
    expect(screen.getByTestId('abrir-tarjeta-eva')).toHaveAttribute(
      'href',
      '/competitions/c1/groups/g-tarde?jugador=eva',
    );
  });

  it('con la lista cerrada no dice controlar nada', async () => {
    await pintar([fila('ana', [MANANA, TARDE])]);

    const boton = screen.getByTestId('elegir-tarjeta-ana');
    expect(boton).not.toHaveAttribute('aria-controls');
  });

  it('el foco se ve: no se le quita el anillo', async () => {
    await pintar([
      fila('ana', [MANANA]),
      fila('luis', [MANANA, TARDE], { position: 2 }),
    ]);

    for (const id of ['abrir-tarjeta-ana', 'elegir-tarjeta-luis']) {
      expect(screen.getByTestId(id).className).not.toMatch(/outline-none/);
    }
  });

  it('al filtrar por categoría, la lista abierta se cierra', async () => {
    await pintar([
      fila('ana', [MANANA, TARDE], { category: 1 }),
      fila('luis', [MANANA], { category: 2, position: 2 }),
    ]);
    fireEvent.click(screen.getByTestId('elegir-tarjeta-ana'));
    expect(screen.getByTestId('jornadas-de-ana')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('partida.category'), {
      target: { value: '1' },
    });
    await screen.findByTestId('elegir-tarjeta-ana');

    expect(screen.queryByTestId('jornadas-de-ana')).toBeNull();
  });

  it('la lista abierta sigue abierta tras una relectura', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await pintar([fila('ana', [MANANA, TARDE])], { cada: 1000 });
      fireEvent.click(screen.getByTestId('elegir-tarjeta-ana'));

      await vi.advanceTimersByTimeAsync(2500);

      expect(screen.getByTestId('jornadas-de-ana')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('avisa justo antes de irse, con la fila: del enlace directo y de cada jornada', async () => {
    const alAbrir = vi.fn();
    await pintar(
      [fila('ana', [MANANA]), fila('luis', [MANANA, TARDE], { position: 2 })],
      { alAbrir },
    );

    fireEvent.click(screen.getByTestId('abrir-tarjeta-ana'));
    expect(alAbrir).toHaveBeenCalledTimes(1);
    expect(alAbrir.mock.calls[0][0]).toMatchObject({ userId: 'ana' });

    // Desplegar la lista no es irse
    fireEvent.click(screen.getByTestId('elegir-tarjeta-luis'));
    expect(alAbrir).toHaveBeenCalledTimes(1);

    fireEvent.click(
      within(screen.getByTestId('jornadas-de-luis')).getAllByRole('link')[1],
    );
    expect(alAbrir).toHaveBeenCalledTimes(2);
    expect(alAbrir.mock.calls[1][0]).toMatchObject({ userId: 'luis' });
  });

  it('abrirla en otra pestaña (Ctrl, Cmd, Mayús, Alt o botón central) no avisa: de aquí no se va', async () => {
    const alAbrir = vi.fn();
    await pintar(
      [fila('ana', [MANANA]), fila('luis', [MANANA, TARDE], { position: 2 })],
      { alAbrir },
    );
    const directo = screen.getByTestId('abrir-tarjeta-ana');
    fireEvent.click(screen.getByTestId('elegir-tarjeta-luis'));
    const jornada = within(screen.getByTestId('jornadas-de-luis')).getAllByRole(
      'link',
    )[0];

    for (const enlace of [directo, jornada]) {
      for (const como of [
        { ctrlKey: true },
        { metaKey: true },
        { shiftKey: true },
        { altKey: true },
        { button: 1 },
      ]) {
        fireEvent.click(enlace, como);
      }
    }

    expect(alAbrir).not.toHaveBeenCalled();
  });
});
