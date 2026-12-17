import { afterEach, describe, it, expect, vi } from 'vitest';
import { compartirLoCompartido } from './compartirEnlace';
import { ESPERA_MAXIMA_MS, pluginDeCompartir } from './compartirDelMovil';

/**
 * Compartir lo compartido DENTRO de la app de las tiendas (app 1.3, ADR-020): su
 * plugin `CompartirDelMovil` abre la hoja nativa con SOLO el mensaje y el enlace
 * (decidido el 17 dic 2026: la imagen la pone WhatsApp con la vista previa). El
 * plugin acepta `imagen` opcional: sin ella, nada cambia en la app.
 *
 *   #   | situación                                     | qué hace
 *   ----|-----------------------------------------------|------------------------------------
 *   S10 | en la app, con el plugin                      | comparte({mensaje, url}), sin imagen;
 *       |                                               | ni navigator.share ni WhatsApp Web
 *   S11 | contesta compartido / cancelado               | eso
 *   S11 | contesta otra cosa, nada, o rechaza           | 'fallo'
 *   S12 | app vieja (sin plugin), o el plugin fuera de  | lo del navegador (texto y enlace)
 *       | la app (un `Capacitor` en otra web)           |
 *   S15 | el plugin no contesta en ESPERA_MAXIMA_MS     | 'fallo' (la pantalla da el enlace)
 */
const URL = 'https://www.comebackgolf.com/c/AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';
const MENSAJE = 'Tarjeta de Ana en Copa, en Comeback Golf:';
const EN_LA_APP =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 ComebackGolfApp';
const EN_CHROME =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';

const conLaApp = (comparte, ua = EN_LA_APP) => {
  vi.stubGlobal('navigator', { userAgent: ua });
  vi.stubGlobal('Capacitor', {
    Plugins: comparte ? { CompartirDelMovil: { comparte } } : {},
  });
};
const navConHoja = () => ({
  canShare: vi.fn(() => true),
  share: vi.fn().mockResolvedValue(undefined),
});
const movil = () => ({ matchMedia: () => ({ matches: true }), open: vi.fn() });

describe('compartir dentro de la app', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('S10: con el plugin, solo el mensaje y el enlace', async () => {
    const comparte = vi.fn().mockResolvedValue({ resultado: 'compartido' });
    conLaApp(comparte);
    const nav = navConHoja();
    const ventana = movil();
    await expect(
      compartirLoCompartido({ mensaje: MENSAJE, url: URL, nav, ventana }),
    ).resolves.toBe('compartido');
    expect(comparte).toHaveBeenCalledTimes(1);
    expect(comparte).toHaveBeenCalledWith({ mensaje: MENSAJE, url: URL });
    expect(nav.share).not.toHaveBeenCalled();
    expect(ventana.open).not.toHaveBeenCalled();
  });

  it('S11: lo que contesta, si es compartido o cancelado', async () => {
    for (const resultado of ['compartido', 'cancelado']) {
      conLaApp(vi.fn().mockResolvedValue({ resultado }));
      await expect(
        compartirLoCompartido({ mensaje: MENSAJE, url: URL }),
      ).resolves.toBe(resultado);
    }
  });

  it('S11: otra respuesta, ninguna o un rechazo: fallo', async () => {
    for (const comparte of [
      vi.fn().mockResolvedValue({ resultado: 'whatsapp' }),
      vi.fn().mockResolvedValue(undefined),
      vi.fn().mockResolvedValue({}),
      vi.fn().mockRejectedValue(new Error('fallo')),
      vi.fn(() => {
        throw new Error('síncrono');
      }),
    ]) {
      conLaApp(comparte);
      await expect(
        compartirLoCompartido({ mensaje: MENSAJE, url: URL }),
      ).resolves.toBe('fallo');
    }
  });

  it('S15: si el plugin no contesta a tiempo, fallo (y se ofrece el enlace)', async () => {
    vi.useFakeTimers();
    try {
      conLaApp(vi.fn(() => new Promise(() => {})));
      let como = null;
      compartirLoCompartido({ mensaje: MENSAJE, url: URL }).then((r) => {
        como = r;
      });
      await vi.advanceTimersByTimeAsync(ESPERA_MAXIMA_MS - 1);
      expect(como).toBeNull();
      await vi.advanceTimersByTimeAsync(1);
      expect(como).toBe('fallo');
    } finally {
      vi.useRealTimers();
    }
  });

  it('S15: la espera es de un minuto (el iPhone cierra su hoja a los 55 s)', () => {
    expect(ESPERA_MAXIMA_MS).toBe(60_000);
  });

  it('S12: app vieja, sin el plugin: lo del navegador, texto y enlace', async () => {
    conLaApp(null);
    const nav = navConHoja();
    await compartirLoCompartido({
      mensaje: MENSAJE,
      url: URL,
      nav,
      ventana: movil(),
    });
    expect(nav.share).toHaveBeenCalledWith({ text: MENSAJE, url: URL });
    expect(pluginDeCompartir()).toBeNull();
  });

  it('S12: el plugin fuera de la app (otra web con un Capacitor) no se usa', async () => {
    const comparte = vi.fn();
    conLaApp(comparte, EN_CHROME);
    const nav = navConHoja();
    await compartirLoCompartido({
      mensaje: MENSAJE,
      url: URL,
      nav,
      ventana: movil(),
    });
    expect(comparte).not.toHaveBeenCalled();
    expect(nav.share).toHaveBeenCalledTimes(1);
    expect(pluginDeCompartir()).toBeNull();
  });

  it('S12: un plugin sin `comparte` no cuenta', () => {
    vi.stubGlobal('navigator', { userAgent: EN_LA_APP });
    vi.stubGlobal('Capacitor', { Plugins: { CompartirDelMovil: {} } });
    expect(pluginDeCompartir()).toBeNull();
    conLaApp(vi.fn());
    expect(pluginDeCompartir()).not.toBeNull();
  });
});
