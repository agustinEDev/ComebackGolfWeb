import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  cleanup,
  act,
} from '@testing-library/react';
import { MemoryRouter, Routes, Route, Link, useNavigate } from 'react-router';
import { DESDE_LA_PORTADA_DE_LAS_APPS } from '../utils/standalone';

// Lo que deciden: si la aplicacion corre instalada, y que hace el hook que
// resuelve la sesion —redirigir, seguir comprobando o no hacer nada—.
let instalada = false;
let comprobando = false;
let textosListos = true;
const usosDelHook = [];

vi.mock('../hooks/useRedirectIfAuthenticated', () => ({
  useRedirectIfAuthenticated: (opciones) => {
    usosDelHook.push(opciones);
    return comprobando;
  },
}));

// Como el de verdad, avisa cuando cambia (instalarla con la página abierta)
const oyentesDeInstalada = new Set();
const ponInstalada = (valor) => {
  instalada = valor;
  oyentesDeInstalada.forEach((avisa) => avisa());
};
vi.mock('../hooks/useStandalone', async () => {
  const { useSyncExternalStore } = await vi.importActual('react');
  const suscribe = (avisa) => {
    oyentesDeInstalada.add(avisa);
    return () => oyentesDeInstalada.delete(avisa);
  };
  return {
    useStandalone: () => useSyncExternalStore(suscribe, () => instalada),
    // La cortina del arranque tambien lo usa: solo se sostiene con la
    // aplicacion instalada
    detectStandalone: () => instalada,
  };
});

vi.mock('../hooks/useInstallPrompt', () => ({
  useInstallPrompt: () => ({
    canInstall: false,
    isIOS: false,
    iosInstallRoute: null,
    isDesktopSafari: false,
    isInstalled: false,
    install: vi.fn(),
  }),
}));

vi.mock('../hooks/useEntryMotion', () => ({
  useEntryMotion: () => ({ animateEntry: false, animateOnScroll: false }),
}));

// La cabecera de verdad lleva el enlace por el que se sale de la portada; aqui
// basta con uno que navegue igual —PUSH— para poder volver por el logo
vi.mock('../components/layout/Header', () => ({
  default: ({ soloMonograma }) => (
    <header
      data-testid="cabecera"
      data-solo-monograma={String(Boolean(soloMonograma))}
    >
      <Link to="/terms">a terminos</Link>
      <Link to="/#features">caracteristicas</Link>
    </header>
  ),
}));
vi.mock('../components/layout/Footer', () => ({ default: () => <div /> }));
vi.mock('../components/ui/InstallInstructionsModal', () => ({
  default: () => null,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k) => k,
    i18n: { language: 'es' },
    ready: textosListos,
  }),
}));

// El botón «atrás» del navegador o del móvil
const Atras = () => {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(-1)}>
      atras
    </button>
  );
};

/**
 * Abre la aplicacion en `rutaDeEntrada`, o la recarga ahí: el navegador guarda
 * el `state` de cada entrada del historial y React Router lo recupera al
 * recargar, así que recargar es entrar con el mismo `estado`. Desmonta lo que
 * hubiera: una recarga no deja la pantalla anterior.
 */
const abrirLaAplicacion = async (rutaDeEntrada = '/', estado) => {
  cleanup();
  const { default: Landing } = await import('./Landing');

  const arbol = (
    <MemoryRouter initialEntries={[{ pathname: rutaDeEntrada, state: estado }]}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/dashboard" element={<div data-testid="panel" />} />
        <Route
          path="/start"
          element={
            <div data-testid="acceso">
              <Link to="/" state={DESDE_LA_PORTADA_DE_LAS_APPS}>
                que es esto
              </Link>
            </div>
          }
        />
        <Route
          path="/terms"
          element={
            <>
              <Link to="/">al inicio</Link>
              <Atras />
            </>
          }
        />
        <Route path="/pricing" element={<Link to="/">al inicio</Link>} />
      </Routes>
    </MemoryRouter>
  );
  return render(arbol);
};

/**
 * Dentro de la app el inicio es siempre la portada de las apps, y a la landing
 * solo se llega por su enlace «Qué es Comeback Golf» (Agustín, 1 dic 2026).
 * En el navegador, la landing de siempre.
 *
 *   caso                                              | qué se ve
 *   --------------------------------------------------|-------------------------
 *   L1  app: abrirla en `/`                           | portada de las apps, y busca la sesión
 *   L2  navegador: `/`                                | landing, sin buscar la sesión
 *   L3  app: «al inicio» desde Términos               | portada de las apps
 *   L4  app: «Qué es Comeback Golf»                   | landing
 *   L5  app: recargar la landing a la que se llegó así| landing
 *   L5b app: llegando por su enlace                   | busca la sesión (con sesión, al panel)
 *   L6  app: el ancla de la landing (#features)       | landing
 *   L6b app: ancla, otra página y atrás               | landing
 *   L6c navegador: se instala con la landing abierta  | sigue en la landing
 *   L7  app: de la landing a Precios y «al inicio»    | portada de las apps
 *   L8  app: arrancó en otra pantalla y luego `/`     | portada de las apps
 *   L8b app: `/` con otro `state`                     | portada de las apps
 *   L9  app: mientras busca la sesión                 | nada de la landing
 *   L10 instalar: en el navegador sí, en la app no    |
 */
