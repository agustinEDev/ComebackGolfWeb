import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router';
import { violacionesDeAccesibilidad } from '../../pruebas/violacionesDeAccesibilidad';
import { CompartidoError } from '../../domain/value_objects/Compartido';
import { vueltaTrasEntrar } from '../../utils/vueltaTrasEntrar';
import {
  guardaLaEntradaPorEnlace,
  rutaDeLaEntradaPorEnlace,
} from '../../utils/entradaPorEnlace';
import { PRINCIPAL, SECUNDARIO } from '../../components/ui/clasesDeBoton';

/**
 * La página de lo compartido por WhatsApp, `/c/:token` (ADR-069, casos C y E).
 *
 *   #   | situación                                   | qué se ve / qué pasa
 *   ----|---------------------------------------------|-----------------------------------------
 *   C1  | OK, sin sesión                              | logo grande, la imagen del tema que se ve
 *       |                                             | (con prioridad), etiqueta · chip, «Ábrela
 *       |                                             | en Comeback Golf», quién y qué comparte,
 *       |                                             | App Store; sin «Ver» ni «Ir a»
 *   C1b | en el tema oscuro                           | la imagen oscura
 *   C2  | según el tipo, primero el tipo              | clasificación, tarjeta (también de un
 *       |                                             | partido), estadísticas, partido
 *   C3  | sin nombre de quien comparte                | «Te han compartido…»
 *   C4  | con ruta para abrir (la API la da con       | «Ver en Comeback Golf», a esa pantalla
 *       | sesión: decide la ruta, no el usuario)      |
 *   C5  | con sesión y sin ruta                       | «Ir a Comeback Golf», al panel
 *   C6  | la sesión se resuelve tras la primera ficha | se vuelve a pedir (para su ruta)
 *   C7  | y esa segunda carga falla                   | se queda la ficha que había
 *   I1  | la imagen no carga                          | la del otro tema; si tampoco, la genérica
 *       |                                             | de la web; si tampoco, ninguna
 *   I2  | sin una de las dos imágenes                 | la genérica de la página
 *   A1  | dentro de la app, sin ruta                  | sin sesión, «Iniciar sesión» (L4); sin
 *       |                                             | tiendas ni «Descarga la app»
 *   A2  | dentro de la app, con ruta                  | «Ver en Comeback Golf», sin tiendas
 *   A3  | dentro de la app, GONE                      | su texto, «Ir a», sin tiendas
 *   E1  | GONE                                        | la genérica, con las tiendas, sin imagen
 *   E2  | no existe (o el token no tiene la forma)    | la genérica
 *   E3  | sin red                                     | aviso de sin conexión y «Reintentar»,
 *       |                                             | que vuelve a pedirla
 *   E4  | otro fallo (5xx, 429)                       | «No se ha podido cargar» y «Reintentar»
 *   E7  | «Reintentar»                                | quita el aviso y enseña la espera
 *   F1  | el pie                                      | por `t()`
 *   E5  | en Android, o dentro de la app              | sin la App Store
 *   E6  | Google Play                                 | su insignia solo donde se ofrece
 *       |                                             | (Android); si no, nada
 *   N1  | mientras la página está montada             | noindex y no-referrer en el head; al
 *       |                                             | salir, se quitan
 *   S1  | de /c/A a /c/B en la misma pestaña          | nada de A
 *   X1  | accesibilidad                               | axe sin nada en OK, genérica y sin red
 *   L1  | sin sesión, con tiendas (iPhone, ordenador) | tras ellas, «Iniciar sesión» y «Crear
 *       |                                             | cuenta», los dos secundarios
 *   L2  | entrar: al login, y vuelve a /c/<ref>       | también con otra cuenta
 *   L3  | crear cuenta: al registro, y vuelve         | también tras Google (sin `from`): la
 *       |                                             | vuelta queda apuntada como la de /i/
 *   L4  | Android (ofrece Google Play)                | los dos secundarios, como en L1
 *   E8  | la app de Android                           | sin Google Play: ya la tiene
 *   E9  | falla al cargar (sin red u otro fallo)      | las tiendas siguen tras el aviso, fuera
 *       |                                             | de él; dentro de la app, ninguna
 *   L5  | dentro de la app, sin sesión                | los dos, en vez de «Ir a»
 *   L6  | con sesión                                  | ninguno; la vuelta apuntada se gasta
 *   L7  | mientras se sabe si hay sesión              | ninguno; si tarda más del tope, los dos
 *   L8  | GONE, sin sesión                            | los dos
 *   L9  | con pantalla que abrir (aún sin `user`)     | solo «Ver en Comeback Golf»
 *   B2  | iPhone, fuera de la app, OK                 | «Abrir en la app», a app.comebackgolf.com,
 *       |                                             | lo último (al aparecer no empuja nada)
 *   B1  | iPhone dentro de la app                     | sin «Abrir en la app»
 *   B9  | GONE, sin red o fuera del iPhone            | sin «Abrir en la app»
 */
