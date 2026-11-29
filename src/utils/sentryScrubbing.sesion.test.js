import { describe, it, expect } from 'vitest';
import { sentryScrubbing } from './sentryScrubbing';

/**
 * Las sesiones de Sentry, sin quién juega (auditoría v2, 29 nov 2026, decidido por
 * Agustín). Sentry manda una sesión en cada visita, con o sin errores, para medir
 * cuántas acaban sin errores. Por defecto lleva el id de la cuenta (`did`, de
 * `setUser`) y el navegador (`userAgent`); la política de privacidad solo cuenta
 * Sentry para los errores. Se quitan antes de enviarla: el % de sesiones sin errores
 * se sigue midiendo, el de usuarios no.
 *
 * | Caso | Sesión                                   | Se envía                         |
 * |------|------------------------------------------|----------------------------------|
 * | Q1   | con `did` y `userAgent`                  | sin los dos, el resto igual      |
 * | Q2   | sin ninguno de los dos                   | igual                            |
 * | Q3   | agregada (`aggregates`, sin `did`)       | igual, sin `attrs.user_agent`    |
 */
describe('sentryScrubbing.beforeSendSession', () => {
  it('Q1: quita el id de la cuenta y el navegador, y deja lo demás', () => {
    const sesion = {
      sid: 'abc',
      status: 'ok',
      errors: 0,
      did: 'b1f0c1d2-0000-4000-8000-000000000000',
      userAgent: 'Mozilla/5.0 (iPhone)',
      release: 'comebackgolf-web@2.96.2',
      environment: 'production',
    };

    sentryScrubbing.beforeSendSession(sesion);

    expect(sesion.did).toBeUndefined();
    expect(sesion.userAgent).toBeUndefined();
    expect(sesion).toMatchObject({
      sid: 'abc',
      status: 'ok',
      errors: 0,
      release: 'comebackgolf-web@2.96.2',
      environment: 'production',
    });
  });

  it('Q2: una sesión sin esos datos sale igual', () => {
    const sesion = { sid: 'abc', status: 'exited', errors: 1 };

    sentryScrubbing.beforeSendSession(sesion);

    expect(sesion).toEqual({ sid: 'abc', status: 'exited', errors: 1 });
  });

  it('Q3: en una agregada quita el navegador de sus atributos', () => {
    const sesion = {
      aggregates: [{ started: '2026-11-29T10:00:00Z', exited: 3 }],
      attrs: { release: 'r', environment: 'production', user_agent: 'Mozilla' },
    };

    sentryScrubbing.beforeSendSession(sesion);

    expect(sesion.attrs).toEqual({ release: 'r', environment: 'production' });
  });

  it('con el cliente real, la sesión que sale no lleva ni el id ni el navegador', async () => {
    const { BrowserClient, defaultStackParser } = await import('@sentry/react');
    const { makeSession } = await import('@sentry/core');
    const enviados = [];
    const cliente = new BrowserClient({
      dsn: 'https://clave@o0.ingest.sentry.io/0',
      integrations: [],
      release: 'comebackgolf-web@test',
      stackParser: defaultStackParser,
      transport: () => ({
        send: (sobre) => {
          enviados.push(sobre);
          return Promise.resolve({});
        },
        flush: () => Promise.resolve(true),
      }),
    });
    cliente.on('beforeSendSession', sentryScrubbing.beforeSendSession);

    cliente.sendSession(
      makeSession({
        user: { id: 'cuenta-123' },
        userAgent: 'Mozilla/5.0 (iPhone)',
      }),
    );

    const [, items] = enviados[0];
    const [, cuerpo] = items[0];
    expect(cuerpo.did).toBeUndefined();
    expect(cuerpo.attrs.user_agent).toBeUndefined();
    expect(cuerpo.attrs.release).toBe('comebackgolf-web@test');
  });
});
