import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { StrictMode } from 'react';
import es from '../../i18n/locales/es/common.json';
import en from '../../i18n/locales/en/common.json';

/**
 * La página de «esta dirección no existe» (FE #544).
 *
 *   caso | sesión (confirmada por el backend) | botones
 *   -----|------------------------------------|-----------------------------
 *   N1   | con sesión                         | «Ir al panel» → /dashboard
 *   N2   | sin sesión                         | «Ir al inicio» → /, «Entrar» → /login
 *   N2b  | todavía preguntando                | ninguno, y sin redirigir
 *   N3   | textos en es y en, con las mismas claves
 *   N7   | con service worker: mientras pregunta por una versión nueva, «Buscando
 *        | la versión más reciente» (en el <h1>); sin versión nueva, el 404
 *   N8   | con versión nueva                  | sigue buscando: la recarga la hace el
 *        |                                    | `controllerchange` del registro; aquí
 *        |                                    | no se recarga (sin doble recarga)
 *   N9   | si no llega en el tope (15 s)      | el 404
 *   N10  | sin service worker                 | el 404 directo, sin preguntar
 *   N11  | la nueva se descarta (redundant)   | el 404
 *   N12  | al desmontar                       | quita su oyente del worker
 *   N13  | en StrictMode                      | una sola pregunta
 */
const version = vi.hoisted(() => ({ comprueba: vi.fn() }));
vi.mock('../../utils/versionNuevaDelServiceWorker', () => ({
  buscaVersionNueva: (...a) => version.comprueba(...a),
}));
const sesion = vi.hoisted(() => ({ valor: { user: null, loading: false } }));

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => sesion.valor }));

const busca = (bloque, clave) =>
  clave.split('.').reduce((nodo, parte) => nodo?.[parte], bloque);

vi.mock('react-i18next', async () => {
  const textos = (await import('../../i18n/locales/es/common.json')).default;
  return {
    useTranslation: () => ({
      t: (clave, porDefecto) =>
        busca(textos, clave) ??
        (typeof porDefecto === 'string' ? porDefecto : clave),
      i18n: { language: 'es' },
    }),
  };
});

const { default: NotFound } = await import('./NotFound');

const abrir = () =>
  render(
    <MemoryRouter initialEntries={['/esto-no-existe']}>
      <NotFound />
    </MemoryRouter>,
  );

