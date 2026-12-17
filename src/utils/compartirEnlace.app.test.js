import { afterEach, describe, it, expect, vi } from 'vitest';
import { compartirImagen, seComparteLaImagen } from './compartirEnlace';
import {
  ESPERA_MAXIMA_MS,
  TOPE_DE_LA_IMAGEN,
  hayCompartirDeLaApp,
} from './compartirDelMovil';

/**
 * Compartir con imagen DENTRO de la app de las tiendas (app 1.3): su plugin
 * `CompartirDelMovil` abre la hoja nativa con la PNG. El WebView de Android no
 * tiene `navigator.share`, y el de iOS no siempre deja ficheros.
 *
 *   #   | situación                                     | qué hace
 *   ----|-----------------------------------------------|------------------------------------
 *   S10 | en la app, con el plugin y la imagen          | comparte({imagen: base64 sin
 *       |                                               | prefijo, mensaje, url}); ni
 *       |                                               | navigator.share ni WhatsApp Web
 *   S11 | contesta compartido / cancelado               | eso
 *   S11 | contesta otra cosa, nada, o rechaza           | 'fallo'
 *   S5  | imagen de más de 3 MB                         | el plugin, solo con texto y enlace
 *   S15 | el plugin no contesta en ESPERA_MAXIMA_MS     | 'fallo' (la pantalla da el enlace)
 *   S15b| la imagen se prepara después del tope         | 'fallo' y la hoja no se abre
 *   S12 | app vieja (sin plugin), o el plugin fuera de  | lo de hoy
 *       | la app (un `Capacitor` en otra web)           |
 *   S13 | sin imagen (no llegó o no hay)                | el plugin, solo con texto y enlace:
 *       |                                               | nunca bloqueado
 *   S14 | con el plugin, la imagen se espera (también   | seComparteLaImagen
 *       | en el WebView de Android, sin hoja propia)    |
 */
const URL = 'https://www.comebackgolf.com/c/AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';
const MENSAJE = 'Tarjeta de Ana en Copa, en Comeback Golf:';
// Una PNG de verdad no importa: el plugin comprueba la firma; aquí, los bytes
const BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xff, 0x00,
]);
const PNG = new globalThis.Blob([BYTES], { type: 'image/png' });
const EN_BASE64 = 'iVBORw0KGgr/AA==';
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
// Una hoja de la web que no se debe usar
const navConHoja = () => ({
  canShare: vi.fn(() => true),
  share: vi.fn().mockResolvedValue(undefined),
});
const movil = () => ({ matchMedia: () => ({ matches: true }), open: vi.fn() });

