import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';

/**
 * Por donde arranca la aplicacion instalada (FE #465). Lo que se prueba es lo
 * unico que decide: a donde manda a cada uno.
 *
 * Existe para que `/` deje de hacer dos papeles. Antes habia que adivinar, por
 * el tipo de navegacion, si una visita a la portada era un arranque, y eso fallo
 * dos veces: al entrar por un enlace compartido y luego pulsar el logo, y al
 * volver atras desde el panel.
 */
const estado = { instalada: true, comprobando: false, textosListos: true };

vi.mock('../hooks/useStandalone', () => ({
  useStandalone: () => estado.instalada,
  // La cortina del arranque tambien la usa, y solo se sostiene con la
  // aplicacion instalada
  detectStandalone: () => estado.instalada,
}));

vi.mock('../hooks/useRedirectIfAuthenticated', () => ({
  useRedirectIfAuthenticated: () => estado.comprobando,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave) => clave,
    i18n: { language: 'es' },
    ready: estado.textosListos,
  }),
}));

vi.mock('../components/ui/GoogleSignInButton', () => ({
  default: ({ flow }) => <button data-testid="google" data-flow={flow} />,
}));

const { esperaElAviso, reiniciaLaCortina } =
  await import('../utils/cortinaDeArranque');
const AppStart = (await import('./AppStart')).default;

const pintar = () =>
  render(
    <MemoryRouter initialEntries={['/start']}>
      <Routes>
        <Route path="/start" element={<AppStart />} />
        <Route path="/" element={<div>PORTADA</div>} />
        <Route path="/login" element={<div>FORMULARIO</div>} />
        <Route path="/register" element={<div>REGISTRO</div>} />
      </Routes>
    </MemoryRouter>,
  );