const TOKEN = 'AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';
const OTRO = 'ZyXwVuTsRqPoNmLkJiHgFeDcBa987-_1';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, opciones) =>
      opciones?.name !== undefined ? `${clave}:${opciones.name}` : clave,
    i18n: { language: 'es' },
  }),
}));

const sesion = vi.hoisted(() => ({ user: null, loading: false }));
vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: sesion.user, loading: sesion.loading }),
}));

const pantalla = vi.hoisted(() => ({ tema: 'claro' }));
vi.mock('../../hooks/useTema', () => ({
  useTema: () => ({ tema: pantalla.tema, alternar: () => {} }),
}));

const casos = vi.hoisted(() => ({ ver: vi.fn() }));
vi.mock('../../composition/compartidos', () => ({
  verCompartidoUseCase: { execute: (...a) => casos.ver(...a) },
}));

const tiendas = vi.hoisted(() => ({
  app: false,
  android: false,
  ios: false,
}));
vi.mock('../../utils/tiendaDeGooglePlay', async (importOriginal) => ({
  ...(await importOriginal()),
  // Android ⇒ Google Play: la app está publicada
  seOfreceGooglePlay: () => tiendas.android,
}));
vi.mock('../../utils/standalone', async (importOriginal) => ({
  ...(await importOriginal()),
  esLaAppDeLasTiendas: () => tiendas.app,
  detectStandalone: () => tiendas.app,
  esDispositivoIOS: () => tiendas.ios,
}));
// «Abrir en la app», encendido aquí (DECISIÓN: sale apagado hasta la app 1.3)
vi.mock('../../utils/appDeLasTiendas', async (importOriginal) => ({
  ...(await importOriginal()),
  ABRIR_EN_LA_APP: { ios: true, android: true },
}));
vi.mock('../../utils/tiendaDeApple', async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    seOfreceLaAppStore: (enLaApp) => !enLaApp && !tiendas.android,
  };
});

const { default: SharePage } = await import('./SharePage');

const ficha = (extra = {}) => ({
  estado: 'OK',
  tipo: 'STANDINGS',
  alcance: 'OVERALL',
  etiqueta: 'Clasificación general',
  chip: 'Final',
  titulo: 'Copa de Invierno',
  quienComparte: 'Agustín',
  imagenes: {
    light: `https://api.test/api/v1/shares/${TOKEN}/image/v1/light.png`,
    dark: `https://api.test/api/v1/shares/${TOKEN}/image/v1/dark.png`,
  },
  rutaParaAbrir: null,
  ...extra,
});

const Donde = () => {
  const { pathname, state } = useLocation();
  return (
    <span data-testid="donde">
      {pathname}
      <span data-testid="pestana-pedida">{state?.pestana ?? ''}</span>
      <span data-testid="desde">{state?.from ?? ''}</span>
    </span>
  );
};

// El login: a dónde volvería tras entrar con otra cuenta, con el estado que le llega
const ElLogin = () => {
  const { state } = useLocation();
  return (
    <span data-testid="login">
      {vueltaTrasEntrar(state?.from, { cuenta: 'u-que-entra' })}
      <span data-testid="desde">{state?.from?.pathname ?? ''}</span>
    </span>
  );
};

// El registro: a dónde volvería al terminar (sin `from`, como la vuelta de Google)
const ElRegistro = () => (
  <span data-testid="registro">
    {vueltaTrasEntrar(undefined, { cuenta: 'u-nueva' })}
  </span>
);

const abrir = (ruta = `/c/${TOKEN}`) =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/c/:token" element={<SharePage />} />
        <Route path="/login" element={<ElLogin />} />
        <Route path="/register" element={<ElRegistro />} />
        <Route path="*" element={<Donde />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  sesion.user = null;
  sesion.loading = false;
  sessionStorage.clear();
  tiendas.app = false;
  tiendas.android = false;
  tiendas.ios = false;
  pantalla.tema = 'claro';
  casos.ver.mockResolvedValue(ficha());
});

