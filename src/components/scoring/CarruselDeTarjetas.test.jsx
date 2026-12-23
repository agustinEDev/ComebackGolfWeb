import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import CarruselDeTarjetas from './CarruselDeTarjetas';

/**
 * FE #739 · en el móvil, una tarjeta por participante que se pasa deslizando.
 * Lo que se desliza es la tarjeta entera, que encaja en su sitio: la página no
 * se desplaza de lado. Arriba, los nombres para saltar a una; abajo, los puntos
 * que dicen en cuál estás.
 */
const TARJETAS = [
  {
    clave: 'nacho',
    nombre: 'Nacho',
    equipo: 'A',
    contenido: <p>tarjeta de Nacho</p>,
  },
  {
    clave: 'luna',
    nombre: 'Luna',
    equipo: 'B',
    contenido: <p>tarjeta de Luna</p>,
  },
  {
    clave: 'oscar',
    nombre: 'Óscar',
    equipo: 'B',
    contenido: <p>tarjeta de Óscar</p>,
  },
];

// jsdom no maqueta: el ancho de cada tarjeta se fija a mano
const conAncho = (ancho = 320) => {
  const carril = screen.getByTestId('carril-de-tarjetas');
  Object.defineProperty(carril, 'clientWidth', {
    configurable: true,
    value: ancho,
  });
  carril.scrollTo = vi.fn();
  return carril;
};

const marcado = () =>
  screen
    .getAllByRole('tab')
    .findIndex((b) => b.getAttribute('aria-selected') === 'true');

