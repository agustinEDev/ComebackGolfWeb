import { describe, it, expect } from 'vitest';
import { scrubUrl } from './scrubUrl';
import { sentryScrubbing } from './sentryScrubbing';

/**
 * El token de un enlace de invitación (ADR-066) no sale hacia Sentry: ni en la
 * URL de la página (`/i/<token>`) ni en las llamadas a la API
 * (`/api/v1/invite-links/<token>/...`), ni en migas ni en eventos.
 *
 *   #   | texto                                               | queda
 *   ----|-----------------------------------------------------|-----------------------------
 *   S1  | /i/<token>                                          | /i/[REDACTED]
 *   S2  | https://www…/i/<token>?utm=wa                       | …/i/[REDACTED]?utm=wa
 *   S3  | /api/v1/invite-links/<token>/join                   | …/invite-links/[REDACTED]/join
 *   S4  | https://api…/api/v1/invite-links/<token>            | …/invite-links/[REDACTED]
 *   S5  | /api/v1/invite-links (crear, sin token)             | igual
 *   S6  | /icons/x.png, /images/x, /quick-matches/7/scoring   | igual
 *   S7  | la miga de un fetch y la URL de un evento           | sin el token
 */
const TOKEN = 'AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_';

describe('scrubUrl · enlaces de invitación', () => {
  it('S1: la página del enlace', () => {
    expect(scrubUrl(`/i/${TOKEN}`)).toBe('/i/[REDACTED]');
  });

  it('S2: absoluta y con búsqueda', () => {
    expect(scrubUrl(`https://www.comebackgolf.com/i/${TOKEN}?utm=wa`)).toBe(
      'https://www.comebackgolf.com/i/[REDACTED]?utm=wa',
    );
  });

  it.each([['/I/'], ['/%69/'], ['/%49/']])(
    'S8: %s<token>, que el router trata como /i/',
    (prefijo) => {
      expect(scrubUrl(`https://www.comebackgolf.com${prefijo}${TOKEN}`)).toBe(
        `https://www.comebackgolf.com${prefijo}[REDACTED]`,
      );
    },
  );

  it('S3: entrar con el enlace', () => {
    expect(scrubUrl(`/api/v1/invite-links/${TOKEN}/join`)).toBe(
      '/api/v1/invite-links/[REDACTED]/join',
    );
  });

  it('S4: la vista previa, absoluta', () => {
    expect(
      scrubUrl(`https://api.comebackgolf.com/api/v1/invite-links/${TOKEN}`),
    ).toBe('https://api.comebackgolf.com/api/v1/invite-links/[REDACTED]');
  });

  it.each([
    ['/api/v1/invite-links'],
    ['/icons/pwa-192x192.png'],
    ['/images/compartir/x.png'],
    ['/quick-matches/7/scoring'],
  ])('S5-S6: %s no cambia', (url) => {
    expect(scrubUrl(url)).toBe(url);
  });

  it('S7: ni en la miga de un fetch ni en la URL del evento', () => {
    const miga = sentryScrubbing.beforeBreadcrumb({
      category: 'fetch',
      data: { url: `/api/v1/invite-links/${TOKEN}/claim`, method: 'POST' },
    });
    expect(miga.data.url).toBe('/api/v1/invite-links/[REDACTED]/claim');
    const evento = sentryScrubbing.beforeSend({
      request: { url: `https://www.comebackgolf.com/i/${TOKEN}` },
      breadcrumbs: [
        { category: 'navigation', data: { from: '/', to: `/i/${TOKEN}` } },
      ],
    });
    expect(JSON.stringify(evento)).not.toContain(TOKEN);
    expect(evento.request.url).toBe(
      'https://www.comebackgolf.com/i/[REDACTED]',
    );
  });
});
