import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import Tarjeta from './Tarjeta';
import { Marca } from './marcasDeLaLeyenda';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key }),
}));

/**
 * La tarjeta única (Agustín, 22 dic 2026: «la tarjeta que se haga con tres
 * componentes diferentes no tiene sentido»). Una pieza que SOLO dibuja la
 * tarjeta de un jugador: vertical en el móvil, tumbada en tablet y ordenador.
 * Quien la usa decide qué va en cada casilla.
 *
 *   #    caso                                   | vertical           | horizontal
 *   -----|---------------------------------------|--------------------|---------------------
 *   U1   18 hoyos                               | 18 filas + 3 sumas | ida y vuelta, 2 tablas
 *   U2   9 hoyos                                | sin ida ni vuelta  | una tabla, con TOTAL
 *   U3   con hándicap del hoyo                  | columna Hcp        | fila Hcp
 *   U4   sin él (la vista del torneo no lo trae)| sin columna        | sin fila
 *   U5   columna extra (puntos o neto)          | columna            | fila con su nombre
 *   U6   resultado del hoyo (match play)        | columna            | fila
 *   U7   la bola que cuenta para la pareja      | punto lima a la izquierda del golpe,
 *                                               | no el fondo de la fila; se dice a
 *                                               | quien no lo ve
 *   U8   la mía                                 | la cabecera, con el fondo de realce
 *   U9   leyenda                                | debajo, solo con sus marcas
 *   U10  pie (acciones del organizador)         | debajo de la leyenda
 *   U11  el equipo                              | su color en la cabecera
 *   U12  la mía                                 | con el borde de realce, en las dos
 *   U13  barra parcial: solo los hoyos 10-18    | la vuelta sola, con su total;
 *                                               | sin tabla ni fila de ida vacías
 *   U14  barra parcial: la ida acaba en el 6    | la suma de la ida, tras el 6
 *   U15  casillas que se tocan (tumbada)        | la tabla, con sitio para 44 px por hoyo
 *   U16  ids propios de quien la usa (tumbada)  | también hcp, extra y su suma
 */
const hoyos = (n = 18, extra = {}) =>
  Array.from({ length: n }, (_, i) => ({
    holeNumber: i + 1,
    par: 4,
    strokeIndex: i + 1,
    casilla: <span data-testid={`casilla-${i + 1}`}>{4 + (i % 2)}</span>,
    ...extra,
  }));

const base = {
  clave: 'ana',
  testId: 'tarjeta-ana',
  cabecera: <span>Ana</span>,
  sumas: { ida: 40, vuelta: 41, total: 81 },
};

const pinta = (props) =>
  render(<Tarjeta {...base} hoyos={hoyos()} {...props} />);

