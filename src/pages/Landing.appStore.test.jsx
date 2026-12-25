import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { DESDE_LA_PORTADA_DE_LAS_APPS } from '../utils/standalone';

/**
 * Las insignias de las tiendas en la landing (Agustín, 9 dic 2026 la de la
 * App Store; 25 dic 2026 la de Google Play): en el bloque «Llévala en el
 * bolsillo» y en el bloque final. En el móvil sustituyen a «Instalar»: allí la
 * app buena es la de la tienda, con avisos y número en el icono.
 *
 *   #   dónde se abre                    | App Store | Google Play | «Instalar»
 *   ----|--------------------------------|-----------|-------------|-----------
 *   A1  iPhone o iPad, sin la app       | 2         | 0           | no
 *   A2  ordenador                       | 2         | 2           | sí
 *   A3  Android en el navegador         | 0         | 2           | no
 *   A4  dentro de la app de la tienda   | 0         | 0           | no
 *   A5  Safari en el Mac                | 2         | 2           | sí, y su guía
 *   A6  la web instalada en el iPhone   | 2         | 0           | no
 *   A7  la tinta: arriba la de la página; en el bloque final, que se
 *       invierte con el tema, al revés (la de Google es una sola)
 *   A8  dónde: el bloque «Llévala en el bolsillo» justo tras la portada
 *       (que ya no la lleva) y el bloque final
 *   A9  de qué móvil habla el bloque: del que se tiene delante; en el
 *       ordenador, de los dos
 *   A10 la web instalada en Android: Google Play sí; «Instalar» no
 *   A11 dentro de la app de Android, nada
 */
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1';
const ORDENADOR =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
const SAFARI_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15';
const APP_DE_LA_TIENDA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ComebackGolfApp';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36';

let instalada = false;
let esIOS = false;
let esAndroid = false;
let esSafariDelMac = false;

vi.mock('../hooks/useRedirectIfAuthenticated', () => ({
  useRedirectIfAuthenticated: () => false,
}));
vi.mock('../hooks/useStandalone', () => ({
  useStandalone: () => instalada,
  detectStandalone: () => instalada,
}));
vi.mock('../hooks/useInstallPrompt', () => ({
  useInstallPrompt: () => ({
    canInstall: true,
    isIOS: esIOS,
    isAndroid: esAndroid,
    isDesktopSafari: esSafariDelMac,
    isInstalled: false,
    install: vi.fn(),
  }),
}));
vi.mock('../hooks/useEntryMotion', () => ({
  useEntryMotion: () => ({ animateEntry: false, animateOnScroll: false }),
}));
vi.mock('../components/layout/Header', () => ({ default: () => <header /> }));
vi.mock('../components/layout/Footer', () => ({ default: () => <div /> }));
vi.mock('../components/ui/InstallInstructionsModal', () => ({
  default: ({ isOpen }) => (isOpen ? <div role="dialog" /> : null),
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k) => k,
    i18n: { language: 'es' },
    ready: true,
  }),
}));

const abrir = async ({ agente, enLaApp = false }) => {
  vi.stubGlobal('navigator', { ...globalThis.navigator, userAgent: agente });
  instalada = enLaApp;
  const { default: Landing } = await import('./Landing');
  // Dentro de la app, a la landing solo se llega por su enlace
  const estado = enLaApp ? DESDE_LA_PORTADA_DE_LAS_APPS : undefined;
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/', state: estado }]}>
      <Routes>
        <Route path="/" element={<Landing />} />
      </Routes>
    </MemoryRouter>,
  );
};

const insignias = () =>
  screen.queryAllByRole('link', { name: 'appStore.badgeAlt' });
const dePlay = () =>
  screen.queryAllByRole('link', { name: 'googlePlay.badgeAlt' });
const instalar = () =>
  screen.queryByRole('button', { name: /installBanner\.install/ });