describe('AppStart', () => {
  beforeEach(() => {
    estado.instalada = true;
    estado.comprobando = false;
    estado.textosListos = true;
  });

  it('caso 4: instalada y sin sesion, enseña la portada de las apps', () => {
    pintar();
    expect(screen.getByText('appStart.tagline')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'appStart.createAccount' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('PORTADA')).not.toBeInTheDocument();
  });

  it('caso 1: en el navegador manda a la portada', () => {
    // La ruta puede alcanzarse por un enlace copiado o tras desinstalar: en el
    // navegador la puerta es la portada
    estado.instalada = false;
    pintar();
    expect(screen.getByText('PORTADA')).toBeInTheDocument();
  });

  it('caso 2: mientras resuelve la sesion no enseña la portada de las apps', () => {
    // Apareceria entera para desaparecer un segundo despues
    estado.comprobando = true;
    pintar();
    expect(screen.queryByText('appStart.tagline')).not.toBeInTheDocument();
  });

  it('casos 5 y 6: crear cuenta y entrar con correo, cada uno a su pantalla', () => {
    pintar();
    expect(
      screen.getByRole('link', { name: 'appStart.createAccount' }),
    ).toHaveAttribute('href', '/register');
    expect(
      screen.getByRole('link', { name: 'appStart.signInWithEmail' }),
    ).toHaveAttribute('href', '/login');
  });

  it('caso 7: Google con el boton de siempre, para entrar', () => {
    pintar();
    expect(screen.getByTestId('google')).toHaveAttribute('data-flow', 'login');
  });

  it('caso 8: deja una salida hacia la portada', () => {
    pintar();
    expect(
      screen.getByRole('link', { name: 'appStart.whatIsThis' }),
    ).toHaveAttribute('href', '/');
  });

  it('caso 9: la privacidad y los terminos, alcanzables sin sesion', () => {
    // Dentro de las apps no hay pie: las tiendas piden la politica de privacidad
    // accesible desde la app
    pintar();
    expect(
      screen.getByRole('link', { name: 'appStart.privacy' }),
    ).toHaveAttribute('href', '/privacy');
    expect(
      screen.getByRole('link', { name: 'appStart.terms' }),
    ).toHaveAttribute('href', '/terms');
    expect(
      screen.getByRole('link', { name: 'appStart.legalNotice' }),
    ).toHaveAttribute('href', '/legal');
    // Con su nombre traducido para el lector de pantalla
    expect(
      screen.getByRole('navigation', { name: 'appStart.legal' }),
    ).toBeInTheDocument();
  });

  it('caso 10: toda en los colores del tema, sin mezclar claro y oscuro', () => {
    // Clara en claro y verde oscuro en oscuro, como el resto de la aplicacion:
    // nada de paleta propia ni de colores fijos de un tema dentro del otro
    const { container } = pintar();
    expect(container.querySelector('[data-paleta="propia"]')).toBeNull();
    expect(container.firstChild).toHaveClass('bg-fondo');
    expect(container.innerHTML).not.toMatch(/bg-forest|text-lime|text-sand/);
    // Un solo fondo: nada que parezca una ventana que sube desde abajo, ni un
    // recuadro alrededor de los botones, que van sobre la marca de agua
    expect(container.innerHTML).not.toMatch(/rounded-t-|bg-tarjeta/);
    // El sello, detras del nombre y centrado en el: pegado a su bloque, que se
    // centra en lo que dejan los botones (Agustin, en el iPhone, 1 dic 2026)
    // El sello, grande, anclado arriba de la pantalla y no al nombre: empieza
    // cerca del borde sin cortarse y pasa por detras de los botones (Agustin,
    // en el iPhone, 1 dic 2026)
    const sello = container.querySelector('img[src*="stamp"]').closest('span');
    expect(sello).toHaveAttribute('aria-hidden', 'true');
    expect(sello.parentElement).toBe(container.firstChild);
    expect(container.firstChild).toHaveClass('relative');
    expect(sello).toHaveClass(
      'absolute',
      'left-1/2',
      '-translate-x-1/2',
      'top-[calc(1.25rem+env(safe-area-inset-top))]',
    );
    expect(sello.querySelector('img').className).toContain(
      'w-[min(150vw,52rem)]',
    );
    // El nombre y el lema, delante
    const bloque = container
      .querySelector('img[src*="wordmark"]')
      .closest('div.relative');
    expect(bloque).not.toBe(container.firstChild);
    expect(bloque).toHaveTextContent('appStart.tagline');
    // Mas ancho que la pantalla: sin desplazamiento lateral
    // `overflow-hidden` y no `overflow-x-clip`, que iOS 15 y los WebView viejos
    // no conocen (revisión)
    expect(container.firstChild).toHaveClass('overflow-hidden');
    // Los botones, delante del sello: en un movil bajo llega hasta ellos, y un
    // bloque sin posicionar se pinta debajo de uno posicionado
    const botones = container.firstChild.lastElementChild;
    expect(botones).toContainElement(
      screen.getByRole('link', { name: 'appStart.createAccount' }),
    );
    expect(botones).toHaveClass('relative');
    // Y ya no la capa fija de las otras portadas
    expect(container.firstChild.className).not.toContain('marca-de-agua');
    // El logo y el sello en la tinta del tema: van las dos y el CSS esconde la
    // que no toca. Con la lima fija, en claro se veria el color del oscuro
    const fuentes = [...container.querySelectorAll('img')].map((i) =>
      i.getAttribute('src'),
    );
    for (const pieza of ['wordmark', 'stamp']) {
      expect(fuentes, pieza).toEqual(
        expect.arrayContaining([
          `/brand/${pieza}-deep.svg`,
          `/brand/${pieza}-acid.svg`,
        ]),
      );
    }
  });

  it('caso 14: un solo titulo principal, con el nombre', () => {
    pintar();
    const titulos = screen.getAllByRole('heading', { level: 1 });
    expect(titulos).toHaveLength(1);
    expect(titulos[0]).toHaveTextContent('Comeback Golf');
  });
});

