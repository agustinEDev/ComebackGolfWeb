import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  guardaLaVueltaTrasEntrar,
  olvidaLaCuentaDeEstaPestana,
  vueltaTrasEntrar,
} from './vueltaTrasEntrar';
import { guardaLaEntradaPorEnlace } from './entradaPorEnlace';
import { guardaLaAnotacionEnCurso } from './anotacionEnCurso';
import { olvidaElAvisoDeLaVuelta } from './avisoDeVueltaALaAnotacion';

/**
 * La vuelta tras entrar, con un enlace de invitación de por medio (W7).
 *
 *   #   | qué hay                                         | a dónde
 *   ----|-------------------------------------------------|-------------------------
 *   L1  | solo la entrada por enlace pendiente            | /i/<token>
 *   L2  | `state.from` y la entrada pendiente             | from (es la de la que venía)
 *   L3  | la guardada por una redirección dura y la       | la guardada
 *       | entrada pendiente                               |
 *   L4  | la entrada pendiente, caducada                  | el panel
 *   L5  | una redirección dura DESDE /i/<token>           | se guarda (aunque sea
 *       | (sesión caducada al ver el enlace)              | pública) y se vuelve allí
 *   L6  | desde otra pública (la portada)                 | sigue sin guardarse
 *   L7  | la anotación en curso de esa cuenta y la        | la anotación (manda; iOS
 *       | entrada pendiente                               | cerró la app anotando)
 */
const A = 'AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_';

const en = (pathname) =>
  vi.stubGlobal('location', {
    ...globalThis.location,
    pathname,
    search: '',
    hash: '',
    origin: 'http://localhost:3000',
  });

describe('la vuelta tras entrar con un enlace de invitación', () => {
  beforeEach(() => {
    sessionStorage.clear();
    olvidaLaCuentaDeEstaPestana();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('L1: sin nada más, al enlace', () => {
    en('/login');
    guardaLaEntradaPorEnlace({ token: A });
    expect(vueltaTrasEntrar(undefined, { cuenta: 'u1' })).toBe(`/i/${A}`);
  });

  it('L2: la de la que venía manda', () => {
    en('/login');
    guardaLaEntradaPorEnlace({ token: A });
    expect(vueltaTrasEntrar({ pathname: '/profile' })).toBe('/profile');
  });

  it('L3: la guardada por una redirección dura manda', () => {
    en('/competitions/7');
    guardaLaVueltaTrasEntrar();
    en('/login');
    guardaLaEntradaPorEnlace({ token: A });
    expect(vueltaTrasEntrar(undefined)).toBe('/competitions/7');
  });

  it('L4: caducada, al panel', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000_000);
    en('/login');
    guardaLaEntradaPorEnlace({ token: A });
    vi.setSystemTime(1_000_000 + 30 * 60 * 1000);
    expect(vueltaTrasEntrar(undefined)).toBe('/dashboard');
  });

  it('L5: desde la página del enlace se guarda y se vuelve allí', () => {
    en(`/i/${A}`);
    guardaLaVueltaTrasEntrar();
    en('/login');
    expect(vueltaTrasEntrar(undefined)).toBe(`/i/${A}`);
  });

  it('L6: desde la portada sigue sin guardarse', () => {
    en('/');
    guardaLaVueltaTrasEntrar();
    en('/login');
    expect(vueltaTrasEntrar(undefined)).toBe('/dashboard');
  });

  it('L7: la anotación en curso manda sobre el enlace', () => {
    const datos = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k) => (datos.has(k) ? datos.get(k) : null),
      setItem: (k, v) => datos.set(k, String(v)),
      removeItem: (k) => datos.delete(k),
      clear: () => datos.clear(),
    });
    const anotacion =
      '/quick-matches/0b5a6c1e-2d3f-4a5b-8c7d-9e0f1a2b3c4d/scoring';
    guardaLaAnotacionEnCurso({
      cuenta: 'u1',
      pathname: anotacion,
      search: '',
      pestana: 'input',
      hoyo: 3,
      mapa: false,
    });
    olvidaElAvisoDeLaVuelta();
    en('/login');
    guardaLaEntradaPorEnlace({ token: A });
    expect(vueltaTrasEntrar(undefined, { cuenta: 'u1' })).toBe(anotacion);
  });
});