describe('CarruselDeTarjetas', () => {
  it('K1: un nombre y una tarjeta por participante, la primera marcada', () => {
    render(<CarruselDeTarjetas tarjetas={TARJETAS} />);

    expect(screen.getAllByRole('tab').map((b) => b.textContent)).toEqual([
      'Nacho',
      'Luna',
      'Óscar',
    ]);
    expect(screen.getAllByRole('tabpanel')).toHaveLength(3);
    expect(screen.getByText('tarjeta de Luna')).toBeInTheDocument();
    expect(marcado()).toBe(0);
  });

  it('K2: tocar un nombre lo marca y desliza hasta su tarjeta', () => {
    render(<CarruselDeTarjetas tarjetas={TARJETAS} />);
    const carril = conAncho(320);

    fireEvent.click(screen.getByRole('tab', { name: 'Óscar' }));

    expect(marcado()).toBe(2);
    expect(carril.scrollTo).toHaveBeenCalledWith(
      expect.objectContaining({ left: 640 }),
    );
  });

  it('K3: deslizar con el dedo marca la tarjeta a la que se llega, con su punto', () => {
    render(<CarruselDeTarjetas tarjetas={TARJETAS} />);
    const carril = conAncho(320);

    carril.scrollLeft = 320;
    fireEvent.scroll(carril);

    expect(marcado()).toBe(1);
    const puntos = screen.getAllByTestId(/^punto-/);
    expect(puntos.map((p) => p.dataset.activo)).toEqual([
      'false',
      'true',
      'false',
    ]);
  });

  it('K4: con las flechas del teclado se pasa a la siguiente y a la anterior', () => {
    render(<CarruselDeTarjetas tarjetas={TARJETAS} />);
    const carril = conAncho(320);

    fireEvent.keyDown(carril, { key: 'ArrowRight' });
    expect(marcado()).toBe(1);
    fireEvent.keyDown(carril, { key: 'ArrowRight' });
    fireEvent.keyDown(carril, { key: 'ArrowRight' });
    expect(marcado()).toBe(2);
    fireEvent.keyDown(carril, { key: 'ArrowLeft' });
    expect(marcado()).toBe(1);
  });

  it('K5: con una sola tarjeta no hay nombres ni puntos que elegir', () => {
    render(<CarruselDeTarjetas tarjetas={[TARJETAS[0]]} />);

    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.queryAllByTestId(/^punto-/)).toHaveLength(0);
    expect(screen.getByText('tarjeta de Nacho')).toBeInTheDocument();
  });

  it('K6: arranca en la tarjeta que se le pida (la de quien mira)', () => {
    render(<CarruselDeTarjetas tarjetas={TARJETAS} inicial="luna" />);

    expect(marcado()).toBe(1);
  });

  it('K7: el carril contiene lo posicionado de dentro, para que no se salga de la pantalla', () => {
    // Visto en el Kind a 360 px: los textos para lectores de pantalla de una
    // figura (position: absolute) de la segunda tarjeta escapaban al recorte
    // del carril y el móvil alejaba la vista a 522 px. Un elemento absoluto se
    // recorta con su antepasado posicionado: el carril tiene que serlo
    render(<CarruselDeTarjetas tarjetas={TARJETAS} />);

    expect(screen.getByTestId('carril-de-tarjetas')).toHaveClass('relative');
  });

  it('K8 (FE #658): cada tarjeta se nombra con su nombre de arriba, que la controla', () => {
    render(<CarruselDeTarjetas tarjetas={TARJETAS} />);

    for (const nombre of ['Nacho', 'Luna', 'Óscar']) {
      const pestana = screen.getByRole('tab', { name: nombre });
      const panel = screen.getByRole('tabpanel', { name: nombre });
      expect(pestana.id).toBeTruthy();
      expect(panel).toHaveAttribute('aria-labelledby', pestana.id);
      expect(pestana).toHaveAttribute('aria-controls', panel.id);
    }
  });

  it('K9 (FE #658): dos carruseles en la misma pantalla no comparten ids de nombre', () => {
    render(
      <>
        <CarruselDeTarjetas tarjetas={TARJETAS} />
        <CarruselDeTarjetas tarjetas={TARJETAS} />
      </>,
    );

    const ids = screen.getAllByRole('tab').map((b) => b.id);
    expect(new Set(ids).size).toBe(6);
  });

  it('K10 (FE #658): con una sola tarjeta, sin nombres arriba, sigue nombrada', () => {
    render(<CarruselDeTarjetas tarjetas={[TARJETAS[0]]} />);

    expect(screen.getByRole('tabpanel', { name: 'Nacho' })).not.toHaveAttribute(
      'aria-labelledby',
    );
  });

  describe('dónde arranca, y que el sondeo no lo mueva (T6)', () => {
    // El ancho, ANTES de montar: el arranque se coloca en el montaje
    const anchoAntesDeMontar = (ancho = 320) =>
      vi
        .spyOn(globalThis.Element.prototype, 'clientWidth', 'get')
        .mockReturnValue(ancho);
    const carril = () => screen.getByTestId('carril-de-tarjetas');

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('T6-10: con inicial=luna arranca con el carril en la suya (320) y Luna marcada', () => {
      anchoAntesDeMontar(320);

      render(<CarruselDeTarjetas tarjetas={TARJETAS} inicial="luna" />);

      expect(carril().scrollLeft).toBe(320);
      expect(marcado()).toBe(1);
    });

    it('T6-11: deslizado a otra tarjeta, el sondeo (tarjetas nuevas u otra inicial) no lo recoloca', () => {
      anchoAntesDeMontar(320);
      const { rerender } = render(
        <CarruselDeTarjetas tarjetas={TARJETAS} inicial="luna" />,
      );
      carril().scrollTo = vi.fn();

      // A Nacho, con el dedo
      carril().scrollLeft = 0;
      fireEvent.scroll(carril());
      expect(marcado()).toBe(0);

      const deNuevo = TARJETAS.map((t) => ({ ...t }));
      rerender(<CarruselDeTarjetas tarjetas={deNuevo} inicial="luna" />);
      rerender(
        <CarruselDeTarjetas
          tarjetas={deNuevo.map((t) => ({ ...t }))}
          inicial="oscar"
        />,
      );

      expect(carril().scrollLeft).toBe(0);
      expect(carril().scrollTo).not.toHaveBeenCalled();
      expect(marcado()).toBe(0);
    });

    it.each([
      ['una inicial que no está', 'nadie'],
      ['la primera', 'nacho'],
    ])('T6-12: con %s no se toca el carril (0)', (_caso, inicial) => {
      anchoAntesDeMontar(320);

      render(<CarruselDeTarjetas tarjetas={TARJETAS} inicial={inicial} />);

      expect(carril().scrollLeft).toBe(0);
      expect(marcado()).toBe(0);
    });
  });
});

