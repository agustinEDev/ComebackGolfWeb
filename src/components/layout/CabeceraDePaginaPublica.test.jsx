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
 *
 * Revisión de la PR #121:
 *
 *   S9   montar otra vez en la misma carga tras un «no» | no vuelve a preguntar
 *   S10  con una consulta de la sesión ya en camino     | no abre otra: espera
 *   S11  el dispositivo está revocado                   | limpia lo de la
 *        |                                              | cuenta y Sentry; con
 *        |                                              | la sesión caducada, no
 *   S12  `soloMonograma` llega a las DOS cabeceras: con sesión, la de la app
 *        tampoco repite el logo de la portada (uno por vista)
 */
const estadoDeLaSesion = vi.hoisted(() => vi.fn());
vi.mock('../../services/sesionEnPaginaPublica', () => ({
  ESTADO_DE_LA_SESION: {
    CONFIRMADA: 'confirmada',
    MUERTA: 'muerta',
    REVOCADA: 'revocada',
    NO_SABIDA: 'no-sabida',
  },
  estadoDeLaSesion: (...a) => estadoDeLaSesion(...a),
}));
// Para S10: si hay una consulta en camino lo decide la prueba
const enVuelo = vi.hoisted(() => ({ ahora: false }));
vi.mock('../../services/sesionCompartida', async (original) => ({
  ...(await original()),
  hayUnaConsultaEnVuelo: () => enVuelo.ahora,
}));
const clearUserContext = vi.hoisted(() => vi.fn());
vi.mock('../../utils/sentryHelpers', () => ({
  clearUserContext: () => clearUserContext(),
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
  default: ({ user, soloMonograma }) => (
    <header
      data-testid="cabecera-de-la-app"
      data-usuario={user.id}
      data-solo-monograma={String(soloMonograma)}
    />
  ),
}));

const { anotaLaSesion, reiniciaLaSesionCompartida, olvidaLaSesion } =
  await import('../../services/sesionCompartida');
const { default: CabeceraDePaginaPublica } =
  await import('./CabeceraDePaginaPublica');
const { olvidaLaPreguntaDeEstaCarga } =
  await import('../../hooks/useSesionEnPaginaPublica');
const { default: AuthContext } = await import('../../contexts/AuthContext.jsx');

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
    olvidaLaPreguntaDeEstaCarga();
    enVuelo.ahora = false;
    clearUserContext.mockReset();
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

  it('S9: tras un «no», montar otra vez en la misma carga no vuelve a preguntar', async () => {
    conGuardado('{"id":"u-1"}');
    estadoDeLaSesion.mockResolvedValue('muerta');

    const primera = render(<CabeceraDePaginaPublica />);
    await act(async () => {});
    primera.unmount();
    render(<CabeceraDePaginaPublica />);
    await act(async () => {});

    expect(estadoDeLaSesion).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('cabecera-publica')).toBeInTheDocument();
  });

  it('S9b: dos a la vez en la misma carga comparten la pregunta', async () => {
    conGuardado('{"id":"u-1"}');

    render(
      <>
        <CabeceraDePaginaPublica />
        <CabeceraDePaginaPublica />
      </>,
    );
    await act(async () => {});

    expect(estadoDeLaSesion).toHaveBeenCalledTimes(1);
  });

  it('S10: con una consulta de la sesión ya en camino, no abre otra', async () => {
    conGuardado('{"id":"u-1"}');
    enVuelo.ahora = true;

    render(<CabeceraDePaginaPublica />);
    await act(async () => {});

    expect(estadoDeLaSesion).not.toHaveBeenCalled();
    // Y cuando esa contesta, la suscripción repinta
    await act(async () => {
      anotaLaSesion(USUARIO);
    });
    expect(screen.getByTestId('cabecera-de-la-app')).toBeInTheDocument();
  });

  it.each([
    ['revocada', 1],
    ['muerta', 0],
    ['no-sabida', 0],
  ])(
    'S11: si responde «%s», limpia lo de la cuenta %i veces',
    async (respuesta, veces) => {
      conGuardado('{"id":"u-1"}');
      estadoDeLaSesion.mockResolvedValue(respuesta);
      const clearAuth = vi.fn();

      render(
        <AuthContext.Provider value={{ clearAuth }}>
          <CabeceraDePaginaPublica />
        </AuthContext.Provider>,
      );
      await act(async () => {});

      expect(clearAuth).toHaveBeenCalledTimes(veces);
      expect(clearUserContext).toHaveBeenCalledTimes(veces);
    },
  );

  it.each([
    [true, 'con sesión'],
    [false, 'sin sesión'],
  ])('S12: `soloMonograma` llega a la cabecera (%s · %s)', (conSesion) => {
    conGuardado(conSesion ? '{"id":"u-1"}' : null);
    if (conSesion) anotaLaSesion(USUARIO);

    render(<CabeceraDePaginaPublica soloMonograma />);

    const cabecera = screen.getByTestId(
      conSesion ? 'cabecera-de-la-app' : 'cabecera-publica',
    );
    expect(cabecera).toHaveAttribute('data-solo-monograma', 'true');
  });
});