describe('Landing · dentro de la app, solo por «Qué es Comeback Golf»', () => {
  beforeEach(() => {
    instalada = false;
    comprobando = false;
    textosListos = true;
    usosDelHook.length = 0;
  });

  it('L1: abrir la app en `/` lleva a la portada de las apps y busca la sesión', async () => {
    instalada = true;

    await abrirLaAplicacion();

    expect(screen.getByTestId('acceso')).toBeInTheDocument();
    expect(screen.queryByText('hero.title')).not.toBeInTheDocument();
    expect(usosDelHook.at(-1)).toMatchObject({
      enabled: true,
      entrarSinRed: true,
    });
  });

  it('L2: en el navegador, la landing, sin gastar una petición en buscar la sesión', async () => {
    await abrirLaAplicacion();

    expect(screen.getByText('hero.title')).toBeInTheDocument();
    expect(usosDelHook.at(-1)).toMatchObject({ enabled: false });
  });

  it('L3: en la app, «al inicio» desde Términos lleva a la portada de las apps', async () => {
    instalada = true;

    await abrirLaAplicacion('/terms');
    fireEvent.click(screen.getByText('al inicio'));

    expect(screen.getByTestId('acceso')).toBeInTheDocument();
    expect(screen.queryByText('hero.title')).not.toBeInTheDocument();
  });

  it('L4: «Qué es Comeback Golf» abre la landing entera, sin rebotar', async () => {
    instalada = true;

    await abrirLaAplicacion('/');
    fireEvent.click(screen.getByText('que es esto'));

    expect(screen.getByText('hero.title')).toBeInTheDocument();
    // La portada entera, con su cabecera y su pie: un solo título principal, y
    // dice el saludo y el nombre aunque el nombre se pinte con el logo
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(
      screen.getByRole('heading', { level: 1, name: 'hero.title hero.brand' }),
    ).toBeInTheDocument();
    // Y pide la cabecera con el monograma solo: el nombre ya va en el título
    expect(screen.getByTestId('cabecera')).toHaveAttribute(
      'data-solo-monograma',
      'true',
    );
  });

  it('L5: recargar la landing a la que se llegó por su enlace la deja donde está', async () => {
    // Lo hace el service worker solo al entrar una versión nueva: llevarse a
    // la portada de las apps a quien estaba leyendo sería un salto sin motivo
    instalada = true;

    await abrirLaAplicacion('/', DESDE_LA_PORTADA_DE_LAS_APPS);

    expect(screen.getByText('hero.title')).toBeInTheDocument();
  });

  it('L5b: en la app busca la sesión aunque se llegue por su enlace', async () => {
    // Quien entra desde la landing y vuelve atrás hasta ella tiene que ir al
    // panel: con sesión, el inicio es ese. Sin sesión guardada no espera nada
    // (revisión)
    instalada = true;

    await abrirLaAplicacion('/', DESDE_LA_PORTADA_DE_LAS_APPS);

    expect(usosDelHook.at(-1)).toMatchObject({
      enabled: true,
      entrarSinRed: true,
    });
  });

  it('L6: el ancla de «Características» no echa de la landing', async () => {
    instalada = true;

    await abrirLaAplicacion('/');
    fireEvent.click(screen.getByText('que es esto'));
    fireEvent.click(screen.getByText('caracteristicas'));

    expect(screen.getByText('hero.title')).toBeInTheDocument();
    expect(screen.queryByTestId('acceso')).not.toBeInTheDocument();
  });

  it('L6b: tras el ancla, ir a otra página y volver atrás deja en la landing', async () => {
    // La entrada del ancla nace sin la marca: sin volver a ponérsela, al
    // volver atrás la landing se montaba de nuevo y mandaba a la portada de
    // las apps (/code-review)
    instalada = true;

    await abrirLaAplicacion('/');
    fireEvent.click(screen.getByText('que es esto'));
    fireEvent.click(screen.getByText('caracteristicas'));
    fireEvent.click(await screen.findByText('a terminos'));
    fireEvent.click(screen.getByText('atras'));

    expect(await screen.findByText('hero.title')).toBeInTheDocument();
    expect(screen.queryByTestId('acceso')).not.toBeInTheDocument();
  });

  it('L6c: instalarla con la landing abierta en el navegador no saca de ella', async () => {
    // «Instalar» puede pasar esta misma pestaña a la ventana de la app:
    // `useStandalone` cambia en vivo y no debe echar a nadie a mitad de lectura
    await abrirLaAplicacion('/');
    expect(screen.getByText('hero.title')).toBeInTheDocument();

    act(() => ponInstalada(true));

    expect(screen.getByText('hero.title')).toBeInTheDocument();
    expect(screen.queryByTestId('acceso')).not.toBeInTheDocument();
  });

  it('L7: de la landing a Precios y «al inicio», a la portada de las apps', async () => {
    instalada = true;

    await abrirLaAplicacion('/');
    fireEvent.click(screen.getByText('que es esto'));
    expect(screen.getByText('hero.title')).toBeInTheDocument();
    // La cabecera simulada lleva a Términos; vale igual que Precios
    fireEvent.click(screen.getByText('a terminos'));
    fireEvent.click(screen.getByText('al inicio'));

    expect(screen.getByTestId('acceso')).toBeInTheDocument();
  });

  it('L8: arrancada en otra pantalla, `/` también lleva a la portada de las apps', async () => {
    // Un enlace compartido que Android abre dentro de la app, y luego el logo
    instalada = true;

    await abrirLaAplicacion('/competitions/7/leaderboard');
    await abrirLaAplicacion('/');

    expect(screen.getByTestId('acceso')).toBeInTheDocument();
  });

  it('L8b: con otro `state` (el de una redirección), también a la portada de las apps', async () => {
    instalada = true;

    await abrirLaAplicacion('/', { from: '/dashboard' });

    expect(screen.getByTestId('acceso')).toBeInTheDocument();
  });

  it('L9: no pinta la landing mientras busca la sesión', async () => {
    // Apareceria entera para desaparecer un segundo despues
    instalada = true;
    comprobando = true;

    await abrirLaAplicacion();

    expect(screen.queryByText('hero.title')).not.toBeInTheDocument();
  });

  it('L10: en el navegador la landing ofrece instalar', async () => {
    await abrirLaAplicacion();

    expect(
      screen.getByRole('button', { name: 'installBanner.install' }),
    ).toBeInTheDocument();
  });

  it('L10: dentro de la app, la landing no ofrece instalarla otra vez', async () => {
    // En la app de las tiendas el botón no llevaba a nada, y en la instalada
    // desde la web solo decía que ya lo estaba
    instalada = true;

    await abrirLaAplicacion('/');
    fireEvent.click(screen.getByText('que es esto'));

    expect(screen.getByText('hero.title')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'installBanner.install' }),
    ).not.toBeInTheDocument();
  });
});

