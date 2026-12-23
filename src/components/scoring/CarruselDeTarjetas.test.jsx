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

    const Icono = (props) => <svg data-testid="icono" {...props} />;
    const CON_ICONO = CUATRO.map((t) => ({ ...t, icono: Icono }));

    it('P1: en barra, los nombres van en una sola fila a partes iguales, cada uno con su icono encima', () => {
      render(<CarruselDeTarjetas tarjetas={CON_ICONO} pestanasEnBarra />);

      const lista = screen.getByRole('tablist');
      expect(lista.className).toContain('grid');
      expect(lista.className).not.toContain('flex-wrap');
      expect(lista.style.gridTemplateColumns).toBe(
        'repeat(4, minmax(0px, 1fr))',
      );
      const nombres = screen.getAllByRole('tab');
      expect(nombres).toHaveLength(4);
      nombres.forEach((nombre) => {
        expect(nombre.className).toContain('flex-col');
        // El dedo: 44 px de alto como poco
        expect(nombre.className).toContain('min-h-11');
        expect(nombre.className).not.toContain('rounded-full');
        const icono = nombre.querySelector('[data-testid="icono"]');
        expect(icono).toHaveAttribute('aria-hidden', 'true');
        // El icono, antes que el nombre
        expect(nombre.firstElementChild).toBe(icono);
      });
    });

    it.each([2, 3, 5])('P1b: con %i tarjetas, tantas partes', (cuantas) => {
      const tarjetas = Array.from({ length: cuantas }, (_, i) => ({
        clave: `b${i}`,
        nombre: `Bloque ${i}`,
        contenido: <p>bloque {i}</p>,
      }));
      render(<CarruselDeTarjetas tarjetas={tarjetas} pestanasEnBarra />);

      expect(screen.getByRole('tablist').style.gridTemplateColumns).toBe(
        `repeat(${cuantas}, minmax(0px, 1fr))`,
      );
    });

    it('P2: el nombre que no entra en su parte se corta: no empuja a los demás ni ensancha la página', () => {
      render(<CarruselDeTarjetas tarjetas={CON_ICONO} pestanasEnBarra />);

      screen.getAllByRole('tab').forEach((nombre) => {
        expect(nombre.className).toContain('min-w-0');
        const texto = nombre.querySelector('span');
        expect(texto.className).toContain('truncate');
        expect(texto.className).toContain('max-w-full');
      });
      // Y se sigue llamando por su nombre
      expect(screen.getByRole('tab', { name: 'Hándicap' })).toBeInTheDocument();
    });

    it('P3: en barra la elegida se marca igual y al tocar otra se pasa a su bloque', () => {
      render(<CarruselDeTarjetas tarjetas={CON_ICONO} pestanasEnBarra />);
      const carril = conAncho(320);

      fireEvent.click(screen.getByRole('tab', { name: 'Hándicap' }));

      expect(marcado()).toBe(2);
      expect(carril.scrollTo).toHaveBeenCalledWith(
        expect.objectContaining({ left: 640 }),
      );
      expect(screen.getByRole('tab', { name: 'Hándicap' }).className).toContain(
        'aria-selected:bg-lime',
      );
    });

    it('P4: en barra, una tarjeta sin icono va solo con su nombre', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} pestanasEnBarra />);

      expect(screen.queryByTestId('icono')).not.toBeInTheDocument();
      expect(screen.getAllByRole('tab')).toHaveLength(4);
    });

    it('P5: sin pedirlo (las tarjetas de una partida) los nombres van como siempre: sin barra, sin icono y sin medir nada', () => {
      render(
        <CarruselDeTarjetas
          tarjetas={TARJETAS.map((t) => ({ ...t, icono: Icono }))}
        />,
      );

      const lista = screen.getByRole('tablist');
      expect(lista.className).toBe('flex flex-wrap gap-1.5');
      expect(lista.style.gridTemplateColumns).toBe('');
      expect(screen.queryByTestId('icono')).not.toBeInTheDocument();
      const nombre = screen.getAllByRole('tab')[0];
      expect(nombre.className).toContain('rounded-full');
      expect(nombre.className).not.toContain('flex-col');
      expect(nombre.querySelector('span')).toBeNull();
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

    // El navegador avisa de que el deslizamiento ha parado
    const para = (carril) =>
      fireEvent(carril, new globalThis.Event('scrollend'));
    // Deslizar hasta un bloque y parar en él
    const llegaA = (carril, posicion) => {
      deslizaA(carril, posicion);
      para(carril);
    };

    it('P6: el carril mide lo que el bloque que se ve; al tocar otro nombre cambia EN SU SITIO, sin viaje, y con su alto', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conAltos(carril, [900, 400, 300, 200]);
      dispara();

      expect(carril.style.height).toBe('900px');
      expect(carril.className).toContain('items-start');
      expect(carril.className).toContain('overflow-y-hidden');

      fireEvent.click(screen.getByRole('tab', { name: 'Cuentas' }));

      // Sin animar: a mitad de camino se veían los dos bloques pegados, y en
      // el iPhone el cambio de alto cortaba la animación
      expect(carril.scrollTo).toHaveBeenCalledWith({
        left: 960,
        behavior: 'auto',
      });
      // Y ya con el alto del bloque al que se va, sin esperar a nada
      expect(carril.style.height).toBe('200px');
      expect(marcado()).toBe(3);
    });

    it('P6a: con las flechas del teclado, igual: en su sitio', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conAltos(carril, [900, 400, 300, 200]);
      dispara();

      fireEvent.keyDown(carril, { key: 'ArrowRight' });

      expect(carril.scrollTo).toHaveBeenCalledWith({
        left: 320,
        behavior: 'auto',
      });
      expect(carril.style.height).toBe('400px');
    });

    it('P6n: con fundido, el bloque al que se llega tocando su nombre aparece con él; al entrar en la pantalla, ninguno', () => {
      render(
        <CarruselDeTarjetas
          tarjetas={CUATRO}
          altoDeLaVisible
          cambioConFundido
        />,
      );
      const carril = conAncho(320);
      const conFundido = () =>
        [...carril.children].map((b) =>
          b.className.includes('bloque-que-aparece'),
        );
      // Al entrar no hay fundido: la pantalla sale ya pintada
      expect(conFundido()).toEqual([false, false, false, false]);

      fireEvent.click(screen.getByRole('tab', { name: 'Hándicap' }));
      expect(conFundido()).toEqual([false, false, true, false]);

      // Al tocar otro, el fundido pasa a ese (y al volver, se repite)
      fireEvent.click(screen.getByRole('tab', { name: 'Datos' }));
      expect(conFundido()).toEqual([true, false, false, false]);
    });

    it('P6n2: tras deslizar a otro bloque, volver a tocar el mismo nombre repite el efecto', () => {
      render(
        <CarruselDeTarjetas
          tarjetas={CUATRO}
          altoDeLaVisible
          cambioConFundido
        />,
      );
      const carril = conAncho(320);
      const bloque = carril.children[2];
      fireEvent.click(screen.getByRole('tab', { name: 'Hándicap' }));
      // El desplazamiento del propio toque no lo quita
      deslizaA(carril, 2);
      expect(bloque.className).toContain('bloque-que-aparece');

      // Si no se quitara, la clase seguiría puesta y no volvería a animarse
      deslizaA(carril, 0);
      expect(bloque.className).not.toContain('bloque-que-aparece');

      fireEvent.click(screen.getByRole('tab', { name: 'Hándicap' }));
      expect(bloque.className).toContain('bloque-que-aparece');
    });

    it('P6o: tocar el nombre del bloque en el que ya se está no lo funde', () => {
      render(
        <CarruselDeTarjetas
          tarjetas={CUATRO}
          altoDeLaVisible
          cambioConFundido
        />,
      );
      const carril = conAncho(320);

      fireEvent.click(screen.getByRole('tab', { name: 'Datos' }));

      expect(carril.children[0].className).not.toContain('bloque-que-aparece');
    });

    it('P6p: sin pedir el fundido no lo hay, aunque el cambio sea en su sitio', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);

      fireEvent.click(screen.getByRole('tab', { name: 'Hándicap' }));

      expect(carril.children[2].className).not.toContain('bloque-que-aparece');
    });

    it('P6q: el fundido solo, sin el alto, también cambia en su sitio', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} cambioConFundido />);
      const carril = conAncho(320);

      fireEvent.click(screen.getByRole('tab', { name: 'Hándicap' }));

      expect(carril.scrollTo).toHaveBeenCalledWith({
        left: 640,
        behavior: 'auto',
      });
      expect(carril.children[2].className).toContain('bloque-que-aparece');
      expect(carril.style.height).toBe('');
    });

    it('P6s: al pasar con el dedo, el que se va y el que llega se difuminan según lo lejos que están; al llegar, nítidos', () => {
      render(
        <CarruselDeTarjetas
          tarjetas={CUATRO}
          altoDeLaVisible
          cambioConFundido
        />,
      );
      const carril = conAncho(320);
      const [uno, dos, tres] = carril.children;

      deslizaA(carril, 0.25);

      // El que se va, un cuarto fuera; el que llega, tres cuartos
      expect(uno.style.opacity).toBe('0.8');
      expect(uno.style.filter).toBe('blur(2.5px)');
      expect(uno.style.transform).toBe('scale(0.985)');
      expect(dos.style.opacity).toBe('0.4');
      expect(dos.style.filter).toBe('blur(7.5px)');
      expect(dos.style.transform).toBe('scale(0.955)');
      // El que no asoma, sin nada puesto
      expect(tres.style.opacity).toBe('');
      expect(tres.style.filter).toBe('');
      expect(tres.style.transform).toBe('');
      // A un pelo de dejar de asomar, casi apagado del todo
      deslizaA(carril, 1.99);
      expect(dos.style.filter).toBe('blur(9.9px)');
      expect(Number(dos.style.opacity)).toBeCloseTo(0.208);
      deslizaA(carril, 0.25);

      // Hacia atrás desde el segundo cuenta igual
      deslizaA(carril, 0.75);
      expect(dos.style.opacity).toBe('0.8');

      // Llegado (o a un pelo): sin rastro, para no dejar nada puesto
      deslizaA(carril, 1.01);
      expect(dos.style.opacity).toBe('');
      expect(dos.style.filter).toBe('');
      expect(dos.style.transform).toBe('');
      expect(uno.style.filter).toBe('');
      // Algo más allá, ya se nota
      deslizaA(carril, 1.03);
      expect(dos.style.filter).not.toBe('');
    });

    it('P6s2: tras deslizar a medias, tocar un nombre no deja ningún bloque difuminado', () => {
      render(
        <CarruselDeTarjetas
          tarjetas={CUATRO}
          altoDeLaVisible
          cambioConFundido
        />,
      );
      const carril = conAncho(320);
      deslizaA(carril, 0.5);

      fireEvent.click(screen.getByRole('tab', { name: 'Cuentas' }));
      deslizaA(carril, 3);

      for (const bloque of carril.children) {
        expect(bloque.style.opacity).toBe('');
        expect(bloque.style.filter).toBe('');
        expect(bloque.style.transform).toBe('');
      }
    });

    it('P6t: quien pide menos movimiento ve el difuminado, pero sin el encogido', () => {
      vi.stubGlobal('matchMedia', () => ({ matches: true }));
      render(
        <CarruselDeTarjetas
          tarjetas={CUATRO}
          altoDeLaVisible
          cambioConFundido
        />,
      );
      const carril = conAncho(320);

      deslizaA(carril, 0.5);

      expect(carril.children[0].style.opacity).toBe('0.6');
      expect(carril.children[1].style.filter).toBe('blur(5px)');
      expect(carril.children[1].style.transform).toBe('');
      vi.unstubAllGlobals();
    });

    it('P6u: sin pedirlo no se difumina nada (las tarjetas de una partida, o solo el alto)', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);

      deslizaA(carril, 0.5);

      expect(carril.children[0].style.opacity).toBe('');
      expect(carril.children[1].style.filter).toBe('');
    });

    it('P6r: las tarjetas de una partida siguen viajando de lado, sin fundido', () => {
      render(<CarruselDeTarjetas tarjetas={TARJETAS} />);
      const carril = conAncho(320);

      fireEvent.click(screen.getByRole('tab', { name: 'Óscar' }));

      expect(carril.scrollTo).toHaveBeenCalledWith({
        left: 640,
        behavior: 'smooth',
      });
      expect(carril.children[2].className).not.toContain('bloque-que-aparece');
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

    it('P6c: al deslizar con el dedo manda el más alto de los dos: el que entra no se ve cortado; al parar, lo suyo', () => {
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

      // En el tercero pero sin parar, el alto no baja todavía
      deslizaA(carril, 2);
      expect(carril.style.height).toBe('900px');

      para(carril);
      expect(carril.style.height).toBe('300px');
    });

    it('P6d: a un pelo de un bloque (el encaje no cae en el píxel exacto) no cuenta el vecino', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conAltos(carril, [400, 900, 300, 700]);
      dispara();

      // Un pelo más allá del primero: el segundo (más alto) no cuenta
      deslizaA(carril, 0.01);
      expect(carril.style.height).toBe('400px');
      // Algo más, ya asoma
      deslizaA(carril, 0.03);
      expect(carril.style.height).toBe('900px');

      llegaA(carril, 2);
      expect(carril.style.height).toBe('300px');
      // Un pelo antes y un pelo después del tercero: ni el segundo ni el cuarto
      deslizaA(carril, 1.99);
      expect(carril.style.height).toBe('300px');
      deslizaA(carril, 2.01);
      expect(carril.style.height).toBe('300px');
      deslizaA(carril, 2.03);
      expect(carril.style.height).toBe('700px');
      deslizaA(carril, 1.97);
      expect(carril.style.height).toBe('900px');
    });

    it('P6h: deslizando, si se para a medias (el iPhone a veces lo deja), se coloca en el bloque más cercano, sin animar', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conAltos(carril, [500, 900, 800, 200]);
      dispara();
      carril.scrollTo.mockClear();

      // A 15 px de «Cuentas», con el borde del vecino asomando
      llegaA(carril, 3 - 15 / 320);

      expect(carril.scrollTo).toHaveBeenCalledWith({
        left: 960,
        behavior: 'auto',
      });
      expect(carril.style.height).toBe('200px');
    });

    it('P6h1: se recoloca una sola vez por parada: si el navegador descansa donde quiere, no se insiste; con un gesto nuevo, otra vez', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conAltos(carril, [500, 900, 800, 200]);
      dispara();
      carril.scrollTo.mockClear();

      llegaA(carril, 1.03);
      llegaA(carril, 1.03);
      llegaA(carril, 1.03);
      expect(carril.scrollTo).toHaveBeenCalledTimes(1);
      // El alto, el suyo aunque no se haya movido
      expect(carril.style.height).toBe('900px');

      fireEvent.wheel(carril);
      llegaA(carril, 1.03);
      expect(carril.scrollTo).toHaveBeenCalledTimes(2);

      fireEvent.touchStart(carril);
      fireEvent.touchEnd(carril);
      llegaA(carril, 1.03);
      expect(carril.scrollTo).toHaveBeenCalledTimes(3);

      // Y una vez en su sitio, la siguiente parada a medias se corrige
      llegaA(carril, 1);
      llegaA(carril, 1.03);
      expect(carril.scrollTo).toHaveBeenCalledTimes(4);
    });

    it('P6h2: soltado con el dedo y parado a medias, se coloca en el bloque más cercano', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conAltos(carril, [500, 900, 800, 200]);
      dispara();
      fireEvent.touchStart(carril);
      deslizaA(carril, 1.4);
      fireEvent.touchEnd(carril);
      carril.scrollTo.mockClear();

      para(carril);

      expect(carril.scrollTo).toHaveBeenCalledWith({
        left: 320,
        behavior: 'auto',
      });
    });

    it('P6h3: un par de píxeles de más o de menos no es estar a medias: no se recoloca', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conAltos(carril, [500, 900, 800, 200]);
      dispara();
      carril.scrollTo.mockClear();

      llegaA(carril, 1 + 1.9 / 320);
      llegaA(carril, 1 - 1.9 / 320);

      expect(carril.scrollTo).not.toHaveBeenCalled();
      expect(carril.style.height).toBe('900px');

      llegaA(carril, 1 - 2.1 / 320);
      expect(carril.scrollTo).toHaveBeenCalledTimes(1);
    });

    it('P6h5: quien toca un nombre no tiene el dedo en el carril, aunque el final de su toque anterior no llegara', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conAltos(carril, [500, 900, 800, 200]);
      dispara();
      // Un toque cuyo final se pierde (lo tocado se quitó de la pantalla)
      fireEvent.touchStart(carril);

      fireEvent.click(screen.getByRole('tab', { name: 'Seguridad' }));
      carril.scrollTo.mockClear();
      llegaA(carril, 1.4);

      expect(carril.scrollTo).toHaveBeenCalledWith({
        left: 320,
        behavior: 'auto',
      });
    });

    it('P6h7: tocar un nombre es un gesto nuevo: si luego queda a medias, se vuelve a colocar', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      dispara();
      llegaA(carril, 1.03);
      llegaA(carril, 1.03);

      fireEvent.click(screen.getByRole('tab', { name: 'Seguridad' }));
      carril.scrollTo.mockClear();
      llegaA(carril, 1.03);

      expect(carril.scrollTo).toHaveBeenCalledTimes(1);
    });

    it('P6h6: con dos dedos, hasta que no se levanta el último sigue sujeto', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      dispara();
      fireEvent.touchStart(carril);
      carril.scrollTo.mockClear();

      fireEvent.touchEnd(carril, {
        touches: [{ identifier: 1 }],
        targetTouches: [{ identifier: 1 }],
      });
      llegaA(carril, 0.4);
      expect(carril.scrollTo).not.toHaveBeenCalled();

      // Queda un dedo, pero fuera del carril: aquí ya está suelto
      fireEvent.touchEnd(carril, {
        touches: [{ identifier: 2 }],
        targetTouches: [],
      });
      para(carril);
      expect(carril.scrollTo).toHaveBeenCalledTimes(1);
    });

    it('P6h4: con el dedo puesto no ha parado, aunque el navegador lo diga: ni se recoloca ni baja el alto', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      conAltos(carril, [500, 900, 800, 200]);
      dispara();
      carril.scrollTo.mockClear();

      fireEvent.touchStart(carril);
      llegaA(carril, 0.4);

      expect(carril.scrollTo).not.toHaveBeenCalled();
      expect(carril.style.height).toBe('900px');

      // Al soltar (o si el sistema se lleva el gesto), sí
      fireEvent.touchCancel(carril);
      para(carril);
      expect(carril.scrollTo).toHaveBeenCalledWith({
        left: 0,
        behavior: 'auto',
      });
    });

    describe('donde el navegador no avisa de que ha parado (Safari)', () => {
      beforeEach(() => vi.useFakeTimers());
      afterEach(() => vi.useRealTimers());

      it('P6j: se da por parado tras un rato sin moverse', () => {
        render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
        const carril = conAncho(320);
        conAltos(carril, [900, 400, 300, 200]);
        dispara();
        fireEvent.click(screen.getByRole('tab', { name: 'Seguridad' }));

        deslizaA(carril, 0.5);
        act(() => vi.advanceTimersByTime(140));
        // Sigue moviéndose: la cuenta empieza otra vez
        deslizaA(carril, 1);
        act(() => vi.advanceTimersByTime(140));
        expect(carril.style.height).toBe('900px');

        act(() => vi.advanceTimersByTime(10));
        expect(carril.style.height).toBe('400px');
      });

      it('P6k: al soltar el dedo sin que se mueva nada más, también se asienta', () => {
        render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
        const carril = conAncho(320);
        conAltos(carril, [900, 400, 300, 200]);
        dispara();
        fireEvent.touchStart(carril);
        deslizaA(carril, 1);
        act(() => vi.advanceTimersByTime(500));
        // Con el dedo puesto, nada
        expect(carril.style.height).toBe('900px');

        fireEvent.touchEnd(carril);
        act(() => vi.advanceTimersByTime(150));

        expect(carril.style.height).toBe('400px');
      });

      it('P6l: desmontado con la espera en marcha, no hace nada después', () => {
        const { unmount } = render(
          <CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />,
        );
        const carril = conAncho(320);
        deslizaA(carril, 0.4);
        carril.scrollTo.mockClear();

        unmount();
        // La espera se suelta con el componente
        expect(vi.getTimerCount()).toBe(0);
        vi.advanceTimersByTime(1000);

        expect(carril.scrollTo).not.toHaveBeenCalled();
      });

      it('P6m: sin pedir el alto no se espera nada (las tarjetas de una partida)', () => {
        render(<CarruselDeTarjetas tarjetas={TARJETAS} />);
        const carril = conAncho(320);
        deslizaA(carril, 0.4);
        fireEvent.touchEnd(carril);
        carril.scrollTo.mockClear();

        vi.advanceTimersByTime(1000);

        expect(vi.getTimerCount()).toBe(0);
        expect(carril.scrollTo).not.toHaveBeenCalled();
      });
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

    it('P7c: si no se ha movido no se toca', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      const escrito = vi.fn();
      Object.defineProperty(carril, 'scrollTop', {
        configurable: true,
        get: () => 0,
        set: escrito,
      });
      conMedida(carril.children[0], 'offsetHeight', 500);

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

    it('P9: al pasar a otro bloque se deja de mirar el anterior', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);
      const [primero] = ojos;

      fireEvent.click(screen.getByRole('tab', { name: 'Cuentas' }));

      expect(primero.suelto).toBe(true);
      const vivos = ojos.filter((o) => !o.suelto);
      expect(vivos).toHaveLength(1);
      expect(vivos[0].vistos).toEqual([carril.children[3]]);
    });

    it('P9a: deslizando entre dos se miran los dos', () => {
      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);
      const carril = conAncho(320);

      deslizaA(carril, 2.5);

      const vivos = ojos.filter((o) => !o.suelto);
      expect(vivos).toHaveLength(1);
      expect(vivos[0].vistos).toEqual([carril.children[2], carril.children[3]]);
    });

    it('P9b: al desmontar se sueltan todos', () => {
      const { unmount } = render(
        <CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />,
      );
      expect(ojos).toHaveLength(1);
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

    it('P10: en un navegador sin ResizeObserver no revienta: el alto de siempre', () => {
      vi.unstubAllGlobals();
      vi.stubGlobal('ResizeObserver', undefined);

      render(<CarruselDeTarjetas tarjetas={CUATRO} altoDeLaVisible />);

      expect(screen.getByTestId('carril-de-tarjetas').style.height).toBe('');
    });
  });
});
