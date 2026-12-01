import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { inicioSinSesion } from './standalone';

/**
 * A dónde se vuelve al cerrar sesión: la puerta de entrada de cada sitio.
 *
 *   S1  una pestaña del navegador        | `/`, la portada web
 *   S2  la app de las tiendas            | `/start`, la portada de las apps
 *   S3  la web instalada (Android)       | `/start`
 *   S4  la web instalada (iPhone)        | `/start`
 *
 * Dentro de las apps no se ve la portada web salvo pidiéndola («Qué es Comeback
 * Golf»): salir y aterrizar en ella, con su botón de crear cuenta, era como haber
 * salido de la app (Agustín, en el iPhone, 1 dic 2026).
 */
const conUserAgent = (ua) =>
  Object.defineProperty(navigator, 'userAgent', {
    value: ua,
    configurable: true,
  });
const conStandalone = (valor) =>
  Object.defineProperty(navigator, 'standalone', {
    value: valor,
    configurable: true,
  });
const conDisplayMode = (instalada) => {
  window.matchMedia = vi.fn(() => ({
    matches: instalada,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
};

describe('inicioSinSesion', () => {
  const uaOriginal = navigator.userAgent;
  const matchMediaOriginal = window.matchMedia;

  beforeEach(() => {
    conStandalone(undefined);
    conDisplayMode(false);
  });
  afterEach(() => {
    conUserAgent(uaOriginal);
    window.matchMedia = matchMediaOriginal;
  });

  it('S1: en una pestaña del navegador, a la portada web', () => {
    conUserAgent(
      'Mozilla/5.0 (Linux; Android 16; Pixel 9) Chrome/140.0 Mobile',
    );
    expect(inicioSinSesion()).toBe('/');
  });

  it('S2: en la app de las tiendas, a la portada de las apps', () => {
    conUserAgent(
      'Mozilla/5.0 (Linux; Android 16; Pixel 9; wv) Chrome/140.0 Mobile ComebackGolfApp',
    );
    expect(inicioSinSesion()).toBe('/start');
  });

  it('S3: en la web instalada en Android, a la portada de las apps', () => {
    conUserAgent(
      'Mozilla/5.0 (Linux; Android 16; Pixel 9) Chrome/140.0 Mobile',
    );
    conDisplayMode(true);
    expect(inicioSinSesion()).toBe('/start');
  });

  it('S4: en la web instalada en el iPhone, a la portada de las apps', () => {
    conUserAgent(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
    );
    conStandalone(true);
    expect(inicioSinSesion()).toBe('/start');
  });
});
