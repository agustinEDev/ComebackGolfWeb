import { describe, it, expect, vi } from 'vitest';
import {
  abreWhatsApp,
  compartirEnlace,
  compartirImagen,
} from './compartirEnlace';

/**
 * Compartir lo compartido por WhatsApp con su imagen (ADR-068): en el móvil, la
 * hoja del sistema con la PNG como fichero (y, si no deja ficheros, solo el texto
 * y el enlace); en el ordenador, WhatsApp Web con el mensaje y el enlace.
 *
 *   #   | situación                                 | qué hace
 *   ----|-------------------------------------------|-------------------------------------
 *   F1  | móvil que comparte ficheros               | share({files: [png], text, url}),
 *       |                                           | en el mismo toque
 *   F2  | móvil que no comparte ficheros            | share({text, url})
 *   F3  | se cierra la hoja                         | 'cancelado'
 *   F4  | la hoja falla                             | 'fallo'
 *   F5  | ordenador                                 | wa.me con el mensaje y el enlace
 */
const URL = 'https://www.comebackgolf.com/c/AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';
const MENSAJE = 'Tarjeta de Ana en Copa, en Comeback Golf:';
const PNG = new globalThis.Blob(['png'], { type: 'image/png' });
const movil = { matchMedia: () => ({ matches: true }), open: vi.fn() };

describe('compartirImagen', () => {
  it('F1: con la PNG como fichero, en el mismo toque', async () => {
    const nav = {
      canShare: vi.fn(() => true),
      share: vi.fn().mockResolvedValue(undefined),
    };
    const promesa = compartirImagen({
      imagen: PNG,
      mensaje: MENSAJE,
      url: URL,
      nav,
      ventana: movil,
    });
    // Sin esperar nada antes: Safari lo exige
    expect(nav.share).toHaveBeenCalledTimes(1);
    await expect(promesa).resolves.toBe('compartido');
    const [{ files, text, url }] = nav.share.mock.calls[0];
    expect(files).toHaveLength(1);
    expect(files[0]).toBeInstanceOf(globalThis.File);
    expect(files[0].name).toBe('comebackgolf.png');
    expect(files[0].type).toBe('image/png');
    expect({ text, url }).toEqual({ text: MENSAJE, url: URL });
    expect(nav.canShare).toHaveBeenCalledWith({ files });
  });

  it.each([
    ['canShare dice que no', { canShare: () => false }],
    ['sin canShare', {}],
  ])('F2: %s, solo el texto y el enlace', async (_, extra) => {
    const nav = { share: vi.fn().mockResolvedValue(undefined), ...extra };
    await compartirImagen({
      imagen: PNG,
      mensaje: MENSAJE,
      url: URL,
      nav,
      ventana: movil,
    });
    expect(nav.share).toHaveBeenCalledWith({ text: MENSAJE, url: URL });
  });

  it('F3/F4: cerrar la hoja no es un fallo; que falle, sí', async () => {
    const cerrar = Object.assign(new Error('x'), { name: 'AbortError' });
    const base = { imagen: PNG, mensaje: MENSAJE, url: URL, ventana: movil };
    await expect(
      compartirImagen({
        ...base,
        nav: { canShare: () => true, share: vi.fn().mockRejectedValue(cerrar) },
      }),
    ).resolves.toBe('cancelado');
    await expect(
      compartirImagen({
        ...base,
        nav: {
          canShare: () => true,
          share: vi.fn().mockRejectedValue(new Error('NotAllowedError')),
        },
      }),
    ).resolves.toBe('fallo');
  });

  it('F5: en el ordenador, WhatsApp Web con el mensaje y el enlace', async () => {
    const ordenador = { matchMedia: () => ({ matches: false }), open: vi.fn() };
    const nav = { share: vi.fn() };
    await expect(
      compartirImagen({
        imagen: PNG,
        mensaje: MENSAJE,
        url: URL,
        nav,
        ventana: ordenador,
      }),
    ).resolves.toBe('whatsapp');
    expect(nav.share).not.toHaveBeenCalled();
    expect(ordenador.open).toHaveBeenCalledWith(
      `https://wa.me/?text=${encodeURIComponent(`${MENSAJE} ${URL}`)}`,
      '_blank',
    );
  });
});

describe('abreWhatsApp', () => {
  it('F6: si el navegador bloquea la ventana (open devuelve null), es un fallo', async () => {
    const bloqueada = {
      matchMedia: () => ({ matches: false }),
      open: () => null,
    };
    await expect(
      compartirImagen({
        imagen: null,
        mensaje: MENSAJE,
        url: URL,
        nav: {},
        ventana: bloqueada,
      }),
    ).resolves.toBe('fallo');
    await expect(
      compartirEnlace({
        texto: MENSAJE,
        url: URL,
        nav: {},
        ventana: bloqueada,
      }),
    ).resolves.toBe('fallo');
    expect(abreWhatsApp(MENSAJE, URL, bloqueada)).toBe('fallo');
  });
});
