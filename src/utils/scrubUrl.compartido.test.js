import { describe, it, expect } from 'vitest';
import { scrubUrl } from './scrubUrl';

/**
 * La referencia de un compartido por WhatsApp (ADR-069) no sale hacia Sentry: ni
 * en la página (`/c/<token>`) ni en las llamadas a la API (`/api/v1/shares/<ref>`
 * y su imagen).
 *
 *   #   | texto                                             | queda
 *   ----|---------------------------------------------------|-----------------------------
 *   C1  | /c/<token>, absoluta y con búsqueda               | /c/[REDACTED]
 *   C2  | /C/, /%63/, /%43/ (la misma página para el router) | tapada
 *   C3  | /api/v1/shares/<ref> y su imagen                  | …/shares/[REDACTED]/…
 *   C4  | POST /api/v1/shares (crear, sin referencia)       | igual
 *   C5  | /c/ que no lleva una referencia (de terceros)     | igual
 */
const TOKEN = 'AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';

describe('scrubUrl · compartidos', () => {
  it('C1: la página del compartido', () => {
    expect(scrubUrl(`/c/${TOKEN}`)).toBe('/c/[REDACTED]');
    expect(scrubUrl(`https://www.comebackgolf.com/c/${TOKEN}?utm=wa`)).toBe(
      'https://www.comebackgolf.com/c/[REDACTED]?utm=wa',
    );
  });

  it.each([['/C/'], ['/%63/'], ['/%43/']])('C2: %s<token>', (prefijo) => {
    expect(scrubUrl(`${prefijo}${TOKEN}`)).toBe(`${prefijo}[REDACTED]`);
  });

  it('C3: la ficha y la imagen en la API', () => {
    expect(
      scrubUrl(`https://api.comebackgolf.com/api/v1/shares/${TOKEN}`),
    ).toBe('https://api.comebackgolf.com/api/v1/shares/[REDACTED]');
    expect(scrubUrl(`/api/v1/shares/${TOKEN}/image/v1/dark.png`)).toBe(
      '/api/v1/shares/[REDACTED]/image/v1/dark.png',
    );
  });

  it.each([['/api/v1/shares'], ['/competitions/7'], ['/cookies']])(
    'C4: %s no cambia',
    (url) => {
      expect(scrubUrl(url)).toBe(url);
    },
  );
});

describe('scrubUrl · /c/ de terceros', () => {
  it.each([
    ['https://otro.sitio/c/category/42'],
    ['/c/abc'],
    ['https://cdn.test/c/assets/app.js'],
  ])('C5: %s no cambia', (url) => {
    expect(scrubUrl(url)).toBe(url);
  });
});

describe('scrubUrl · /c/ con la referencia codificada', () => {
  // La misma referencia con «-» y «_» escritos como %2D y %5F: 32 elementos igual
  const CODIFICADA = TOKEN.replaceAll('-', '%2D').replaceAll('_', '%5F');

  it('C6: también se tapa', () => {
    expect(scrubUrl(`https://www.comebackgolf.com/c/${CODIFICADA}?x=1`)).toBe(
      'https://www.comebackgolf.com/c/[REDACTED]?x=1',
    );
  });

  it.each([[`/c/${CODIFICADA}x`], ['/c/%2D%2D'], ['/c/abc']])(
    'C6: %s no es una referencia y no cambia',
    (url) => {
      expect(scrubUrl(url)).toBe(url);
    },
  );
});