describe('CarruselDeTarjetas · con un diálogo dentro', () => {
  it('K9: las flechas dentro de un diálogo abierto en una tarjeta no pasan de tarjeta', () => {
    const conDialogo = [
      {
        ...TARJETAS[0],
        contenido: (
          <div role="dialog" aria-label="hoja">
            <button type="button">dentro</button>
          </div>
        ),
      },
      ...TARJETAS.slice(1),
    ];
    render(<CarruselDeTarjetas tarjetas={conDialogo} />);
    const carril = conAncho(320);
    fireEvent.keyDown(screen.getByRole('button', { name: 'dentro' }), {
      key: 'ArrowRight',
    });
    expect(marcado()).toBe(0);
    // Con el foco en el carrusel, siguen
    fireEvent.keyDown(carril, { key: 'ArrowRight' });
    expect(marcado()).toBe(1);
  });
});

describe('CarruselDeTarjetas · con un desplegable dentro', () => {
  // La tarjeta de un torneo lleva dentro el corrector del organizador (22 dic
  // 2026): en un desplegable, las flechas cambian su valor
  it('K10: las flechas dentro de un desplegable o de un campo no pasan de tarjeta', () => {
    const conCampos = [
      {
        ...TARJETAS[0],
        contenido: (
          <div>
            <select aria-label="golpes">
              <option>4</option>
              <option>5</option>
            </select>
            <input aria-label="nota" />
          </div>
        ),
      },
      ...TARJETAS.slice(1),
    ];
    render(<CarruselDeTarjetas tarjetas={conCampos} />);
    const carril = conAncho(320);

    fireEvent.keyDown(screen.getByRole('combobox', { name: 'golpes' }), {
      key: 'ArrowRight',
    });
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'nota' }), {
      key: 'ArrowRight',
    });
    expect(marcado()).toBe(0);
    fireEvent.keyDown(carril, { key: 'ArrowRight' });
    expect(marcado()).toBe(1);
  });

  it('K11: las flechas sobre un botón o un enlace de dentro no pasan de tarjeta (los formularios del perfil)', () => {
    const conBotones = [
      {
        ...TARJETAS[0],
        contenido: (
          <div>
            <button type="button">guardar</button>
            <a href="#ayuda">ayuda</a>
          </div>
        ),
      },
      ...TARJETAS.slice(1),
    ];
    render(<CarruselDeTarjetas tarjetas={conBotones} />);
    const carril = conAncho(320);

    fireEvent.keyDown(screen.getByRole('button', { name: 'guardar' }), {
      key: 'ArrowRight',
    });
    fireEvent.keyDown(screen.getByRole('link', { name: 'ayuda' }), {
      key: 'ArrowRight',
    });
    expect(marcado()).toBe(0);
    fireEvent.keyDown(carril, { key: 'ArrowRight' });
    expect(marcado()).toBe(1);
  });

  it('K12: solo la tarjeta que se ve recibe el foco y la leen los lectores; al pasar, cambia', () => {
    render(<CarruselDeTarjetas tarjetas={TARJETAS} />);
    const carril = conAncho(320);
    const inertes = () =>
      [...carril.children].map((tarjeta) => tarjeta.hasAttribute('inert'));

    expect(inertes()).toEqual(TARJETAS.map((_, i) => i !== 0));

    fireEvent.keyDown(carril, { key: 'ArrowRight' });

    expect(inertes()).toEqual(TARJETAS.map((_, i) => i !== 1));
  });

  describe('los bloques del perfil (23 dic 2026)', () => {
    // jsdom no maqueta ni trae ResizeObserver: uno de mentira que se puede disparar
    let ojos;
    const dispara = () => act(() => ojos.forEach((o) => o.avisa()));
    const conMedida = (nodo, propiedad, valor) =>
      Object.defineProperty(nodo, propiedad, {
        configurable: true,
        value: valor,
      });
    const CUATRO = ['Datos', 'Seguridad', 'Hándicap', 'Cuentas'].map((n) => ({
      clave: n.toLowerCase(),
      nombre: n,
      contenido: <p>bloque de {n}</p>,
    }));

    beforeEach(() => {
      ojos = [];
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(avisa) {
            this.avisa = avisa;
            this.vistos = [];
            this.suelto = false;
            ojos.push(this);
          }
          observe(nodo) {
            this.vistos.push(nodo);
          }
          disconnect() {
            this.suelto = true;
          }
        },
      );
    });
    afterEach(() => vi.unstubAllGlobals());

    // `fila`: lo que mide la fila entera; cada nombre, lo mismo salvo que se
    // digan sus anchos
    const mideLosNombres = (fila, disponible, anchos) => {
      const regla = screen.getByTestId('regla-de-nombres');
      const nombres = [...regla.children];
      const conAnchoDeVerdad = (nodo, width) => {
        nodo.getBoundingClientRect = () => ({ width });
      };
      conAnchoDeVerdad(regla, fila);
      nombres.forEach((nombre, i) =>
        conAnchoDeVerdad(
          nombre,
          anchos?.[i] ?? (fila - 6 * (nombres.length - 1)) / nombres.length,
        ),
      );
      conAnchoDeVerdad(screen.getByRole('tablist').parentElement, disponible);
      dispara();
    };

    it('P1: si los nombres caben, van en una fila', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} pestanasRepartidas />);
      mideLosNombres(300, 328);

      const lista = screen.getByRole('tablist');
      expect(lista.className).toContain('flex');
      expect(lista.className).not.toContain('grid');
      expect(lista.style.gridTemplateColumns).toBe('');
    });

    it('P1b: justo lo que hay, también cabe', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} pestanasRepartidas />);
      mideLosNombres(328, 328);

      expect(screen.getByRole('tablist').className).not.toContain('grid');
    });

    it.each([
      [4, 2],
      [5, 3],
      [3, 2],
      [2, 1],
    ])(
      'P2: si no caben, %i nombres van en dos filas de %i columnas (la mitad en cada una)',
      (cuantos, columnas) => {
        const tarjetas = Array.from({ length: cuantos }, (_, i) => ({
          clave: `b${i}`,
          nombre: `Bloque ${i}`,
          contenido: <p>bloque {i}</p>,
        }));
        render(<CarruselDeTarjetas tarjetas={tarjetas} pestanasRepartidas />);
        mideLosNombres(400, 328);

        const lista = screen.getByRole('tablist');
        expect(lista.className).toContain('grid');
        expect(lista.className).not.toContain('flex-wrap');
        expect(lista.style.gridTemplateColumns).toBe(
          `repeat(${columnas}, max-content)`,
        );
        expect(screen.getAllByRole('tab')).toHaveLength(cuantos);
      },
    );

    it('P2b: en dos filas cada columna mide lo que su nombre más ancho: justo lo que hay, caben', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} pestanasRepartidas />);
      // Columnas: max(60, 150) y max(120, 70) → 150 + 120 + 6 de separación
      mideLosNombres(418, 276, [60, 120, 150, 70]);

      expect(screen.getByRole('tablist').className).toContain('grid');
    });

    it('P2c: si ni la mitad cabe en una fila (letra grande, nombres largos), se parten como siempre', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} pestanasRepartidas />);
      mideLosNombres(418, 275, [60, 120, 150, 70]);

      const lista = screen.getByRole('tablist');
      expect(lista.className).toContain('flex-wrap');
      expect(lista.className).not.toContain('grid');
      expect(lista.style.gridTemplateColumns).toBe('');
    });

    it('P2d: con un número impar, la columna sin pareja mide lo suyo', () => {
      const tres = CUATRO.slice(0, 3);
      render(<CarruselDeTarjetas tarjetas={tres} pestanasRepartidas />);
      // Columnas: max(100, 90) y 200 → 100 + 200 + 6
      mideLosNombres(402, 306, [100, 200, 90]);
      expect(screen.getByRole('tablist').className).toContain('grid');

      mideLosNombres(402, 305, [100, 200, 90]);
      expect(screen.getByRole('tablist').className).not.toContain('grid');
    });

    it('P2e: las décimas cuentan: 328,4 px en 328 no caben', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} pestanasRepartidas />);
      mideLosNombres(328.4, 328);

      expect(screen.getByRole('tablist').className).toContain('grid');
    });

    it('P2f: la regla mide los nombres con la franja de su equipo, como los de verdad', () => {
      render(<CarruselDeTarjetas tarjetas={TARJETAS} pestanasRepartidas />);

      const nombres = [...screen.getByTestId('regla-de-nombres').children];
      expect(nombres.every((n) => n.className.includes('border-l-4'))).toBe(
        true,
      );
    });

    it('P2g: sin equipo, sin franja', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} pestanasRepartidas />);

      const nombres = [...screen.getByTestId('regla-de-nombres').children];
      expect(nombres.some((n) => n.className.includes('border-l-4'))).toBe(
        false,
      );
    });

    it('P3: al ensancharse la pantalla vuelven a una fila', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} pestanasRepartidas />);
      mideLosNombres(400, 328);
      expect(screen.getByRole('tablist').className).toContain('grid');

      mideLosNombres(400, 700);

      expect(screen.getByRole('tablist').className).not.toContain('grid');
    });

    it('P3b: se miran la regla y el hueco: cambia el resultado si cambia cualquiera (la letra que termina de cargar)', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} pestanasRepartidas />);

      const regla = screen.getByTestId('regla-de-nombres');
      expect(ojos).toHaveLength(1);
      expect(ojos[0].vistos).toEqual([
        screen.getByRole('tablist').parentElement,
        regla,
      ]);
    });

    it('P4: la regla es invisible, no se lee ni se toca, y repite los nombres', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} pestanasRepartidas />);

      const regla = screen.getByTestId('regla-de-nombres');
      // Su caja no ocupa alto, la recorta (más ancha que la pantalla no la
      // desplaza de lado) y no la leen los lectores
      expect(regla.parentElement).toHaveAttribute('aria-hidden', 'true');
      expect(regla.parentElement.className).toContain('h-0');
      expect(regla.parentElement.className).toContain('overflow-hidden');
      expect(regla.className).toContain('invisible');
      expect(regla.className).not.toContain('absolute');
      expect(regla.className).toContain('pointer-events-none');
      expect(regla.className).toContain('w-max');
      expect(regla).toHaveTextContent('DatosSeguridadHándicapCuentas');
      // Y no añade pestañas
      expect(screen.getAllByRole('tab')).toHaveLength(4);
    });

    it('P5: sin pedirlo (las tarjetas de una partida) no hay regla ni se mide nada', () => {
      render(<CarruselDeTarjetas tarjetas={TARJETAS} />);

      expect(screen.queryByTestId('regla-de-nombres')).not.toBeInTheDocument();
      expect(ojos).toHaveLength(0);
      const carril = screen.getByTestId('carril-de-tarjetas');
      expect(carril.style.height).toBe('');
      expect(carril.className).not.toContain('items-start');
    });

    // Deslizar hasta `posicion` (en anchos de tarjeta), como hace el navegador
    const deslizaA = (carril, posicion) => {
      carril.scrollLeft = posicion * 320;
      fireEvent.scroll(carril);
    };
    const conAltos = (carril, altos) =>
      altos.forEach((alto, i) =>
        conMedida(carril.children[i], 'offsetHeight', alto),
      );

    it('P6: el carril mide lo que el bloque que se ve, y cambia al llegar a otro', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conAltos(carril, [900, 400, 300, 200]);
      dispara();

      expect(carril.style.height).toBe('900px');
      expect(carril.className).toContain('items-start');
      expect(carril.className).toContain('overflow-y-hidden');

      fireEvent.click(screen.getByRole('tab', { name: 'Seguridad' }));
      deslizaA(carril, 1);

      expect(carril.style.height).toBe('400px');
    });

    it('P6b: con `inicial` se mide el bloque de arranque, no el primero', () => {
      render(
        <CarruselDeTarjetas
          tarjetas={CUATRO}
          altoDeLaVisible
          inicial="hándicap"
        />,
      );
      const carril = conAncho(320);
      conAltos(carril, [900, 400, 300, 200]);
      dispara();

      expect(carril.style.height).toBe('300px');
    });

    it('P6c: al deslizar con el dedo manda el más alto de los dos: el que entra no se ve cortado', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conAltos(carril, [400, 900, 300, 200]);
      dispara();
      expect(carril.style.height).toBe('400px');

      // Asoma el segundo, aún lejos de la mitad
      deslizaA(carril, 0.1);
      expect(carril.style.height).toBe('900px');

      // Pasada la mitad, entre el segundo y el tercero no cuenta el primero
      deslizaA(carril, 1.6);
      expect(carril.style.height).toBe('900px');

      // Asentado en el tercero, lo suyo
      deslizaA(carril, 2);
      expect(carril.style.height).toBe('300px');
    });

    it('P6d: el encaje no cae siempre en el píxel exacto: casi llegado es llegado', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conAltos(carril, [400, 900, 300, 700]);
      dispara();

      deslizaA(carril, 1.99);
      expect(carril.style.height).toBe('300px');
      deslizaA(carril, 2.01);
      expect(carril.style.height).toBe('300px');
      // Algo más allá ya asoma la vecina
      deslizaA(carril, 2.03);
      expect(carril.style.height).toBe('700px');
      deslizaA(carril, 1.97);
      expect(carril.style.height).toBe('900px');
    });

    it('P6e: al pulsar un nombre lejano el alto no baila por los de en medio: salida y llegada', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conAltos(carril, [500, 900, 800, 200]);
      dispara();

      fireEvent.click(screen.getByRole('tab', { name: 'Cuentas' }));
      // Antes de moverse ya cuenta el de llegada (el más alto de los dos)
      expect(carril.style.height).toBe('500px');

      // El viaje pasa por «Seguridad» (900) y «Hándicap» (800): no cuentan
      deslizaA(carril, 0.8);
      expect(carril.style.height).toBe('500px');
      deslizaA(carril, 1.5);
      expect(carril.style.height).toBe('500px');
      deslizaA(carril, 2.4);
      expect(carril.style.height).toBe('500px');

      deslizaA(carril, 3);
      expect(carril.style.height).toBe('200px');

      // Llegado, el viaje ha terminado: lo siguiente lo decide quien desliza
      deslizaA(carril, 2.5);
      expect(carril.style.height).toBe('800px');
    });

    it('P6f: un viaje hacia atrás también cuenta salida y llegada', () => {
      render(
        <CarruselDeTarjetas
          tarjetas={CUATRO}
          altoDeLaVisible
          inicial="cuentas"
        />,
      );
      const carril = conAncho(320);
      conAltos(carril, [500, 900, 800, 200]);
      carril.scrollLeft = 960;
      dispara();

      fireEvent.click(screen.getByRole('tab', { name: 'Datos' }));
      expect(carril.style.height).toBe('500px');
      deslizaA(carril, 1.5);
      expect(carril.style.height).toBe('500px');
    });

    it.each([
      ['el dedo', (carril) => fireEvent.touchStart(carril)],
      ['la rueda', (carril) => fireEvent.wheel(carril)],
    ])(
      'P6g: si a mitad del viaje se pone %s, manda quien desliza',
      (_, interrumpe) => {
        render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
        const carril = conAncho(320);
        conAltos(carril, [500, 900, 800, 200]);
        dispara();
        fireEvent.click(screen.getByRole('tab', { name: 'Cuentas' }));
        deslizaA(carril, 0.8);

        interrumpe(carril);
        deslizaA(carril, 1);

        expect(carril.style.height).toBe('900px');
      },
    );

    it('P6h: al pararse cuenta la que ha quedado, llegara o no adonde iba', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conAltos(carril, [500, 900, 800, 200]);
      dispara();
      fireEvent.click(screen.getByRole('tab', { name: 'Cuentas' }));
      carril.scrollLeft = 2 * 320;

      fireEvent(carril, new globalThis.Event('scrollend'));

      expect(carril.style.height).toBe('800px');
      // Y el viaje se da por dejado: lo siguiente lo decide quien desliza
      deslizaA(carril, 1);
      expect(carril.style.height).toBe('900px');
    });

    it('P6i: pulsar el nombre del bloque en el que ya se está no deja nada a medias', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conAltos(carril, [500, 900, 800, 200]);
      dispara();

      fireEvent.click(screen.getByRole('tab', { name: 'Datos' }));
      deslizaA(carril, 1);

      expect(carril.style.height).toBe('900px');
    });

    it('P7: si el bloque que se ve crece (un desplegable que se abre), el carril también', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conMedida(carril.children[0], 'offsetHeight', 500);
      dispara();
      expect(carril.style.height).toBe('500px');

      conMedida(carril.children[0], 'offsetHeight', 880);
      dispara();

      expect(carril.style.height).toBe('880px');
    });

    it('P7b: lo que queda bajo el corte no se desplaza: si un foco lo movió, vuelve arriba', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conMedida(carril.children[0], 'offsetHeight', 500);
      carril.scrollTop = 140;

      dispara();

      expect(carril.scrollTop).toBe(0);
    });

    it('P7c: si no se ha movido no se toca: escribirlo cancelaría el deslizamiento que lanza un nombre', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      const escrito = vi.fn();
      Object.defineProperty(carril, 'scrollTop', {
        configurable: true,
        get: () => 0,
        set: escrito,
      });
      conMedida(carril.children[0], 'offsetHeight', 500);

      fireEvent.click(screen.getByRole('tab', { name: 'Cuentas' }));
      dispara();

      expect(carril.style.height).toBe('500px');
      expect(escrito).not.toHaveBeenCalled();
    });

    it('P8: sin medida (0) no se fija el alto: dejaría el carril cerrado', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conMedida(carril.children[0], 'offsetHeight', 0);
      dispara();

      expect(carril.style.height).toBe('');
    });

    it('P9: al llegar a otro bloque se deja de mirar el anterior', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      const [primero] = ojos;

      fireEvent.click(screen.getByRole('tab', { name: 'Cuentas' }));
      // De viaje se miran los dos
      expect(primero.suelto).toBe(true);
      expect(ojos.filter((o) => !o.suelto)[0].vistos).toEqual([
        carril.children[0],
        carril.children[3],
      ]);

      deslizaA(carril, 3);

      const vivos = ojos.filter((o) => !o.suelto);
      expect(vivos).toHaveLength(1);
      expect(vivos[0].vistos).toEqual([carril.children[3]]);
    });

    it('P9b: al desmontar se sueltan todos', () => {
      const { unmount } = render(
        <CarruselDeTarjetas
          tarjetas={CUATRO}
          pestanasRepartidas
          altoDeLaVisible
        />,
      );
      expect(ojos).toHaveLength(2);
      const carril = screen.getByTestId('carril-de-tarjetas');
      const quita = vi.spyOn(carril, 'removeEventListener');

      unmount();

      expect(ojos.every((o) => o.suelto)).toBe(true);
      expect(quita).toHaveBeenCalledWith('scrollend', expect.any(Function));
    });

    it('P9c: sin pedir el alto, deslizar no mira nada (las tarjetas de una partida)', () => {
      render(<CarruselDeTarjetas tarjetas={TARJETAS} />);
      const carril = conAncho(320);

      fireEvent.click(screen.getByRole('tab', { name: 'Óscar' }));
      deslizaA(carril, 1.5);

      expect(ojos).toHaveLength(0);
      expect(carril.style.height).toBe('');
    });

    it('P10: en un navegador sin ResizeObserver no revienta: una fila que se parte y el alto de siempre', () => {
      vi.unstubAllGlobals();
      vi.stubGlobal('ResizeObserver', undefined);

      render(
        <CarruselDeTarjetas
          tarjetas={CUATRO}
          pestanasRepartidas
          altoDeLaVisible
        />,
      );

      expect(screen.getByRole('tablist').className).toContain('flex-wrap');
      expect(screen.getByTestId('carril-de-tarjetas').style.height).toBe('');
    });
  });
});