describe('SharePage', () => {
  it('C1: la imagen, quién la comparte y la App Store', async () => {
    abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });
    expect(casos.ver).toHaveBeenCalledWith(TOKEN);
    expect(screen.getAllByAltText('Comeback Golf').length).toBeGreaterThan(0);
    const imagen = screen.getByAltText('Copa de Invierno');
    expect(imagen).toHaveAttribute(
      'src',
      `https://api.test/api/v1/shares/${TOKEN}/image/v1/light.png`,
    );
    expect(imagen).toHaveAttribute('fetchpriority', 'high');
    expect(imagen).not.toHaveAttribute('loading');
    expect(
      screen.getByText('Clasificación general · Final'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('share.sharedWithYou.STANDINGS:Agustín'),
    ).toBeInTheDocument();
    expect(screen.getByText('share.open.hint')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'appStore.badgeAlt' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'share.open.inApp' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'share.goToApp' }),
    ).not.toBeInTheDocument();
  });

  it('C1b: en el tema oscuro, la imagen oscura', async () => {
    pantalla.tema = 'oscuro';
    abrir();
    expect(await screen.findByAltText('Copa de Invierno')).toHaveAttribute(
      'src',
      `https://api.test/api/v1/shares/${TOKEN}/image/v1/dark.png`,
    );
  });

  it.each([
    ['SCORECARD', 'RYDER_MATCH', 'SCORECARD'],
    ['SCORECARD', 'QUICK_MATCH', 'SCORECARD'],
    ['STATS', 'PROFILE', 'STATS'],
    ['STANDINGS', 'RYDER_MATCH', 'MATCH'],
    ['STANDINGS', 'ROUND', 'STANDINGS'],
    ['RARO', 'OVERALL', 'STANDINGS'],
  ])('C2: %s / %s dice %s', async (tipo, alcance, texto) => {
    casos.ver.mockResolvedValue(ficha({ tipo, alcance }));
    abrir();
    expect(
      await screen.findByText(`share.sharedWithYou.${texto}:Agustín`),
    ).toBeInTheDocument();
  });

  it('C3: sin nombre de quien comparte', async () => {
    casos.ver.mockResolvedValue(ficha({ quienComparte: null }));
    abrir();
    expect(
      await screen.findByText('share.sharedWithYou.anonymous'),
    ).toBeInTheDocument();
  });

  it('C4: con ruta, «Ver en Comeback Golf» lleva a su pantalla', async () => {
    casos.ver.mockResolvedValue(ficha({ rutaParaAbrir: '/competitions/c1' }));
    abrir();
    fireEvent.click(
      await screen.findByRole('link', { name: 'share.open.inApp' }),
    );
    expect(screen.getByTestId('donde')).toHaveTextContent('/competitions/c1');
  });

  it('C5: con sesión y sin ruta, «Ir a Comeback Golf» al panel', async () => {
    sesion.user = { id: 'u1' };
    abrir();
    fireEvent.click(await screen.findByRole('link', { name: 'share.goToApp' }));
    expect(screen.getByTestId('donde')).toHaveTextContent('/dashboard');
  });

  it('C6: se vuelve a pedir cuando se sabe quién mira', async () => {
    const { rerender } = abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });
    expect(casos.ver).toHaveBeenCalledTimes(1);
    sesion.user = { id: 'u1' };
    casos.ver.mockResolvedValue(ficha({ rutaParaAbrir: '/competitions/c1' }));
    rerender(
      <MemoryRouter initialEntries={[`/c/${TOKEN}`]}>
        <Routes>
          <Route path="/c/:token" element={<SharePage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole('link', { name: 'share.open.inApp' }),
    ).toBeInTheDocument();
    expect(casos.ver).toHaveBeenCalledTimes(2);
  });

  it('C7: si la carga con sesión falla, se queda la ficha que había', async () => {
    const { rerender } = abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });
    sesion.user = { id: 'u1' };
    casos.ver.mockRejectedValueOnce(new CompartidoError('UNKNOWN'));
    rerender(
      <MemoryRouter initialEntries={[`/c/${TOKEN}`]}>
        <Routes>
          <Route path="/c/:token" element={<SharePage />} />
        </Routes>
      </MemoryRouter>,
    );
    await vi.waitFor(() => expect(casos.ver).toHaveBeenCalledTimes(2));
    // Que el fallo de la segunda llegue y se aplique
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(
      screen.getByRole('heading', { level: 1, name: 'share.open.title' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('share.error.title')).not.toBeInTheDocument();
  });

  it('I1: si la imagen no carga, la del otro tema, la genérica y ninguna', async () => {
    abrir();
    const imagen = await screen.findByAltText('Copa de Invierno');
    fireEvent.error(imagen);
    expect(screen.getByAltText('Copa de Invierno')).toHaveAttribute(
      'src',
      `https://api.test/api/v1/shares/${TOKEN}/image/v1/dark.png`,
    );
    fireEvent.error(screen.getByAltText('Copa de Invierno'));
    expect(screen.getByAltText('Copa de Invierno')).toHaveAttribute(
      'src',
      '/images/compartir/comebackgolf-1200x630.png',
    );
    fireEvent.error(screen.getByAltText('Copa de Invierno'));
    expect(screen.queryByAltText('Copa de Invierno')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'share.open.title' }),
    ).toBeInTheDocument();
  });

  it.each([
    [{ light: 'https://api.test/x.png', dark: null }],
    [{ light: null, dark: 'https://api.test/x.png' }],
  ])('I2: sin una de las dos (%o), la genérica', async (imagenes) => {
    casos.ver.mockResolvedValue(ficha({ imagenes }));
    abrir();
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'share.generic.title',
      }),
    ).toBeInTheDocument();
  });

  it('I3: la genérica de un compartido que existe mantiene «Ver en Comeback Golf»', async () => {
    casos.ver.mockResolvedValue(
      ficha({
        imagenes: { light: 'https://api.test/x.png', dark: null },
        rutaParaAbrir: '/competitions/c1',
      }),
    );
    abrir();
    await screen.findByRole('heading', {
      level: 1,
      name: 'share.generic.title',
    });
    expect(
      screen.getByRole('link', { name: 'share.open.inApp' }),
    ).toHaveAttribute('href', '/competitions/c1');
  });

  it('A1: dentro de la app, con sesión y sin ruta, «Ir a» al panel', async () => {
    tiendas.app = true;
    sesion.user = { id: 'u1' };
    abrir();
    fireEvent.click(await screen.findByRole('link', { name: 'share.goToApp' }));
    expect(screen.getByTestId('donde')).toHaveTextContent('/dashboard');
  });

  // jsdom no calcula env(): vigila que no se quite el hueco; la prueba de verdad, en el iPhone
  it('A4: deja sitio arriba a la barra de estado (el logo quedaba debajo de la hora)', async () => {
    abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });
    const principal = screen.getByRole('main').className.split(' ');
    expect(principal).toContain('pt-[calc(2.5rem+env(safe-area-inset-top))]');
    // El margen de abajo, una sola vez: el del pie
    expect(principal.join(' ')).not.toContain('safe-area-inset-bottom');
    expect(screen.getByRole('contentinfo').className).toContain(
      'pb-[calc(1.75rem+env(safe-area-inset-bottom))]',
    );
  });

  it('A1: dentro de la app, sin «Descarga la app» ni tiendas', async () => {
    tiendas.app = true;
    abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });
    expect(screen.queryByText('share.open.hint')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'appStore.badgeAlt' }),
    ).not.toBeInTheDocument();
  });

  it('A2: dentro de la app con ruta, «Ver en Comeback Golf»', async () => {
    tiendas.app = true;
    casos.ver.mockResolvedValue(ficha({ rutaParaAbrir: '/competitions/c1' }));
    abrir();
    expect(
      await screen.findByRole('link', { name: 'share.open.inApp' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'share.goToApp' }),
    ).not.toBeInTheDocument();
  });

  it('A3: dentro de la app, GONE: su texto e «Ir a», sin tiendas', async () => {
    tiendas.app = true;
    sesion.user = { id: 'u1' };
    casos.ver.mockResolvedValue({ estado: 'GONE', imagenes: null });
    abrir();
    expect(
      await screen.findByText('share.generic.bodyInApp'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'share.goToApp' })).toHaveAttribute(
      'href',
      '/dashboard',
    );
    expect(
      screen.queryByRole('link', { name: 'appStore.badgeAlt' }),
    ).not.toBeInTheDocument();
  });

  it('E1: GONE, la genérica con las tiendas y sin imagen', async () => {
    casos.ver.mockResolvedValue({ estado: 'GONE', imagenes: null });
    abrir();
    await screen.findByRole('heading', {
      level: 1,
      name: 'share.generic.title',
    });
    expect(screen.getByText('share.generic.body')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'appStore.badgeAlt' }),
    ).toBeInTheDocument();
    expect(screen.queryByAltText('Copa de Invierno')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'share.retry' }),
    ).not.toBeInTheDocument();
  });

  it('E2: no existe, la genérica', async () => {
    casos.ver.mockRejectedValue(new CompartidoError('NOT_FOUND'));
    abrir();
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'share.generic.title',
      }),
    ).toBeInTheDocument();
  });

  it('E3: sin red, su aviso y «Reintentar» vuelve a pedirla', async () => {
    casos.ver.mockRejectedValueOnce(new CompartidoError('OFFLINE'));
    abrir();
    await screen.findByRole('heading', {
      level: 1,
      name: 'share.offline.title',
    });
    expect(screen.getByText('share.offline.body')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'share.retry' }));
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'share.open.title',
      }),
    ).toBeInTheDocument();
    expect(casos.ver).toHaveBeenCalledTimes(2);
  });

  it('E4: otro fallo, «No se ha podido cargar» y «Reintentar»', async () => {
    casos.ver.mockRejectedValueOnce(new CompartidoError('UNKNOWN'));
    abrir();
    await screen.findByRole('heading', {
      level: 1,
      name: 'share.error.title',
    });
    expect(screen.getByText('share.error.body')).toBeInTheDocument();
    expect(screen.queryByText('share.generic.body')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'share.retry' }));
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'share.open.title',
      }),
    ).toBeInTheDocument();
  });

  it('E7: «Reintentar» quita el aviso y enseña la espera', async () => {
    casos.ver.mockRejectedValueOnce(new CompartidoError('OFFLINE'));
    abrir();
    await screen.findByRole('heading', {
      level: 1,
      name: 'share.offline.title',
    });
    casos.ver.mockReturnValueOnce(new Promise(() => {}));
    fireEvent.click(screen.getByRole('button', { name: 'share.retry' }));
    expect(screen.queryByText('share.offline.title')).not.toBeInTheDocument();
    expect(screen.getByText('share.loading')).toBeInTheDocument();
  });

  it('F1: el pie, por t()', async () => {
    abrir();
    expect(await screen.findByText('share.footer')).toBeInTheDocument();
  });

  it.each([
    ['en Android', () => (tiendas.android = true)],
    ['dentro de la app', () => (tiendas.app = true)],
  ])('E5: %s, sin la App Store', async (_, prepara) => {
    prepara();
    abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });
    expect(
      screen.queryByRole('link', { name: 'appStore.badgeAlt' }),
    ).not.toBeInTheDocument();
  });

  it.each([
    [
      'E3: sin red',
      () => casos.ver.mockRejectedValueOnce(new CompartidoError('OFFLINE')),
      'offline',
    ],
    [
      'E4: otro fallo',
      () => casos.ver.mockRejectedValueOnce(new CompartidoError('UNKNOWN')),
      'error',
    ],
  ])(
    'E9 (%s): en Android, Google Play sigue tras el aviso, fuera de él',
    async (_, falla, clave) => {
      tiendas.android = true;
      falla();
      abrir();
      const titulo = await screen.findByRole('heading', {
        level: 1,
        name: `share.${clave}.title`,
      });
      const insignia = screen.getByRole('link', {
        name: 'googlePlay.badgeAlt',
      });
      expect(titulo.closest('[role="alert"]')).not.toContainElement(insignia);
      expect(
        titulo.compareDocumentPosition(insignia) &
          globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    },
  );

  it.each([
    ['la de iPhone', false],
    ['la de Android', true],
  ])(
    'E9: dentro de la app (%s), un fallo no trae tiendas',
    async (_, android) => {
      tiendas.android = android;
      tiendas.app = true;
      casos.ver.mockRejectedValueOnce(new Error('500'));
      abrir();
      await screen.findByRole('heading', {
        level: 1,
        name: 'share.error.title',
      });
      expect(screen.queryByRole('link', { name: /badgeAlt/ })).toBeNull();
    },
  );

  it('E8: dentro de la app de Android, sin la insignia de Google Play', async () => {
    tiendas.android = true;
    tiendas.app = true;
    abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });
    expect(
      screen.queryByRole('link', { name: 'googlePlay.badgeAlt' }),
    ).not.toBeInTheDocument();
  });

  it('E6: donde no se ofrece Google Play, sin su insignia', async () => {
    abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });
    expect(
      screen.queryByRole('link', { name: 'googlePlay.badgeAlt' }),
    ).not.toBeInTheDocument();
  });

  it('E6: en Android, la insignia de Google Play y sin la App Store', async () => {
    tiendas.android = true;
    abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });
    expect(
      screen.getByRole('link', { name: 'googlePlay.badgeAlt' }),
    ).toHaveAttribute(
      'href',
      'https://play.google.com/store/apps/details?id=com.comebackgolf.app',
    );
    expect(
      screen.queryByRole('link', { name: 'appStore.badgeAlt' }),
    ).not.toBeInTheDocument();
  });

  it('N1: noindex y sin Referer mientras está montada', async () => {
    const meta = (nombre) =>
      document.head
        .querySelector(`meta[name="${nombre}"]`)
        ?.getAttribute('content');
    casos.ver.mockReturnValueOnce(new Promise(() => {}));
    const { unmount } = abrir();
    expect(meta('robots')).toBe('noindex');
    expect(meta('referrer')).toBe('no-referrer');
    unmount();
    expect(meta('robots')).toBeUndefined();
    expect(meta('referrer')).toBeUndefined();
  });

  it('S1: de /c/A a /c/B, nada de A', async () => {
    let irA;
    const Saltar = () => {
      const location = useLocation();
      irA = location;
      return null;
    };
    casos.ver.mockImplementation((t) =>
      Promise.resolve(
        ficha({ titulo: t === TOKEN ? 'Copa de Invierno' : 'Liga' }),
      ),
    );
    const { rerender } = render(
      <MemoryRouter initialEntries={[`/c/${TOKEN}`]}>
        <Routes>
          <Route path="/c/:token" element={<SharePage />} />
        </Routes>
        <Saltar />
      </MemoryRouter>,
    );
    await screen.findByAltText('Copa de Invierno');
    rerender(
      <MemoryRouter initialEntries={[`/c/${OTRO}`]} key="otro">
        <Routes>
          <Route path="/c/:token" element={<SharePage />} />
        </Routes>
        <Saltar />
      </MemoryRouter>,
    );
    await screen.findByAltText('Liga');
    expect(screen.queryByAltText('Copa de Invierno')).not.toBeInTheDocument();
    expect(irA.pathname).toBe(`/c/${OTRO}`);
  });

  describe('X1: accesibilidad', () => {
    it('con la imagen', async () => {
      const { container } = abrir();
      await screen.findByRole('heading', {
        level: 1,
        name: 'share.open.title',
      });
      expect(await violacionesDeAccesibilidad(container)).toEqual([]);
    });

    it('la genérica', async () => {
      casos.ver.mockResolvedValue({ estado: 'GONE', imagenes: null });
      const { container } = abrir();
      await screen.findByRole('heading', {
        level: 1,
        name: 'share.generic.title',
      });
      expect(await violacionesDeAccesibilidad(container)).toEqual([]);
    });

    it('sin red', async () => {
      casos.ver.mockRejectedValue(new CompartidoError('OFFLINE'));
      const { container } = abrir();
      await screen.findByRole('heading', {
        level: 1,
        name: 'share.offline.title',
      });
      expect(await violacionesDeAccesibilidad(container)).toEqual([]);
    });
  });

  const entrar = () =>
    screen.queryByRole('button', { name: 'inviteLink.actions.signIn' });
  const crearCuenta = () =>
    screen.queryByRole('button', { name: 'inviteLink.actions.signUp' });
  const despues = (a, b) =>
    Boolean(
      a.compareDocumentPosition(b) &
      globalThis.globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
    );

  it('L1: con tiendas, «Iniciar sesión» y «Crear cuenta» tras ellas, secundarios', async () => {
    abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });
    const tienda = screen.getByRole('link', { name: 'appStore.badgeAlt' });
    expect(despues(tienda, entrar())).toBe(true);
    expect(despues(entrar(), crearCuenta())).toBe(true);
    for (const boton of [entrar(), crearCuenta()]) {
      expect(boton.className).toContain(SECUNDARIO);
    }
  });

  it('L2: «Iniciar sesión» va al login y vuelve a lo compartido', async () => {
    abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });

    fireEvent.click(entrar());

    // En el login, la vuelta es a /c/<ref>, también si entra otra cuenta; y llega
    // con su `from`, que va antes que la anotación en curso
    expect(screen.getByTestId('login')).toHaveTextContent(`/c/${TOKEN}`);
    expect(screen.getByTestId('desde')).toHaveTextContent(`/c/${TOKEN}`);
  });

  it('L3: «Crear cuenta» va al registro y, al terminar, vuelve a lo compartido', async () => {
    abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });

    fireEvent.click(crearCuenta());

    // El registro (y la vuelta de Google) no traen `from`: la apuntada
    expect(screen.getByTestId('registro')).toHaveTextContent(`/c/${TOKEN}`);
  });

  it('L4: en Android, con Google Play, los dos secundarios', async () => {
    tiendas.android = true;
    abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });
    expect(entrar().className).toContain(SECUNDARIO);
  });

  it('L5: dentro de la app y sin sesión, los dos en vez de «Ir a»', async () => {
    tiendas.app = true;
    abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });
    expect(
      screen.queryByRole('link', { name: 'share.goToApp' }),
    ).not.toBeInTheDocument();
    expect(entrar().className).toContain(PRINCIPAL);
    expect(crearCuenta()).toBeInTheDocument();
    fireEvent.click(entrar());
    expect(screen.getByTestId('login')).toHaveTextContent(`/c/${TOKEN}`);
  });

  it('L6: con sesión, ninguno, y la vuelta apuntada se gasta', async () => {
    guardaLaEntradaPorEnlace({ token: TOKEN, tipo: 'c' });
    sesion.user = { id: 'u1' };
    abrir();
    await screen.findByRole('link', { name: 'share.goToApp' });
    expect(entrar()).not.toBeInTheDocument();
    expect(crearCuenta()).not.toBeInTheDocument();
    expect(rutaDeLaEntradaPorEnlace()).toBeNull();
  });

  it('L7: mientras se sabe si hay sesión, ninguno; tras el tope, los dos', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      sesion.loading = true;
      abrir();
      await screen.findByRole('heading', {
        level: 1,
        name: 'share.open.title',
      });
      expect(entrar()).not.toBeInTheDocument();
      act(() => vi.advanceTimersByTime(2900));
      expect(entrar()).not.toBeInTheDocument();
      act(() => vi.advanceTimersByTime(200));
      expect(entrar()).toBeInTheDocument();
      expect(crearCuenta()).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('L8: GONE y sin sesión, los dos', async () => {
    casos.ver.mockResolvedValue({ estado: 'GONE', imagenes: null });
    abrir();
    await screen.findByRole('heading', {
      level: 1,
      name: 'share.generic.title',
    });
    expect(entrar()).toBeInTheDocument();
    expect(crearCuenta()).toBeInTheDocument();
  });

  it('L9: con pantalla que abrir, solo «Ver en Comeback Golf»', async () => {
    casos.ver.mockResolvedValue(ficha({ rutaParaAbrir: '/competitions/c1' }));
    abrir();
    await screen.findByRole('link', { name: 'share.open.inApp' });
    expect(entrar()).not.toBeInTheDocument();
    expect(crearCuenta()).not.toBeInTheDocument();
  });

  describe('«Abrir en la app»', () => {
    const abrirEnLaApp = () =>
      screen.queryByRole('link', { name: 'inviteLink.openInApp' });

    it('B2: en el iPhone, a la misma página en app.comebackgolf.com, lo último', async () => {
      tiendas.ios = true;
      casos.ver.mockResolvedValue(ficha({ rutaParaAbrir: '/competitions/c1' }));
      abrir();
      const ver = await screen.findByRole('link', { name: 'share.open.inApp' });
      const enlace = abrirEnLaApp();
      expect(enlace).toHaveAttribute(
        'href',
        `https://app.comebackgolf.com/c/${TOKEN}`,
      );
      // Tras todo lo demás: si aparece tarde (Android), no empuja nada
      expect(
        ver.compareDocumentPosition(enlace) &
          globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('B2: sin sesión, tras la App Store, «Iniciar sesión» y «Crear cuenta»', async () => {
      tiendas.ios = true;
      abrir();
      await screen.findByRole('heading', {
        level: 1,
        name: 'share.open.title',
      });
      const enlace = abrirEnLaApp();
      for (const antes of [
        screen.getByRole('link', { name: 'appStore.badgeAlt' }),
        crearCuenta(),
      ])
        expect(
          antes.compareDocumentPosition(enlace) &
            globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
    });

    it('B2: también sin sesión y con la App Store', async () => {
      tiendas.ios = true;
      abrir();
      await screen.findByRole('heading', {
        level: 1,
        name: 'share.open.title',
      });
      expect(abrirEnLaApp()).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'appStore.badgeAlt' }),
      ).toBeInTheDocument();
    });

    it('B1: dentro de la app del iPhone, no', async () => {
      tiendas.ios = true;
      tiendas.app = true;
      abrir();
      await screen.findByRole('heading', {
        level: 1,
        name: 'share.open.title',
      });
      expect(abrirEnLaApp()).not.toBeInTheDocument();
    });

    it('B9: si ya no existe, no (no hay nada que abrir)', async () => {
      tiendas.ios = true;
      casos.ver.mockResolvedValue({ estado: 'GONE', imagenes: null });
      abrir();
      await screen.findByRole('heading', {
        level: 1,
        name: 'share.generic.title',
      });
      expect(abrirEnLaApp()).not.toBeInTheDocument();
    });

    it('B9: sin red, no', async () => {
      tiendas.ios = true;
      casos.ver.mockRejectedValueOnce(new CompartidoError('OFFLINE'));
      abrir();
      await screen.findByRole('alert');
      expect(abrirEnLaApp()).not.toBeInTheDocument();
    });

    it('B8: fuera del iPhone (ordenador), no', async () => {
      abrir();
      await screen.findByRole('heading', {
        level: 1,
        name: 'share.open.title',
      });
      expect(abrirEnLaApp()).not.toBeInTheDocument();
    });
  });

  describe('«Ver en Comeback Golf» abre lo compartido (P1-P6)', () => {
    it('P1: la clasificación de una partida rápida, con su pestaña', async () => {
      casos.ver.mockResolvedValue(
        ficha({
          tipo: 'STANDINGS',
          alcance: 'QUICK_MATCH',
          rutaParaAbrir: '/quick-matches/q1/shared',
        }),
      );
      abrir();
      fireEvent.click(
        await screen.findByRole('link', { name: 'share.open.inApp' }),
      );
      expect(await screen.findByTestId('donde')).toHaveTextContent(
        '/quick-matches/q1/shared',
      );
      expect(screen.getByTestId('pestana-pedida')).toHaveTextContent(
        'classification',
      );
    });

    it('P2: la tarjeta, con la suya', async () => {
      casos.ver.mockResolvedValue(
        ficha({
          tipo: 'SCORECARD',
          alcance: 'QUICK_MATCH',
          rutaParaAbrir: '/quick-matches/q1/shared',
        }),
      );
      abrir();
      fireEvent.click(
        await screen.findByRole('link', { name: 'share.open.inApp' }),
      );
      expect(await screen.findByTestId('pestana-pedida')).toHaveTextContent(
        'scorecard',
      );
    });

    it('P6: un torneo, sin pestaña', async () => {
      casos.ver.mockResolvedValue(ficha({ rutaParaAbrir: '/competitions/c1' }));
      abrir();
      fireEvent.click(
        await screen.findByRole('link', { name: 'share.open.inApp' }),
      );
      expect(await screen.findByTestId('donde')).toHaveTextContent(
        '/competitions/c1',
      );
      expect(screen.getByTestId('pestana-pedida')).toHaveTextContent('');
    });
  });

  it('la general de un torneo abre su clasificación tal cual, y volver lleva a su ficha', async () => {
    const ruta =
      '/competitions/0b5a6c1e-2d3f-4a5b-8c7d-9e0f1a2b3c4d/leaderboard';
    casos.ver.mockResolvedValue(
      ficha({ tipo: 'STANDINGS', alcance: 'OVERALL', rutaParaAbrir: ruta }),
    );
    abrir();
    const enlace = await screen.findByRole('link', {
      name: 'share.open.inApp',
    });
    expect(enlace).toHaveAttribute('href', ruta);
    fireEvent.click(enlace);
    expect(await screen.findByTestId('donde')).toHaveTextContent(ruta);
    // El `from` y la pestaña de donde aterriza (el login tiene otro «desde», no pintado aquí)
    const donde = screen.getByTestId('donde');
    expect(within(donde).getByTestId('desde')).toHaveTextContent('detail');
    expect(within(donde).getByTestId('pestana-pedida')).toHaveTextContent('');
  });
});