describe('compartir con imagen dentro de la app', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('S10: con el plugin, la PNG en base64 sin prefijo, el mensaje y el enlace', async () => {
    const comparte = vi.fn().mockResolvedValue({ resultado: 'compartido' });
    conLaApp(comparte);
    const nav = navConHoja();
    const ventana = movil();
    await expect(
      compartirImagen({
        imagen: PNG,
        mensaje: MENSAJE,
        url: URL,
        nav,
        ventana,
      }),
    ).resolves.toBe('compartido');
    expect(comparte).toHaveBeenCalledTimes(1);
    expect(comparte).toHaveBeenCalledWith({
      imagen: EN_BASE64,
      mensaje: MENSAJE,
      url: URL,
    });
    expect(nav.share).not.toHaveBeenCalled();
    expect(ventana.open).not.toHaveBeenCalled();
  });

  it('S10: una imagen más grande que un trozo de conversión llega entera', async () => {
    const comparte = vi.fn().mockResolvedValue({ resultado: 'compartido' });
    conLaApp(comparte);
    const grande = new Uint8Array(100_000).map((_, i) => i % 251);
    await compartirImagen({
      imagen: new globalThis.Blob([grande]),
      mensaje: MENSAJE,
      url: URL,
    });
    const [{ imagen }] = comparte.mock.calls[0];
    expect(
      globalThis.Buffer.from(imagen, 'base64').equals(
        globalThis.Buffer.from(grande),
      ),
    ).toBe(true);
  });

  it('S11: lo que contesta, si es compartido o cancelado', async () => {
    for (const resultado of ['compartido', 'cancelado']) {
      conLaApp(vi.fn().mockResolvedValue({ resultado }));
      await expect(
        compartirImagen({ imagen: PNG, mensaje: MENSAJE, url: URL }),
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
        compartirImagen({ imagen: PNG, mensaje: MENSAJE, url: URL }),
      ).resolves.toBe('fallo');
    }
  });

  it('S5: una imagen de más de 3 MB no se manda: solo el texto y el enlace', async () => {
    expect(TOPE_DE_LA_IMAGEN).toBe(3 * 1024 * 1024);
    const comparte = vi.fn().mockResolvedValue({ resultado: 'compartido' });
    conLaApp(comparte);
    const grande = { size: TOPE_DE_LA_IMAGEN + 1, arrayBuffer: vi.fn() };
    await expect(
      compartirImagen({ imagen: grande, mensaje: MENSAJE, url: URL }),
    ).resolves.toBe('compartido');
    expect(comparte).toHaveBeenCalledWith({ mensaje: MENSAJE, url: URL });
    expect(grande.arrayBuffer).not.toHaveBeenCalled();
    // La justa, sí con su imagen
    const justa = {
      size: TOPE_DE_LA_IMAGEN,
      arrayBuffer: () => Promise.resolve(new Uint8Array([1]).buffer),
    };
    await compartirImagen({ imagen: justa, mensaje: MENSAJE, url: URL });
    expect(comparte).toHaveBeenLastCalledWith({
      imagen: 'AQ==',
      mensaje: MENSAJE,
      url: URL,
    });
  });

  it('S15: si el plugin no contesta a tiempo, fallo (y se ofrece el enlace)', async () => {
    vi.useFakeTimers();
    try {
      conLaApp(vi.fn(() => new Promise(() => {})));
      let como = null;
      compartirImagen({ imagen: PNG, mensaje: MENSAJE, url: URL }).then((r) => {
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

  it('S15: si la imagen tarda en prepararse más que el tope, no se abre la hoja', async () => {
    vi.useFakeTimers();
    try {
      const comparte = vi.fn().mockResolvedValue({ resultado: 'compartido' });
      conLaApp(comparte);
      let suelta;
      const lenta = {
        size: 10,
        arrayBuffer: () =>
          new Promise((ok) => {
            suelta = () => ok(new Uint8Array([1]).buffer);
          }),
      };
      const promesa = compartirImagen({
        imagen: lenta,
        mensaje: MENSAJE,
        url: URL,
      });
      await vi.advanceTimersByTimeAsync(ESPERA_MAXIMA_MS);
      await expect(promesa).resolves.toBe('fallo');
      // La imagen llega tarde: la hoja ya no se abre
      suelta();
      await vi.advanceTimersByTimeAsync(0);
      expect(comparte).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('S15: DECISIÓN: la espera es de un minuto (la hoja sigue abierta mientras se elige)', () => {
    expect(ESPERA_MAXIMA_MS).toBe(60_000);
  });

  it('S12: app vieja, sin el plugin: lo de hoy (la hoja de la web)', async () => {
    conLaApp(null);
    const nav = navConHoja();
    await compartirImagen({
      imagen: PNG,
      mensaje: MENSAJE,
      url: URL,
      nav,
      ventana: movil(),
    });
    expect(nav.share).toHaveBeenCalledTimes(1);
    expect(hayCompartirDeLaApp()).toBe(false);
  });

  it('S12: el plugin fuera de la app (otra web con un Capacitor) no se usa', async () => {
    const comparte = vi.fn();
    conLaApp(comparte, EN_CHROME);
    const nav = navConHoja();
    await compartirImagen({
      imagen: PNG,
      mensaje: MENSAJE,
      url: URL,
      nav,
      ventana: movil(),
    });
    expect(comparte).not.toHaveBeenCalled();
    expect(nav.share).toHaveBeenCalledTimes(1);
    expect(hayCompartirDeLaApp()).toBe(false);
  });

  it('S12: un plugin sin `comparte` no cuenta', () => {
    vi.stubGlobal('navigator', { userAgent: EN_LA_APP });
    vi.stubGlobal('Capacitor', { Plugins: { CompartirDelMovil: {} } });
    expect(hayCompartirDeLaApp()).toBe(false);
  });

  it('S13: sin imagen, el plugin con el texto y el enlace (nunca bloqueado)', async () => {
    const comparte = vi.fn().mockResolvedValue({ resultado: 'cancelado' });
    conLaApp(comparte);
    const nav = navConHoja();
    const ventana = movil();
    await expect(
      compartirImagen({
        imagen: null,
        mensaje: MENSAJE,
        url: URL,
        nav,
        ventana,
      }),
    ).resolves.toBe('cancelado');
    expect(comparte).toHaveBeenCalledWith({ mensaje: MENSAJE, url: URL });
    expect(nav.share).not.toHaveBeenCalled();
    expect(ventana.open).not.toHaveBeenCalled();
  });

  it('S14: con el plugin se espera a la imagen; sin él, según la hoja de la web', () => {
    conLaApp(vi.fn());
    // El WebView de Android: sin `share` y sin dedo según matchMedia
    expect(seComparteLaImagen({}, {})).toBe(true);
    conLaApp(null);
    expect(seComparteLaImagen({}, {})).toBe(false);
    expect(seComparteLaImagen({ share: () => {} }, movil())).toBe(true);
  });
});