describe('NotFound', () => {
  beforeEach(() => {
    sesion.valor = { user: null, loading: false };
  });

  it('N1: con sesión, un solo botón que lleva al panel', () => {
    sesion.valor = { user: { id: 'u-1' }, loading: false };
    abrir();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Esta página no existe' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir al panel' })).toHaveAttribute(
      'href',
      '/dashboard',
    );
    expect(screen.queryByRole('link', { name: 'Ir al inicio' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Entrar' })).toBeNull();
  });

  it('N2: sin sesión, al inicio o a entrar', () => {
    abrir();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Esta página no existe' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir al inicio' })).toHaveAttribute(
      'href',
      '/',
    );
    expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute(
      'href',
      '/login',
    );
    expect(screen.queryByRole('link', { name: 'Ir al panel' })).toBeNull();
  });

  // El hueco de la barra inferior lo publica App en `--alto-barra-inferior`
  // solo cuando la pinta: la página no lo deduce de la sesión (QA del 21 oct)
  // Y el aviso de instalar, que también flota abajo (revisor de las sobras del QA)
  const ALTO = [
    'min-h-[calc(100dvh-var(--alto-barra-inferior,0px)-var(--alto-aviso-instalar,0px))]',
    'md:min-h-[calc(100dvh-var(--alto-aviso-instalar,0px))]',
  ];

  it('N6: el fondo llena la pantalla menos el hueco que diga App (a 360 px la mitad de abajo salía blanca)', () => {
    abrir();

    const principal = screen.getByRole('main');
    // El color lo pinta la capa fija de la marca de agua, a pantalla completa:
    // un fondo en el contenedor la taparía (26 nov 2026)
    expect(principal).toHaveClass(
      ...ALTO,
      '[--fondo-de-agua:var(--color-gray-50)]',
    );
    expect(principal).not.toHaveClass('bg-gray-50');
    expect(principal).not.toHaveClass('min-h-[70vh]', 'min-h-dvh');
  });

  it('N6b: con sesión, el mismo alto: no lo decide el usuario sino la barra que pinta App', () => {
    sesion.valor = { user: { id: 'u-1' }, loading: false };
    abrir();

    const principal = screen.getByRole('main');
    expect(principal).toHaveClass(...ALTO);
    expect(principal).not.toHaveClass(
      'min-h-[calc(100dvh-4rem-env(safe-area-inset-bottom))]',
      'min-h-dvh',
    );
  });

  it('N2b: mientras se pregunta, el mensaje sin botones', () => {
    sesion.valor = { user: null, loading: true };
    abrir();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Esta página no existe' }),
    ).toBeInTheDocument();
    expect(screen.getByText(es.notFound.message)).toBeInTheDocument();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('N3: los textos existen en los dos idiomas', () => {
    const claves = [
      'title',
      'message',
      'goToDashboard',
      'goHome',
      'login',
      'checking',
    ];
    for (const idioma of [es, en]) {
      for (const clave of claves) {
        expect(typeof idioma.notFound?.[clave]).toBe('string');
      }
    }
    expect(Object.keys(en.notFound).sort()).toEqual(
      Object.keys(es.notFound).sort(),
    );
    expect(en.notFound.title).not.toBe(es.notFound.title);
  });

  describe('con una versión nueva en el service worker (17 dic 2026)', () => {
    const conServiceWorker = (controlador) =>
      vi.stubGlobal('navigator', {
        ...globalThis.navigator,
        serviceWorker: { controller: controlador },
      });
    const titulo404 = () =>
      screen.queryByRole('heading', {
        level: 1,
        name: 'Esta página no existe',
      });
    const buscando = () =>
      screen.queryByRole('heading', { level: 1, name: es.notFound.checking });
    const trabajador = () => {
      const oyentes = new Set();
      return {
        state: 'installing',
        addEventListener: vi.fn((_, fn) => oyentes.add(fn)),
        removeEventListener: vi.fn((_, fn) => oyentes.delete(fn)),
        pasaA(estado) {
          this.state = estado;
          oyentes.forEach((fn) => fn());
        },
        oyentes,
      };
    };
    const ubicacion = globalThis.location;
    let recarga;

    beforeEach(() => {
      version.comprueba.mockReset();
      recarga = vi.fn();
      Object.defineProperty(globalThis, 'location', {
        configurable: true,
        value: { ...ubicacion, reload: recarga },
      });
    });
    afterEach(() => {
      Object.defineProperty(globalThis, 'location', {
        configurable: true,
        value: ubicacion,
      });
      vi.unstubAllGlobals();
      vi.useRealTimers();
    });

    it('N7: mientras pregunta, «Buscando…» en el h1; sin versión nueva, el 404', async () => {
      conServiceWorker({});
      let responde;
      version.comprueba.mockReturnValue(
        new Promise((r) => {
          responde = r;
        }),
      );
      abrir();

      expect(buscando()).toBeInTheDocument();
      expect(titulo404()).toBeNull();
      await act(async () => responde(null));
      expect(titulo404()).toBeInTheDocument();
      expect(buscando()).toBeNull();
    });

    it('N8: con versión nueva, sigue buscando y no recarga desde aquí', async () => {
      conServiceWorker({});
      const nuevo = trabajador();
      version.comprueba.mockResolvedValue(nuevo);
      abrir();
      await act(async () => {});

      expect(buscando()).toBeInTheDocument();
      expect(titulo404()).toBeNull();
      act(() => nuevo.pasaA('activated'));
      // La recarga la hace el `controllerchange` del registro: no hay otra aquí
      expect(recarga).not.toHaveBeenCalled();
      expect(buscando()).toBeInTheDocument();
    });

    it('N9: si la recarga no llega en 15 s, el 404', async () => {
      vi.useFakeTimers();
      conServiceWorker({});
      version.comprueba.mockResolvedValue(trabajador());
      abrir();
      await act(async () => {});

      act(() => vi.advanceTimersByTime(14900));
      expect(titulo404()).toBeNull();
      act(() => vi.advanceTimersByTime(200));
      expect(titulo404()).toBeInTheDocument();
    });

    it('N10: sin service worker, el 404 directo y sin preguntar', () => {
      conServiceWorker(null);
      abrir();

      expect(titulo404()).toBeInTheDocument();
      expect(version.comprueba).not.toHaveBeenCalled();
    });

    it('N11: si la nueva se descarta, el 404', async () => {
      conServiceWorker({});
      const nuevo = trabajador();
      version.comprueba.mockResolvedValue(nuevo);
      abrir();
      await act(async () => {});

      act(() => nuevo.pasaA('redundant'));
      expect(titulo404()).toBeInTheDocument();
    });

    it('N12: al desmontar, quita su oyente del worker', async () => {
      conServiceWorker({});
      const nuevo = trabajador();
      version.comprueba.mockResolvedValue(nuevo);
      const { unmount } = abrir();
      await act(async () => {});
      expect(nuevo.oyentes.size).toBe(1);

      unmount();
      expect(nuevo.oyentes.size).toBe(0);
    });

    it('N13: en StrictMode, una sola pregunta', async () => {
      conServiceWorker({});
      version.comprueba.mockResolvedValue(null);
      render(
        <StrictMode>
          <MemoryRouter initialEntries={['/esto-no-existe']}>
            <NotFound />
          </MemoryRouter>
        </StrictMode>,
      );
      await act(async () => {});

      expect(version.comprueba).toHaveBeenCalledTimes(1);
      expect(titulo404()).toBeInTheDocument();
    });
  });
});
