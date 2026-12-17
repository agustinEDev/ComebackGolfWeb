import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router';
import { violacionesDeAccesibilidad } from '../../pruebas/violacionesDeAccesibilidad';
import { CompartidoError } from '../../domain/value_objects/Compartido';

/**
 * La página de lo compartido por WhatsApp, `/c/:token` (ADR-068, casos C y E).
 *
 *   #   | situación                                   | qué se ve / qué pasa
 *   ----|---------------------------------------------|-----------------------------------------
 *   C1  | OK, sin sesión                              | logo grande, la imagen en los dos temas
 *       |                                             | (claro y oscuro), etiqueta · chip, «Ábrela
 *       |                                             | en Comeback Golf», quién y qué comparte,
 *       |                                             | App Store; sin «Ver en Comeback Golf»
 *   C2  | según el tipo                               | clasificación, tarjeta, estadísticas,
 *       |                                             | partido (alcance RYDER_MATCH)
 *   C3  | sin nombre de quien comparte                | «Te han compartido…»
 *   C4  | con sesión y ruta para abrir                | «Ver en Comeback Golf», a esa pantalla
 *   C5  | con sesión y sin ruta                       | sin el botón
 *   C6  | la sesión se resuelve tras la primera ficha | se vuelve a pedir (para su ruta)
 *   E1  | GONE                                        | la genérica, con las tiendas, sin imagen
 *   E2  | no existe (o el token no tiene la forma)    | la genérica
 *   E3  | sin red                                     | aviso de sin conexión y «Reintentar»,
 *       |                                             | que vuelve a pedirla
 *   E4  | otro fallo                                  | la genérica y «Reintentar»
 *   E5  | en Android, o dentro de la app              | sin la App Store
 *   E6  | Google Play sin publicar                    | sin su botón
 *   N1  | mientras la página está montada             | noindex y no-referrer en el head; al
 *       |                                             | salir, se quitan
 *   S1  | de /c/A a /c/B en la misma pestaña          | nada de A
 *   X1  | accesibilidad                               | axe sin nada en OK, genérica y sin red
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

const sesion = vi.hoisted(() => ({ user: null }));
vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: sesion.user, loading: false }),
}));
vi.mock('../../composition', () => ({}));

const casos = vi.hoisted(() => ({ ver: vi.fn() }));
vi.mock('../../composition/compartidos', () => ({
  verCompartidoUseCase: { execute: (...a) => casos.ver(...a) },
}));

const tiendas = vi.hoisted(() => ({ app: false, android: false }));
vi.mock('../../utils/standalone', async (importOriginal) => ({
  ...(await importOriginal()),
  esLaAppDeLasTiendas: () => tiendas.app,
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

const Donde = () => <span data-testid="donde">{useLocation().pathname}</span>;

const abrir = (ruta = `/c/${TOKEN}`) =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/c/:token" element={<SharePage />} />
        <Route path="*" element={<Donde />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  sesion.user = null;
  tiendas.app = false;
  tiendas.android = false;
  casos.ver.mockResolvedValue(ficha());
});

describe('SharePage', () => {
  it('C1: la imagen, quién la comparte y la App Store', async () => {
    abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });
    expect(casos.ver).toHaveBeenCalledWith(TOKEN);
    expect(screen.getAllByAltText('Comeback Golf').length).toBeGreaterThan(0);
    const imagenes = screen.getAllByAltText('Copa de Invierno');
    expect(imagenes.map((i) => i.getAttribute('src'))).toEqual([
      `https://api.test/api/v1/shares/${TOKEN}/image/v1/light.png`,
      `https://api.test/api/v1/shares/${TOKEN}/image/v1/dark.png`,
    ]);
    expect(imagenes.map((i) => i.className)).toEqual([
      expect.stringContaining('solo-claro'),
      expect.stringContaining('solo-oscuro'),
    ]);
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
  });

  it.each([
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

  it('C4: con sesión, «Ver en Comeback Golf» lleva a su pantalla', async () => {
    sesion.user = { id: 'u1' };
    casos.ver.mockResolvedValue(ficha({ rutaParaAbrir: '/competitions/c1' }));
    abrir();
    fireEvent.click(
      await screen.findByRole('link', { name: 'share.open.inApp' }),
    );
    expect(screen.getByTestId('donde')).toHaveTextContent('/competitions/c1');
  });

  it('C5: con sesión y sin ruta, sin el botón', async () => {
    sesion.user = { id: 'u1' };
    abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });
    expect(
      screen.queryByRole('link', { name: 'share.open.inApp' }),
    ).not.toBeInTheDocument();
  });

  it('C5b: una ruta sin sesión no da el botón', async () => {
    casos.ver.mockResolvedValue(ficha({ rutaParaAbrir: '/competitions/c1' }));
    abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });
    expect(
      screen.queryByRole('link', { name: 'share.open.inApp' }),
    ).not.toBeInTheDocument();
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

  it('E4: otro fallo, la genérica y «Reintentar»', async () => {
    casos.ver.mockRejectedValueOnce(new CompartidoError('UNKNOWN'));
    abrir();
    await screen.findByRole('heading', {
      level: 1,
      name: 'share.generic.title',
    });
    fireEvent.click(screen.getByRole('button', { name: 'share.retry' }));
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'share.open.title',
      }),
    ).toBeInTheDocument();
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

  it('E6: Google Play sin publicar, sin su botón', async () => {
    tiendas.android = true;
    abrir();
    await screen.findByRole('heading', { level: 1, name: 'share.open.title' });
    expect(
      screen.queryByRole('link', { name: 'inviteLink.googlePlay' }),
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
    await screen.findAllByAltText('Copa de Invierno');
    rerender(
      <MemoryRouter initialEntries={[`/c/${OTRO}`]} key="otro">
        <Routes>
          <Route path="/c/:token" element={<SharePage />} />
        </Routes>
        <Saltar />
      </MemoryRouter>,
    );
    await screen.findAllByAltText('Liga');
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
});