describe('Landing · la insignia de la App Store', () => {
  beforeEach(() => {
    instalada = false;
    esIOS = false;
    esAndroid = false;
    esSafariDelMac = false;
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('A1: en iPhone o iPad, dos insignias y sin «Instalar»', async () => {
    esIOS = true;
    await abrir({ agente: IPHONE });

    expect(insignias()).toHaveLength(2);
    expect(dePlay()).toHaveLength(0);
    expect(instalar()).toBeNull();
    expect(screen.getByText('appSection.eyebrow')).toBeInTheDocument();
  });

  it('A2 y A9: en el ordenador, las dos tiendas, dos veces, e «Instalar» como siempre', async () => {
    await abrir({ agente: ORDENADOR });

    expect(insignias()).toHaveLength(2);
    expect(dePlay()).toHaveLength(2);
    expect(instalar()).not.toBeNull();
    expect(screen.getByText('appSection.eyebrowBoth')).toBeInTheDocument();
  });

  it('A3 y A9: en Android, solo Google Play, dos veces, y sin «Instalar»', async () => {
    esAndroid = true;
    await abrir({ agente: ANDROID });

    expect(insignias()).toHaveLength(0);
    expect(dePlay()).toHaveLength(2);
    expect(instalar()).toBeNull();
    expect(screen.getByText('appSection.eyebrowAndroid')).toBeInTheDocument();
  });

  it('A10: en la web instalada en Android, Google Play sí; «Instalar» no', async () => {
    esAndroid = true;
    await abrir({ agente: ANDROID, enLaApp: true });

    expect(dePlay()).toHaveLength(2);
    expect(instalar()).toBeNull();
  });

  it('A11: dentro de la app de Android, ni insignias ni «Instalar»', async () => {
    await abrir({ agente: `${ANDROID} ComebackGolfApp`, enLaApp: true });

    expect(insignias()).toHaveLength(0);
    expect(dePlay()).toHaveLength(0);
    expect(instalar()).toBeNull();
  });

  it('A4: dentro de la app de la tienda, ni insignia ni «Instalar»', async () => {
    await abrir({ agente: APP_DE_LA_TIENDA, enLaApp: true });

    expect(screen.getByText('hero.subtitle')).toBeInTheDocument();
    expect(insignias()).toHaveLength(0);
    expect(dePlay()).toHaveLength(0);
    expect(instalar()).toBeNull();
  });

  it('A6: en la web instalada en el iPhone, las insignias sí; «Instalar» no', async () => {
    esIOS = true;
    await abrir({ agente: IPHONE, enLaApp: true });

    expect(insignias()).toHaveLength(2);
    expect(dePlay()).toHaveLength(0);
    expect(instalar()).toBeNull();
  });

  it('A7: arriba, la tinta de la página; en el bloque final, al revés', async () => {
    await abrir({ agente: ORDENADOR });

    const [arriba, abajo] = insignias();
    const negra = (enlace) => enlace.querySelector('img[src*="negra"]');
    expect(negra(arriba)).toHaveClass('solo-claro');
    expect(negra(abajo)).toHaveClass('solo-oscuro');
  });

  it('A5: en Safari del Mac, dos insignias y «Instalar» abre su guía', async () => {
    esSafariDelMac = true;
    await abrir({ agente: SAFARI_MAC });

    expect(insignias()).toHaveLength(2);
    expect(dePlay()).toHaveLength(2);
    fireEvent.click(instalar());
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('A8: la portada no la lleva; va en «Llévala en el bolsillo», justo después, y en el bloque final', async () => {
    const { container } = await abrir({ agente: IPHONE });

    const portada = screen
      .getByRole('heading', { level: 1 })
      .closest('section');
    const bloque = screen
      .getByRole('heading', { level: 2, name: 'appSection.title' })
      .closest('section');
    const secciones = [...container.querySelectorAll('section')];
    expect(secciones.indexOf(bloque)).toBe(secciones.indexOf(portada) + 1);
    expect(portada.querySelector('a[href*="apps.apple.com"]')).toBeNull();
    const [arriba, abajo] = insignias();
    expect(bloque).toContainElement(arriba);
    expect(bloque).not.toContainElement(abajo);
    expect(screen.getByText('appSection.eyebrow')).toBeInTheDocument();
    expect(screen.getByText('appSection.description')).toBeInTheDocument();
  });

  it('A8: en el bloque, la insignia grande (52 px) y la app de fondo', async () => {
    await abrir({ agente: ORDENADOR });

    const bloque = screen
      .getByRole('heading', { level: 2, name: 'appSection.title' })
      .closest('section');
    expect(
      bloque.querySelector('a[href*="apps.apple.com"] img'),
    ).toHaveAttribute('height', '52');
    expect(
      bloque.querySelector('a[href*="play.google.com"] img'),
    ).toHaveAttribute('height', '52');
    // La de Actividad: la de inicio ya la enseña la portada en el ordenador
    expect(
      screen.getByRole('img', { name: 'appSection.imageAlt' }),
    ).toHaveAttribute('src', '/images/portada/actividad.webp');
  });

  it('A8: el texto y la insignia, antes del teléfono; en el ordenador el teléfono pasa a la izquierda solo con CSS', async () => {
    await abrir({ agente: IPHONE });

    const titulo = screen.getByRole('heading', {
      level: 2,
      name: 'appSection.title',
    });
    const telefono = screen.getByRole('img', { name: 'appSection.imageAlt' });
    // El texto va antes también en el código: un lector de pantalla lo lee en
    // el mismo orden que se ve en el móvil (WCAG 1.3.2); en el ordenador el
    // teléfono pasa a la izquierda solo con CSS
    const columnaDelTexto = titulo.parentElement;
    const columnaDelTelefono = telefono.closest('.md\\:order-first');
    expect(columnaDelTelefono).not.toBeNull();
    expect(
      columnaDelTexto.compareDocumentPosition(columnaDelTelefono) &
        globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('A8: en Android, el bloque con Google Play y otra en el bloque final', async () => {
    esAndroid = true;
    await abrir({ agente: ANDROID });

    const bloque = screen
      .getByRole('heading', { level: 2, name: 'appSection.title' })
      .closest('section');
    const [arriba, abajo] = dePlay();
    expect(bloque).toContainElement(arriba);
    expect(bloque).not.toContainElement(abajo);
    expect(bloque.querySelector('a[href*="apps.apple.com"]')).toBeNull();
  });

  it('A8: en el ordenador, cada bloque lleva las dos, la de la App Store primero', async () => {
    await abrir({ agente: ORDENADOR });

    const [appStoreArriba, appStoreAbajo] = insignias();
    const [playArriba, playAbajo] = dePlay();
    const sigue = (a, b) =>
      a.compareDocumentPosition(b) &
      globalThis.Node.DOCUMENT_POSITION_FOLLOWING;
    expect(appStoreArriba.parentElement).toBe(playArriba.parentElement);
    expect(appStoreAbajo.parentElement).toBe(playAbajo.parentElement);
    expect(sigue(appStoreArriba, playArriba)).toBeTruthy();
    expect(sigue(appStoreAbajo, playAbajo)).toBeTruthy();
  });

  it('A4: dentro de la app, sin el bloque', async () => {
    await abrir({ agente: APP_DE_LA_TIENDA, enLaApp: true });

    expect(
      screen.queryByRole('heading', { level: 2, name: 'appSection.title' }),
    ).toBeNull();
  });
});
