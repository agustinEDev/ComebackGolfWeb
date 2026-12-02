import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import FranjasDelSistema from './FranjasDelSistema';
import { esLaAppDeAndroid } from '../../utils/standalone';

/**
 * Las franjas bajo las barras del sistema (2 dic 2026): en la app de Android,
 * de borde a borde, el texto de la página se leía a través de la barra de
 * estado y de la de navegación al desplazarse.
 *
 *   #   dónde                                 | franjas
 *   ----|---------------------------------------|-------------------------
 *   F1  app de las tiendas en Android         | arriba y abajo
 *   F2  app de las tiendas en un iPhone        | ninguna
 *   F3  Chrome de Android (pestaña)            | ninguna
 *   F4  iPhone, instalada desde la web         | ninguna (la barra la pinta
 *       |                                     | el sistema: `status-bar-
 *       |                                     | style` `default`)
 *   F5  Android, instalada desde la web        | ninguna
 *   F6  escritorio                             | ninguna
 *
 *   F7  miden la zona segura de su barra, son fijas, no reciben toques y los
 *       lectores de pantalla no las ven
 *   F8  capas: por encima del contenido (z-20), por debajo de la barra de
 *       entregar (30), la navegación inferior (40) y los diálogos (50)
 *   F9  el color, uno para cada franja (`--franja-arriba`, `--franja-abajo`),
 *       por defecto el fondo del tema (claro y oscuro); el 404, sin cabecera
 *       y en gris, cambia los dos
 *   F10 la aplicación las monta
 *   F11 las públicas (fondo blanco, que en oscuro no es el del tema) lo dicen,
 *       y arriba solo cuenta con la cabecera pública: con la de la app, manda
 *       la suya, que es la que queda bajo la franja en reposo. Abajo, siempre
 *       el de la página (también con sesión: blanco en oscuro es #273328)
 *   F12 lo que pinta su propia zona segura y se mueve con la página (el pie,
 *       el aviso de Términos pendientes, el panel Deep Forest del acceso) pone
 *       SOLO esa banda por encima de las franjas (un pseudo-elemento de su
 *       color a z-index 26, del alto de la zona): en reposo se ve su color, y
 *       al desplazarse su texto pasa por debajo, como todo (CodeRabbit, PR
 *       #121). El elemento no lleva z-index: no crea contexto de apilado
 *
 * (El color de verdad, con `:has()`, se mide en Chromium contra `npm run
 * preview`: jsdom no lo resuelve.)
 */
const UA = {
  appAndroid:
    'Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 ComebackGolfApp/1.0',
  appIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ComebackGolfApp/1.0',
  chromeAndroid:
    'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  escritorio:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
};

const conUserAgent = (
  ua,
  { standalone = false, displayStandalone = false } = {},
) => {
  vi.stubGlobal('navigator', {
    ...globalThis.navigator,
    userAgent: ua,
    standalone,
    maxTouchPoints: 5,
  });
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: displayStandalone })),
  );
};

const leer = (ruta) => readFileSync(resolve(process.cwd(), ruta), 'utf8');

