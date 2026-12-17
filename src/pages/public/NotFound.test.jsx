import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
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
 *        | la versión más reciente»; sin versión nueva, el 404
 *   N8   | con versión nueva (recargando)     | sigue el texto neutro, sin 404
 *   N9   | si la pregunta tarda más del tope  | el 404
 *   N10  | sin service worker                 | el 404 directo, sin preguntar
 */
const version = vi.hoisted(() => ({ comprueba: vi.fn() }));
vi.mock('../../utils/versionNuevaDelServiceWorker', () => ({
  recargaSiHayVersionNueva: (...a) => version.comprueba(...a),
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
    const titulo = () =>
      screen.queryByRole('heading', {
        level: 1,
        name: 'Esta página no existe',
      });

    beforeEach(() => {
      version.comprueba.mockReset();
    });
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    });

    it('N7: mientras pregunta, el texto neutro; sin versión nueva, el 404', async () => {
      conServiceWorker({});
      let responde;
      version.comprueba.mockReturnValue(
        new Promise((r) => {
          responde = r;
        }),
      );
      abrir();

      expect(screen.getByText(es.notFound.checking)).toBeInTheDocument();
      expect(titulo()).toBeNull();
      await act(async () => responde(false));
      expect(titulo()).toBeInTheDocument();
      expect(version.comprueba).toHaveBeenCalledTimes(1);
    });

    it('N8: con versión nueva (recargando), sigue el texto neutro', async () => {
      conServiceWorker({});
      version.comprueba.mockResolvedValue(true);
      abrir();
      await act(async () => {});

      expect(screen.getByText(es.notFound.checking)).toBeInTheDocument();
      expect(titulo()).toBeNull();
    });

    it('N9: si la pregunta tarda más del tope, el 404', async () => {
      vi.useFakeTimers();
      conServiceWorker({});
      version.comprueba.mockReturnValue(new Promise(() => {}));
      abrir();

      act(() => vi.advanceTimersByTime(3900));
      expect(titulo()).toBeNull();
      act(() => vi.advanceTimersByTime(200));
      expect(titulo()).toBeInTheDocument();
    });

    it('N10: sin service worker, el 404 directo y sin preguntar', () => {
      conServiceWorker(null);
      abrir();

      expect(titulo()).toBeInTheDocument();
      expect(version.comprueba).not.toHaveBeenCalled();
    });
  });
});
