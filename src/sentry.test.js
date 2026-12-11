/**
 * Las integraciones que se añaden a Sentry tras el arranque (FE #792).
 *
 * Decidido el 2 oct 2026: el widget de feedback de Sentry se quita. Ponía un
 * botón flotante en inglés («Report a Problem») en todas las pantallas, y la app
 * tiene su propio canal para reportar problemas. Su código se empaquetaba
 * aunque la variable estuviera a false.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sentry = vi.hoisted(() => ({
  addIntegration: vi.fn(),
  feedbackIntegration: vi.fn(() => ({ name: 'Feedback' })),
  replayIntegration: vi.fn(() => ({ name: 'Replay' })),
  reactRouterV7BrowserTracingIntegration: vi.fn(() => ({
    name: 'BrowserTracing',
  })),
}));

const navegaciones = vi.hoisted(() => ({ instrumentar: vi.fn() }));
vi.mock('./utils/navegacionesEnSentry', () => ({
  instrumentarRouterEnSentry: navegaciones.instrumentar,
}));

const vigilaReplay = vi.hoisted(() => ({ para: vi.fn() }));
vi.mock('./utils/replayFueraDeLosEnlaces', () => ({
  paraReplayEnLosEnlaces: vigilaReplay.para,
}));
const registro = vi.hoisted(() => ({ router: null }));
vi.mock('./utils/routerParaSentry', async (original) => ({
  ...(await original()),
  routerRegistrado: () =>
    registro.router ? { router: registro.router } : null,
}));

const cliente = vi.hoisted(() => ({ hay: true }));
vi.mock('@sentry/react', () => ({
  init: vi.fn(),
  getClient: () =>
    cliente.hay ? { addIntegration: sentry.addIntegration } : undefined,
  feedbackIntegration: sentry.feedbackIntegration,
  replayIntegration: sentry.replayIntegration,
  reactRouterV7BrowserTracingIntegration:
    sentry.reactRouterV7BrowserTracingIntegration,
}));

describe('sentry', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    cliente.hay = true;
    vi.stubEnv('VITE_SENTRY_DSN', 'https://clave@ejemplo.ingest.sentry.io/1');
    vi.spyOn(globalThis.console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('no añade el widget de feedback aunque la variable lo pida', async () => {
    vi.stubEnv('VITE_SENTRY_ENABLE_FEEDBACK', 'true');

    await import('./sentry');

    expect(sentry.feedbackIntegration).not.toHaveBeenCalled();
    const nombres = sentry.addIntegration.mock.calls.map(
      ([integracion]) => integracion.name,
    );
    expect(nombres).not.toContain('Feedback');
  });

  it('R1: en la página de un enlace de invitación, las trazas ya; Replay, al salir de ella', async () => {
    vi.useFakeTimers();
    try {
      window.history.replaceState(
        null,
        '',
        '/i/AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_',
      );
      await import('./sentry');
      const nombres = () =>
        sentry.addIntegration.mock.calls.map(([i]) => i.name);
      expect(nombres()).toContain('BrowserTracing');
      expect(nombres()).not.toContain('Replay');
      window.history.replaceState(null, '', '/competitions/7');
      vi.advanceTimersByTime(1000);
      expect(nombres()).toContain('Replay');
    } finally {
      window.history.replaceState(null, '', '/');
      vi.useRealTimers();
    }
  });

  it('R2: fuera de ella, Replay se añade ya', async () => {
    window.history.replaceState(null, '', '/dashboard');
    await import('./sentry');
    expect(sentry.addIntegration.mock.calls.map(([i]) => i.name)).toContain(
      'Replay',
    );
    window.history.replaceState(null, '', '/');
  });

  it('R3: con Replay añadido, vigila las navegaciones al enlace con el router de la app', async () => {
    registro.router = { subscribe: vi.fn() };
    window.history.replaceState(null, '', '/dashboard');
    await import('./sentry');
    expect(vigilaReplay.para).toHaveBeenCalledTimes(1);
    const [replay, router] = vigilaReplay.para.mock.calls[0];
    expect(replay.name).toBe('Replay');
    expect(router).toBe(registro.router);
    registro.router = null;
    window.history.replaceState(null, '', '/');
  });

  it('N8 (FE #647): con el seguimiento ya añadido, instrumenta el router de la aplicación', async () => {
    sentry.addIntegration.mockImplementation((integracion) => {
      // Lo que importa es el orden: el router, DESPUÉS de tener el seguimiento
      if (integracion.name === 'BrowserTracing')
        expect(navegaciones.instrumentar).not.toHaveBeenCalled();
    });

    await import('./sentry');

    expect(navegaciones.instrumentar).toHaveBeenCalledTimes(1);
    const nombres = sentry.addIntegration.mock.calls.map(
      ([integracion]) => integracion.name,
    );
    expect(nombres).toContain('BrowserTracing');
  });

  it('N9 (FE-07): sin cliente previo no inicia nada ni instrumenta: el cliente lo crea main.jsx', async () => {
    cliente.hay = false;
    const { init } = await import('@sentry/react');

    await import('./sentry');

    expect(init).not.toHaveBeenCalled();
    expect(navegaciones.instrumentar).not.toHaveBeenCalled();
    expect(sentry.addIntegration).not.toHaveBeenCalled();
  });

  it('N10: sin cliente no dice «Sentry Initialized»: avisa de que no añadió nada', async () => {
    cliente.hay = false;
    const aviso = vi
      .spyOn(globalThis.console, 'warn')
      .mockImplementation(() => {});

    await import('./sentry');

    expect(globalThis.console.log).not.toHaveBeenCalledWith(
      expect.stringContaining('Sentry Initialized'),
    );
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining('no client'));
  });

  it('sigue añadiendo las trazas y la grabación de las sesiones con error', async () => {
    await import('./sentry');

    const nombres = sentry.addIntegration.mock.calls.map(
      ([integracion]) => integracion.name,
    );
    expect(nombres).toEqual(['BrowserTracing', 'Replay']);
  });

  // R1 (25 oct 2026): en cualquier entorno, no solo en producción. Un entorno
  // de pruebas con la clave de Sentry y datos reales (el Kind con la copia de
  // PRO) grababa el texto tal cual
  it('R1: la grabación enmascara el texto y bloquea las imágenes fuera de producción', async () => {
    vi.stubEnv('VITE_SENTRY_ENVIRONMENT', 'development');

    await import('./sentry');

    expect(sentry.replayIntegration).toHaveBeenCalledWith(
      expect.objectContaining({ maskAllText: true, blockAllMedia: true }),
    );
  });

  // R2 (auditoría OWASP, 5 nov 2026): cada caducidad normal subía su grabación
  it('R2: la grabación no se sube por un aviso de caducidad normal, sí por los raros', async () => {
    vi.stubEnv('VITE_SENTRY_ENVIRONMENT', 'development');
    const { grabaSoloLoQueNoEsNormal } =
      await import('./utils/avisoDeCierreForzado');

    await import('./sentry');

    expect(sentry.replayIntegration).toHaveBeenCalledWith(
      expect.objectContaining({
        beforeErrorSampling: grabaSoloLoQueNoEsNormal,
      }),
    );
  });
});
