import { describe, it, expect, vi } from 'vitest';
import {
  abreWhatsApp,
  compartirEnlace,
  compartirLoCompartido,
} from './compartirEnlace';

/**
 * Compartir lo compartido por WhatsApp (ADR-068, ADR-021) en el navegador: SOLO el
 * mensaje y el enlace, como `compartirEnlace`. La imagen no se adjunta: en la fila de
 * contactos recientes de iOS WhatsApp se quedaba solo con ella y perdía el enlace; la
 * pone WhatsApp con la vista previa del enlace (decidido el 17 dic 2026).
 *
 *   #   | situación                                 | qué hace
 *   ----|-------------------------------------------|-------------------------------------
 *   F1  | móvil con hoja de compartir               | share({text, url}), sin ficheros, en
 *       |                                           | el mismo toque
 *   F3  | se cierra la hoja                         | 'cancelado'
 *   F4  | la hoja falla                             | 'fallo'
 *   F5  | ordenador                                 | wa.me con el mensaje y el enlace
 *   F6  | el navegador bloquea la pestaña           | 'fallo'; si la abre, sin `opener`
 *       |                                           | (antitabnabbing)
 *   F7  | `share` o `matchMedia` lanzan en síncrono | 'fallo' (la hoja da el enlace a mano),
 *       |                                           | también al compartir una invitación
 */
const URL = 'https://www.comebackgolf.com/c/AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';
const MENSAJE = 'Tarjeta de Ana en Copa, en Comeback Golf:';
const movil = { matchMedia: () => ({ matches: true }), open: vi.fn() };

describe('compartirLoCompartido en el navegador', () => {
  it('F1: solo el mensaje y el enlace, sin ficheros, en el mismo toque', async () => {
    const nav = {
      canShare: vi.fn(() => true),
      share: vi.fn().mockResolvedValue(undefined),
    };
    const promesa = compartirLoCompartido({
      mensaje: MENSAJE,
      url: URL,
      nav,
      ventana: movil,
    });
    // Sin esperar nada antes: Safari lo exige
    expect(nav.share).toHaveBeenCalledTimes(1);
    await expect(promesa).resolves.toBe('compartido');
    expect(nav.share).toHaveBeenCalledWith({ text: MENSAJE, url: URL });
    expect(nav.canShare).not.toHaveBeenCalled();
  });

  it('F3/F4: cerrar la hoja no es un fallo; que falle, sí', async () => {
    const cerrar = Object.assign(new Error('x'), { name: 'AbortError' });
    const base = { mensaje: MENSAJE, url: URL, ventana: movil };
    await expect(
      compartirLoCompartido({
        ...base,
        nav: { share: vi.fn().mockRejectedValue(cerrar) },
      }),
    ).resolves.toBe('cancelado');
    await expect(
      compartirLoCompartido({
        ...base,
        nav: { share: vi.fn().mockRejectedValue(new Error('roto')) },
      }),
    ).resolves.toBe('fallo');
  });

  it('F5: en el ordenador, WhatsApp Web con el mensaje y el enlace', async () => {
    const ventana = {
      matchMedia: () => ({ matches: false }),
      open: vi.fn(() => ({})),
    };
    const nav = { share: vi.fn() };
    await expect(
      compartirLoCompartido({ mensaje: MENSAJE, url: URL, nav, ventana }),
    ).resolves.toBe('whatsapp');
    expect(nav.share).not.toHaveBeenCalled();
    expect(ventana.open).toHaveBeenCalledWith(
      `https://wa.me/?text=${encodeURIComponent(`${MENSAJE} ${URL}`)}`,
      '_blank',
    );
  });

  it('F6: pestaña bloqueada, fallo; abierta, sin opener', () => {
    expect(abreWhatsApp(MENSAJE, URL, { open: () => null })).toBe('fallo');
    const pestana = { opener: globalThis };
    expect(abreWhatsApp(MENSAJE, URL, { open: () => pestana })).toBe(
      'whatsapp',
    );
    expect(pestana.opener).toBeNull();
  });

  it('F7: si share o matchMedia lanzan en síncrono, fallo y nada sale despedido', async () => {
    const lanza = () => {
      throw new TypeError('roto');
    };
    for (const compartir of [compartirLoCompartido, compartirEnlace]) {
      const opciones = (nav, ventana) => ({
        mensaje: MENSAJE,
        texto: MENSAJE,
        url: URL,
        nav,
        ventana,
      });
      await expect(compartir(opciones({ share: lanza }, movil))).resolves.toBe(
        'fallo',
      );
      await expect(
        compartir(opciones({ share: vi.fn() }, { matchMedia: lanza })),
      ).resolves.toBe('fallo');
    }
  });
});