/**
 * El aviso a la cortina del arranque (FE #485). Esta pantalla es una de las dos
 * salidas del arranque: la cortina verde no se levanta hasta que la de destino
 * dice que ha terminado.
 */
describe('AppStart y la cortina del arranque', () => {
  const sigueLaCortina = () => Boolean(document.getElementById('arranque'));

  beforeEach(() => {
    estado.instalada = true;
    estado.comprobando = false;
    estado.textosListos = true;
    reiniciaLaCortina();
    // La cortina pide las dos cosas: aplicacion instalada y la capa pintandose
    // de verde por el CSS
    window.matchMedia = () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    document.body.innerHTML = '<div id="arranque"></div>';
    // La ruta `/start` avisa: al llegar, la cortina se queda esperando
    esperaElAviso();
  });

  // El plazo de la cortina es un `setTimeout` de verdad sobre el modulo: sin
  // esto, el ultimo test del bloque lo deja vivo y salta sobre lo que venga
  // despues en el mismo worker
  afterEach(() => {
    reiniciaLaCortina();
  });

  it('mientras se resuelve la sesion, la cortina se queda', () => {
    estado.comprobando = true;

    pintar();

    expect(sigueLaCortina()).toBe(true);
  });

  it('con el formulario ya en pantalla, se levanta', () => {
    pintar();

    expect(sigueLaCortina()).toBe(false);
  });

  it('sin los textos todavia, la cortina se queda', () => {
    // Los trozos de i18n llegan en diferido: sin ellos se lee «appStart.tagline»
    // en crudo y el texto cambia un instante despues
    estado.textosListos = false;

    pintar();

    expect(sigueLaCortina()).toBe(true);
  });
});

/**
 * El mock de i18n devuelve la clave, asi que los tests de arriba pasarian aunque
 * la traduccion no existiera — que es EXACTAMENTE el fallo que este mismo trabajo
 * corrige en el panel, donde se leyo `recentMatches.excludedBadge` en crudo en
 * produccion. Esto ata las claves de esta pantalla a los dos idiomas.
 */
describe('los textos de la pantalla existen en los dos idiomas', () => {
  it('caso 11: los textos de la portada de las apps', async () => {
    const es = (await import('../i18n/locales/es/auth.json')).default;
    const en = (await import('../i18n/locales/en/auth.json')).default;

    for (const clave of [
      'tagline',
      'createAccount',
      'signInWithEmail',
      'whatIsThis',
      'legal',
      'privacy',
      'terms',
      'legalNotice',
    ]) {
      // Que exista no basta: si el valor fuera la propia clave, `toBeTruthy`
      // pasaria y en pantalla se leeria «appStart.tagline»
      expect(es.appStart?.[clave], `falta en es: ${clave}`).toBeTruthy();
      expect(es.appStart?.[clave]).not.toContain('appStart.');
      expect(en.appStart?.[clave], `falta en en: ${clave}`).toBeTruthy();
      expect(en.appStart?.[clave]).not.toContain('appStart.');
    }
  });
});

describe('«Qué es Comeback Golf»', () => {
  it('lleva a la landing con la marca que la deja verse dentro de la app', async () => {
    const { useLocation } = await import('react-router');
    const { DESDE_LA_PORTADA_DE_LAS_APPS } =
      await import('../utils/standalone');
    const Destino = () => (
      <p data-testid="destino">{JSON.stringify(useLocation().state)}</p>
    );
    render(
      <MemoryRouter initialEntries={['/start']}>
        <Routes>
          <Route path="/start" element={<AppStart />} />
          <Route path="/" element={<Destino />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByText('appStart.whatIsThis'));

    expect(screen.getByTestId('destino')).toHaveTextContent(
      JSON.stringify(DESDE_LA_PORTADA_DE_LAS_APPS),
    );
  });
});