/**
 * La portada tambien es puerta de entrada: los iconos instalados ANTES de
 * FE #465 llevan `/` cocido como ruta de arranque, porque iOS guarda la URL al
 * crear el acceso directo y no la cambia cuando cambia el manifiesto. Sin
 * sostener la cortina aqui, para toda esa gente el arreglo del arranque no hace
 * nada (FE #485).
 */
describe('Landing y la cortina del arranque', () => {
  const sigueLaCortina = () => Boolean(document.getElementById('arranque'));
  let cortina;

  beforeEach(async () => {
    instalada = true;
    comprobando = false;
    textosListos = true;
    usosDelHook.length = 0;
    cortina = await import('../utils/cortinaDeArranque');
    cortina.reiniciaLaCortina();
    document.body.innerHTML = '<div id="arranque"></div>';
    window.matchMedia = () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    // La ruta `/` avisa: al llegar, la cortina se queda esperando
    cortina.esperaElAviso();
  });

  afterEach(() => {
    cortina.reiniciaLaCortina();
  });

  it('mientras busca la sesion, la cortina se queda', async () => {
    comprobando = true;

    await abrirLaAplicacion();

    expect(sigueLaCortina()).toBe(true);
  });

  it('arrancando la aplicacion, NO la levanta: esta pantalla se va al formulario', async () => {
    // Avisar aqui la levantaba antes de que existiera `/start`, y ademas daba el
    // arranque por terminado: la espera de la pantalla siguiente salia en su
    // cara clara a media sesion, que es el defecto de FE #492
    await abrirLaAplicacion();

    expect(screen.getByTestId('acceso')).toBeInTheDocument();
    expect(sigueLaCortina()).toBe(true);
  });

  it('llegando por «Qué es Comeback Golf», la portada SI la levanta', async () => {
    // Ahi la portada se pinta de verdad, asi que es ella quien releva a la capa
    await abrirLaAplicacion('/', DESDE_LA_PORTADA_DE_LAS_APPS);

    expect(screen.getByText('hero.title')).toBeInTheDocument();
    expect(sigueLaCortina()).toBe(false);
  });

  it('sin los textos todavia, la cortina se queda', async () => {
    textosListos = false;

    await abrirLaAplicacion();

    expect(sigueLaCortina()).toBe(true);
  });
});