describe.each([['vertical'], ['horizontal']])('Tarjeta %s', (orientacion) => {
  const vertical = orientacion === 'vertical';

  it('U1: los 18 hoyos, con ida, vuelta y total', () => {
    pinta({ vertical });
    const tarjeta = screen.getByTestId('tarjeta-ana');

    for (let n = 1; n <= 18; n += 1) {
      expect(within(tarjeta).getByTestId(`casilla-${n}`)).toBeInTheDocument();
    }
    expect(within(tarjeta).getByTestId('suma-ida')).toHaveTextContent('40');
    expect(within(tarjeta).getByTestId('suma-vuelta')).toHaveTextContent('41');
    expect(within(tarjeta).getByTestId('suma-total')).toHaveTextContent('81');
    expect(tarjeta.querySelectorAll('table')).toHaveLength(vertical ? 1 : 2);
  });

  it('U2: con 9 hoyos no hay ida ni vuelta, solo el total', () => {
    pinta({ vertical, hoyos: hoyos(9), sumas: { total: 40 } });
    const tarjeta = screen.getByTestId('tarjeta-ana');

    expect(within(tarjeta).queryByTestId('suma-vuelta')).toBeNull();
    expect(within(tarjeta).getByTestId('suma-total')).toHaveTextContent('40');
    expect(tarjeta.querySelectorAll('table')).toHaveLength(1);
  });

  it('U3: con hándicap del hoyo, lo enseña', () => {
    pinta({ vertical });

    expect(screen.getAllByTestId('hcp')).toHaveLength(18);
    // Una vez en la vertical; en la tumbada, en la ida y en la vuelta
    expect(screen.getAllByText('scorecard.si')).toHaveLength(vertical ? 1 : 2);
  });

  it('U4: sin hándicap del hoyo, ni columna ni fila', () => {
    pinta({ vertical, hoyos: hoyos(18, { strokeIndex: null }) });

    expect(screen.queryAllByTestId('hcp')).toHaveLength(0);
    expect(screen.queryByText('scorecard.si')).toBeNull();
  });

  it('U5: la columna extra, con su nombre y sus sumas', () => {
    pinta({
      vertical,
      columnaExtra: 'Pts',
      hoyos: hoyos(18, { extra: <span>2</span> }),
      sumasExtra: { ida: 18, vuelta: 18, total: 36 },
    });

    expect(screen.getAllByTestId('extra')).toHaveLength(18);
    expect(screen.getAllByText('Pts').length).toBeGreaterThan(0);
    expect(screen.getByTestId('suma-extra-total')).toHaveTextContent('36');
    expect(screen.getByTestId('suma-extra-ida')).toHaveTextContent('18');
  });

  it('U6: el resultado del hoyo, con su texto y su clase', () => {
    pinta({
      vertical,
      conResultado: true,
      hoyos: hoyos(18, {
        resultado: { texto: 'Gana', clase: 'text-exito' },
      }),
    });
    const resultados = screen.getAllByTestId('resultado');

    expect(resultados).toHaveLength(18);
    expect(resultados[0]).toHaveTextContent('Gana');
    expect(resultados[0]).toHaveClass('text-exito');
  });

  it('U7: la bola que cuenta para la pareja, con el punto lima y sin fondo de fila', () => {
    pinta({
      vertical,
      hoyos: hoyos().map((h) => ({ ...h, mejorBola: h.holeNumber === 3 })),
    });
    const tarjeta = screen.getByTestId('tarjeta-ana');
    const puntos = within(tarjeta).getAllByTestId('punto-de-la-pareja');

    expect(puntos).toHaveLength(1);
    const celda = puntos[0].closest('td');
    expect(within(celda).getByTestId('casilla-3')).toBeInTheDocument();
    // Se dice también a quien no lo ve
    expect(celda).toHaveTextContent('scorecard.legend.countsForPair');
    expect(celda.closest('[data-mejor-bola]').dataset.mejorBola).toBe('true');
    expect(tarjeta.innerHTML).not.toMatch(/bg-mejor-bola/);
  });

  it('U8: la mía, con el fondo de realce en la cabecera', () => {
    pinta({ vertical, esMia: true });

    expect(screen.getByTestId('cabecera-de-la-tarjeta')).toHaveClass(
      'bg-realce/65',
    );
  });

  it('U9 y U10: la leyenda con sus marcas y, debajo, el pie', () => {
    pinta({
      vertical,
      marcas: [Marca.BIRDIE, Marca.GOLPE_RECIBIDO],
      pie: <button type="button">Reabrir</button>,
    });
    const tarjeta = screen.getByTestId('tarjeta-ana');
    const leyenda = within(tarjeta).getByTestId('leyenda-de-la-tarjeta');
    const pie = within(tarjeta).getByTestId('pie-de-la-tarjeta');

    expect(within(leyenda).getAllByRole('listitem')).toHaveLength(2);
    expect(within(pie).getByRole('button')).toHaveTextContent('Reabrir');
    expect(
      leyenda.compareDocumentPosition(pie) &
        globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('U9: sin marcas ni pie, nada debajo', () => {
    pinta({ vertical });

    expect(screen.queryByTestId('leyenda-de-la-tarjeta')).toBeNull();
    expect(screen.queryByTestId('pie-de-la-tarjeta')).toBeNull();
  });

  it('U11: el color del equipo, en la cabecera', () => {
    pinta({ vertical, equipo: 'A' });

    expect(screen.getByTestId('cabecera-de-la-tarjeta')).toHaveClass(
      'border-team-a',
    );
  });

  it('U12: la mía, con el borde de realce', () => {
    pinta({ vertical, esMia: true });
    expect(screen.getByTestId('tarjeta-ana')).toHaveClass('border-tinta');
    expect(screen.getByTestId('tarjeta-ana')).not.toHaveClass('border-linea');
  });

  it('U12: la de otro, con el borde de siempre', () => {
    pinta({ vertical });
    expect(screen.getByTestId('tarjeta-ana')).toHaveClass('border-linea');
  });

  it('U13: con solo los hoyos 10 a 18, la vuelta sola con su total', () => {
    pinta({
      vertical,
      hoyos: hoyos().slice(9),
      sumas: { total: 41 },
      columnaExtra: 'Pts',
      sumasExtra: { total: 17 },
    });
    const tarjeta = screen.getByTestId('tarjeta-ana');

    expect(tarjeta.querySelectorAll('table')).toHaveLength(1);
    expect(within(tarjeta).queryByTestId('casilla-1')).toBeNull();
    expect(within(tarjeta).getByTestId('casilla-10')).toBeInTheDocument();
    expect(within(tarjeta).getByTestId('suma-total')).toHaveTextContent('41');
    expect(within(tarjeta).getByTestId('suma-extra-total')).toHaveTextContent(
      '17',
    );
    expect(within(tarjeta).queryByTestId('suma-ida')).toBeNull();
    if (!vertical) {
      // El tramo que hay lleva el total: no se queda en «-»
      expect(within(tarjeta).getByTestId('suma-vuelta')).toHaveTextContent(
        '41',
      );
    }
  });

  it('U14: si la ida acaba antes del 9, su suma va tras su último hoyo', () => {
    pinta({
      vertical,
      hoyos: hoyos().filter((h) => h.holeNumber <= 6 || h.holeNumber > 9),
    });
    const tarjeta = screen.getByTestId('tarjeta-ana');
    const ida = within(tarjeta).getByTestId('suma-ida');

    expect(ida).toHaveTextContent('40');
    const antes = (a, b) =>
      Boolean(
        a.compareDocumentPosition(b) &
        globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
      );
    if (vertical) {
      // Tras el 6 y antes del 10
      expect(antes(within(tarjeta).getByTestId('casilla-6'), ida)).toBe(true);
      expect(antes(ida, within(tarjeta).getByTestId('casilla-10'))).toBe(true);
    }
  });
});

describe('Tarjeta tumbada · lo suyo', () => {
  it('U15: con casillas que se tocan, la tabla deja 44 px por hoyo', () => {
    const { rerender } = render(
      <Tarjeta {...base} hoyos={hoyos()} casillasTactiles />,
    );
    for (const tabla of screen
      .getByTestId('tarjeta-ana')
      .querySelectorAll('table')) {
      expect(tabla).toHaveClass('min-w-[43rem]', 'table-fixed');
      expect(tabla).not.toHaveClass('min-w-[36rem]');
    }

    rerender(<Tarjeta {...base} hoyos={hoyos()} />);
    for (const tabla of screen
      .getByTestId('tarjeta-ana')
      .querySelectorAll('table')) {
      expect(tabla).toHaveClass('min-w-[36rem]');
    }
  });

  it('U16: quien la usa puede poner sus ids también al hcp, al extra y a su suma', () => {
    render(
      <Tarjeta
        {...base}
        hoyos={hoyos(18, { extra: <span>2</span> })}
        columnaExtra="Pts"
        sumasExtra={{ ida: 18, vuelta: 18, total: 36 }}
        idDe={{
          hcp: (n) => `hcp-ana-${n}`,
          extra: (n) => `extra-ana-${n}`,
          sumaExtra: (tramo) => `suma-extra-ana-${tramo}`,
        }}
      />,
    );

    expect(screen.getByTestId('hcp-ana-3')).toHaveTextContent('3');
    expect(screen.getByTestId('extra-ana-18')).toHaveTextContent('2');
    expect(screen.getByTestId('suma-extra-ana-total')).toHaveTextContent('36');
    expect(screen.queryByTestId('hcp')).toBeNull();
    expect(screen.queryByTestId('suma-extra-total')).toBeNull();
  });
});
