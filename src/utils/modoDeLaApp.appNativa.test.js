import { describe, it, expect, afterEach } from 'vitest';
import { cabeceraDelModoDeLaApp } from './modoDeLaApp';

// Sin simular la deteccion: el caso 9 es que la app de las tiendas, por su marca
// en el userAgent, se presente al backend como aplicacion instalada. Asi la app y
// Chrome del mismo movil son dos dispositivos, cada uno con sus cookies.
const UA_ORIGINAL = navigator.userAgent;

function setUserAgent(value) {
  Object.defineProperty(window.navigator, 'userAgent', {
    value,
    configurable: true,
  });
}

describe('cabeceraDelModoDeLaApp con la app de las tiendas', () => {
  afterEach(() => setUserAgent(UA_ORIGINAL));

  it('caso 9: la app de Android manda X-App-Mode: standalone', () => {
    setUserAgent(
      'Mozilla/5.0 (Linux; Android 16; Pixel 9 Build/BP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 ComebackGolfApp',
    );

    expect(cabeceraDelModoDeLaApp()).toEqual({ 'X-App-Mode': 'standalone' });
  });

  it('caso 9: el mismo WebView sin la marca no manda nada', () => {
    setUserAgent(
      'Mozilla/5.0 (Linux; Android 16; Pixel 9 Build/BP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36',
    );

    expect(cabeceraDelModoDeLaApp()).toEqual({});
  });
});