describe('FranjasDelSistema', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('F1: en la app de Android, una arriba y otra abajo', () => {
    conUserAgent(UA.appAndroid);
    render(<FranjasDelSistema />);

    expect(esLaAppDeAndroid()).toBe(true);
    expect(screen.getByTestId('franja-de-arriba')).toBeInTheDocument();
    expect(screen.getByTestId('franja-de-abajo')).toBeInTheDocument();
  });

  it.each([
    ['F2', 'la app de las tiendas en un iPhone', UA.appIphone, {}],
    ['F3', 'Chrome de Android', UA.chromeAndroid, {}],
    ['F4', 'el iPhone instalado', UA.iphoneSafari, { standalone: true }],
    [
      'F5',
      'Android instalada desde la web',
      UA.chromeAndroid,
      { displayStandalone: true },
    ],
    ['F6', 'el escritorio', UA.escritorio, {}],
  ])('%s: en %s, ninguna', (_caso, _donde, ua, opciones) => {
    conUserAgent(ua, opciones);
    const { container } = render(<FranjasDelSistema />);

    expect(esLaAppDeAndroid()).toBe(false);
    expect(container).toBeEmptyDOMElement();
  });

  it('F7: fijas, del alto de su zona segura, sin toques y fuera del árbol de accesibilidad', () => {
    conUserAgent(UA.appAndroid);
    render(<FranjasDelSistema />);

    const arriba = screen.getByTestId('franja-de-arriba');
    const abajo = screen.getByTestId('franja-de-abajo');
    expect(arriba.className.split(' ')).toEqual(
      expect.arrayContaining([
        'fixed',
        'inset-x-0',
        'top-0',
        'h-[env(safe-area-inset-top)]',
        'pointer-events-none',
        'franja-del-sistema',
      ]),
    );
    expect(abajo.className.split(' ')).toEqual(
      expect.arrayContaining([
        'fixed',
        'inset-x-0',
        'bottom-0',
        'h-[env(safe-area-inset-bottom)]',
        'pointer-events-none',
        'franja-del-sistema',
      ]),
    );
    for (const franja of [arriba, abajo]) {
      expect(franja).toHaveAttribute('aria-hidden', 'true');
      // En cualquier ancho: una tableta también tiene sus barras
      expect(franja.className).not.toMatch(/md:hidden/);
    }
  });

  it('F8: entre el contenido y lo que ya pinta su propia zona segura', () => {
    conUserAgent(UA.appAndroid);
    render(<FranjasDelSistema />);

    const capa = (clases) => Number(/(?:^|\s)z-\[?(\d+)\]?/.exec(clases)[1]);
    const franja = capa(screen.getByTestId('franja-de-arriba').className);

    expect(franja).toBeGreaterThan(20);
    for (const [ruta, encima] of [
      ['src/components/scoring/BarraDeEntrega.jsx', 'z-30'],
      ['src/components/layout/BottomNav.jsx', 'z-40'],
      ['src/components/ui/ModalShell.jsx', 'z-50'],
      ['src/components/ui/AvisoSinConexion.jsx', 'z-50'],
    ]) {
      expect(leer(ruta)).toContain(encima);
      expect(capa(encima)).toBeGreaterThan(franja);
    }
  });

  it('F9: cada franja con su color, por defecto el del tema', () => {
    conUserAgent(UA.appAndroid);
    render(<FranjasDelSistema />);
    expect(screen.getByTestId('franja-de-arriba')).toHaveAttribute(
      'data-franja',
      'arriba',
    );
    expect(screen.getByTestId('franja-de-abajo')).toHaveAttribute(
      'data-franja',
      'abajo',
    );

    const css = leer('src/index.css');
    expect(css).toMatch(
      /\[data-franja='arriba'\]\s*\{\s*background-color:\s*var\(--franja-arriba,\s*var\(--cbg-fondo\)\);/,
    );
    expect(css).toMatch(
      /\[data-franja='abajo'\]\s*\{\s*background-color:\s*var\(--franja-abajo,\s*var\(--cbg-fondo\)\);/,
    );
    expect(css).toMatch(
      /body:has\(\[data-fondo-de-la-pagina='gris'\]\)\s*\{\s*--franja-arriba:\s*var\(--color-gray-50\);\s*--franja-abajo:\s*var\(--color-gray-50\);/,
    );
    expect(leer('src/pages/public/NotFound.jsx')).toContain(
      'data-fondo-de-la-pagina="gris"',
    );
  });

  it.each([
    'src/pages/public/Privacy.jsx',
    'src/pages/public/Terms.jsx',
    'src/pages/public/Cookies.jsx',
    'src/pages/public/LegalNotice.jsx',
    'src/pages/public/Pricing.jsx',
    'src/pages/public/Contact.jsx',
    'src/pages/Landing.jsx',
  ])('F11: %s dice que su fondo es el blanco', (ruta) => {
    expect(leer(ruta)).toContain('data-fondo-de-la-pagina="blanco"');
  });

  it('F11: arriba, el blanco solo sin la cabecera de la app; abajo, siempre', () => {
    const css = leer('src/index.css');
    expect(css).toMatch(
      /body:has\(\[data-fondo-de-la-pagina='blanco'\]\):not\(\s*:has\(header\[data-cabecera='app'\]\)\s*\)\s*\{\s*--franja-arriba:\s*var\(--color-white\);\s*\}/,
    );
    expect(css).toMatch(
      /body:has\(\[data-fondo-de-la-pagina='blanco'\]\)\s*\{\s*--franja-abajo:\s*var\(--color-white\);\s*\}/,
    );
    expect(leer('src/components/layout/HeaderAuth.jsx')).toContain(
      'data-cabecera="app"',
    );
  });

  it('F12: solo la banda de la zona segura va por encima de las franjas', () => {
    const css = leer('src/index.css');
    // El elemento, posicionado pero SIN z-index: su texto queda debajo
    expect(css).toMatch(
      /\[data-zona-segura-arriba\],\s*\[data-zona-segura-abajo\]\s*\{\s*position:\s*relative;\s*\}/,
    );
    // La banda: su color, a 26, del alto de la zona
    expect(css).toMatch(
      /\[data-zona-segura-arriba\]::before,\s*\[data-zona-segura-abajo\]::after\s*\{[^}]*z-index:\s*26;[^}]*background-color:\s*inherit;/,
    );
    expect(css).toMatch(
      /\[data-zona-segura-arriba\]::before\s*\{\s*top:\s*0;\s*height:\s*env\(safe-area-inset-top,\s*0px\);/,
    );
    expect(css).toMatch(
      /\[data-zona-segura-abajo\]::after\s*\{\s*bottom:\s*0;\s*height:\s*env\(safe-area-inset-bottom,\s*0px\);/,
    );
    expect(css).not.toContain('data-zona-segura-propia');
    for (const [ruta, marcas] of [
      ['src/components/ui/AvisoTerminosPendientes.jsx', ['arriba']],
      ['src/components/layout/Footer.jsx', ['abajo']],
      ['src/components/auth/MarcoDeAcceso.jsx', ['arriba', 'abajo']],
    ]) {
      for (const marca of marcas)
        expect(leer(ruta)).toContain(`data-zona-segura-${marca}`);
    }
    // 26, justo encima de la franja (25) y por debajo de lo demás
    conUserAgent(UA.appAndroid);
    render(<FranjasDelSistema />);
    expect(screen.getByTestId('franja-de-arriba').className).toContain(
      'z-[25]',
    );
  });

  it('F10: la aplicación las monta', () => {
    expect(leer('src/App.jsx')).toContain('<FranjasDelSistema />');
  });
});
