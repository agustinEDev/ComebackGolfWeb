import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * La cabecera de las páginas públicas según la sesión (2 dic 2026: los textos
 * legales, abiertos desde Ajustes en la app, salían con «Registrarse» y
 * «Entrar»).
 *
 *   #   la sesión compartida | guardado | qué cabecera          | ¿pregunta?
 *   ----|----------------------|----------|-----------------------|-----------
 *   S1  resuelta, con user   | sí       | la de la app, ya      | no
 *   S2  sin resolver         | nada     | la pública            | no (anónimo)
 *   S3  sin resolver         | sí       | pública mientras; la  | sí, UNA vez,
 *       |                    |          | de la app al anotarse | sin interceptor
 *   S4  sin resolver         | sí, pero | la pública            | no: la página
 *       |                    | preguntar=false              | ya pregunta
 *   S5  resuelta, sin user   | sí       | la pública            | no
 *   S6  sin resolver         | sí; dice | la pública            | sí; no borra
 *       |                    | que no   |                       | nada
 *   S7  `localStorage` lanza | —        | la pública            | no
 *   S8  las páginas públicas que llevaban la pública usan esta
 */
const estadoDeLaSesion = vi.hoisted(() => vi.fn());
vi.mock('../../services/sesionEnPaginaPublica', () => ({
  estadoDeLaSesion: (...a) => estadoDeLaSesion(...a),
}));
vi.mock('./Header', () => ({
  default: ({ soloMonograma }) => (
    <header
      data-testid="cabecera-publica"
      data-solo-monograma={String(soloMonograma)}
    />
  ),
}));
vi.mock('./HeaderAuth', () => ({
  default: ({ user }) => (
    <header data-testid="cabecera-de-la-app" data-usuario={user.id} />
  ),
}));

const { anotaLaSesion, reiniciaLaSesionCompartida, olvidaLaSesion } =
  await import('../../services/sesionCompartida');
const { default: CabeceraDePaginaPublica } =
  await import('./CabeceraDePaginaPublica');

const USUARIO = { id: 'u-1', first_name: 'Ana', last_name: 'Alba' };

const conGuardado = (valor) => {
  const almacen = new Map(valor ? [['user', valor]] : []);
  vi.stubGlobal('localStorage', {
    getItem: (k) => almacen.get(k) ?? null,
    setItem: (k, v) => almacen.set(k, String(v)),
    removeItem: (k) => almacen.delete(k),
    clear: () => almacen.clear(),
  });
};

describe('CabeceraDePaginaPublica', () => {
  beforeEach(() => {
    reiniciaLaSesionCompartida();
    estadoDeLaSesion.mockReset();
    estadoDeLaSesion.mockResolvedValue('no-sabida');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    reiniciaLaSesionCompartida();
  });

  it('S1: con la sesión ya resuelta, la de la app desde el primer pintado, sin preguntar', () => {
    conGuardado('{"id":"u-1"}');
    anotaLaSesion(USUARIO);

    render(<CabeceraDePaginaPublica />);

    expect(screen.getByTestId('cabecera-de-la-app')).toHaveAttribute(
      'data-usuario',
      'u-1',
    );
    expect(screen.queryByTestId('cabecera-publica')).not.toBeInTheDocument();
    expect(estadoDeLaSesion).not.toHaveBeenCalled();
  });

  it('S2: sin nada guardado, la pública y sin tocar la red', () => {
    conGuardado(null);

    render(<CabeceraDePaginaPublica soloMonograma />);

    expect(screen.getByTestId('cabecera-publica')).toHaveAttribute(
      'data-solo-monograma',
      'true',
    );
    expect(estadoDeLaSesion).not.toHaveBeenCalled();
  });

  it('S3: con algo guardado, la pública mientras se pregunta; la de la app al confirmarse', async () => {
    conGuardado('{"id":"u-1"}');
    let responder;
    estadoDeLaSesion.mockImplementation(
      () =>
        new Promise((r) => {
          responder = r;
        }),
    );

    render(<CabeceraDePaginaPublica />);

    expect(screen.getByTestId('cabecera-publica')).toBeInTheDocument();
    expect(estadoDeLaSesion).toHaveBeenCalledTimes(1);

    // Lo que hace `estadoDeLaSesion` al confirmarla: anotarla para todos
    await act(async () => {
      anotaLaSesion(USUARIO);
      responder('confirmada');
    });

    expect(screen.getByTestId('cabecera-de-la-app')).toBeInTheDocument();
    expect(screen.queryByTestId('cabecera-publica')).not.toBeInTheDocument();
    expect(estadoDeLaSesion).toHaveBeenCalledTimes(1);
  });

  it('S4: con `preguntar={false}`, no pregunta', () => {
    conGuardado('{"id":"u-1"}');

    render(<CabeceraDePaginaPublica preguntar={false} />);

    expect(screen.getByTestId('cabecera-publica')).toBeInTheDocument();
    expect(estadoDeLaSesion).not.toHaveBeenCalled();
  });

  it('S5: resuelta sin sesión, la pública y sin volver a preguntar', () => {
    conGuardado('{"id":"u-1"}');
    olvidaLaSesion();
    anotaLaSesion(null);

    render(<CabeceraDePaginaPublica />);

    expect(screen.getByTestId('cabecera-publica')).toBeInTheDocument();
    expect(estadoDeLaSesion).not.toHaveBeenCalled();
  });

  it('S6: si el backend dice que no, la pública, y no borra lo guardado', async () => {
    conGuardado('{"id":"u-1"}');
    estadoDeLaSesion.mockResolvedValue('muerta');

    render(<CabeceraDePaginaPublica />);
    await act(async () => {});

    expect(screen.getByTestId('cabecera-publica')).toBeInTheDocument();
    expect(globalThis.localStorage.getItem('user')).toBe('{"id":"u-1"}');
  });

  it('S7: si `localStorage` lanza, la pública y sin preguntar', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('bloqueado');
      },
    });

    render(<CabeceraDePaginaPublica />);

    expect(screen.getByTestId('cabecera-publica')).toBeInTheDocument();
    expect(estadoDeLaSesion).not.toHaveBeenCalled();
  });

  it.each([
    'src/pages/public/Privacy.jsx',
    'src/pages/public/Terms.jsx',
    'src/pages/public/Cookies.jsx',
    'src/pages/public/LegalNotice.jsx',
    'src/pages/public/Pricing.jsx',
    'src/pages/public/Contact.jsx',
    'src/pages/Landing.jsx',
  ])('S8: %s elige la cabecera según la sesión', (ruta) => {
    const fuente = readFileSync(resolve(process.cwd(), ruta), 'utf8');

    expect(fuente).toContain('<CabeceraDePaginaPublica');
    expect(fuente).not.toMatch(/<Header\b/);
  });
});
