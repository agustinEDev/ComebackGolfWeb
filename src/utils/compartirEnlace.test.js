import { describe, it, expect, vi } from 'vitest';
import {
  compartirEnlace,
  copiarEnlace,
  direccionDeWhatsApp,
  numeroDeWhatsApp,
  usaLaHojaDeCompartir,
} from './compartirEnlace';

const URL = 'https://www.comebackgolf.com/i/abc.def';
const TEXTO = 'Te invito a Copa & Co.';

const ventana = ({ tactil = true } = {}) => ({
  matchMedia: vi.fn(() => ({ matches: tactil })),
  open: vi.fn(),
});

/**
 * Compartir el enlace de invitación (W1): en el móvil, la hoja de compartir
 * del sistema; en el ordenador, WhatsApp Web con el texto y el enlace.
 *
 *   #   | caso                                         | qué hace
 *   ----|----------------------------------------------|------------------------------
 *   S1  | móvil (puntero grueso) con `share`           | share({text, url}), sin abrir nada
 *   S2  | ordenador (puntero fino), aunque haya share  | abre wa.me con texto y enlace
 *   S3  | móvil sin `share`                            | wa.me
 *   S4  | quien cierra la hoja (AbortError)            | nada más: «cancelado»
 *   S5  | la hoja falla por otra cosa                  | «fallo», sin abrir nada (tras
 *       |                                              | esperar, el navegador lo bloquea)
 *   S6  | sin matchMedia                               | wa.me
 *   S7  | la dirección de wa.me                        | texto y enlace codificados
 *   S8  | copiar con portapapeles                      | writeText(url): true
 *   S9  | copiar sin portapapeles o si falla           | false
 */
describe('compartirEnlace', () => {
  it('S1: en el móvil, la hoja de compartir', async () => {
    const nav = { share: vi.fn().mockResolvedValue(undefined) };
    const v = ventana();
    await expect(
      compartirEnlace({ texto: TEXTO, url: URL, nav, ventana: v }),
    ).resolves.toBe('compartido');
    expect(nav.share).toHaveBeenCalledWith({ text: TEXTO, url: URL });
    expect(v.open).not.toHaveBeenCalled();
    expect(v.matchMedia).toHaveBeenCalledWith('(pointer: coarse)');
  });

  it('S2: en el ordenador, WhatsApp Web', async () => {
    const nav = { share: vi.fn() };
    const v = ventana({ tactil: false });
    await expect(
      compartirEnlace({ texto: TEXTO, url: URL, nav, ventana: v }),
    ).resolves.toBe('whatsapp');
    expect(nav.share).not.toHaveBeenCalled();
    expect(v.open).toHaveBeenCalledWith(
      direccionDeWhatsApp(TEXTO, URL),
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('S3: un móvil sin hoja de compartir, WhatsApp Web', async () => {
    const v = ventana();
    await compartirEnlace({ texto: TEXTO, url: URL, nav: {}, ventana: v });
    expect(v.open).toHaveBeenCalledTimes(1);
  });

  it('S4: cerrar la hoja no hace nada más', async () => {
    const nav = {
      share: vi
        .fn()
        .mockRejectedValue(
          Object.assign(new Error('x'), { name: 'AbortError' }),
        ),
    };
    const v = ventana();
    await expect(
      compartirEnlace({ texto: TEXTO, url: URL, nav, ventana: v }),
    ).resolves.toBe('cancelado');
    expect(v.open).not.toHaveBeenCalled();
  });

  it('S5: si la hoja falla, «fallo» y no se abre nada', async () => {
    const nav = { share: vi.fn().mockRejectedValue(new Error('NotAllowed')) };
    const v = ventana();
    await expect(
      compartirEnlace({ texto: TEXTO, url: URL, nav, ventana: v }),
    ).resolves.toBe('fallo');
    expect(v.open).not.toHaveBeenCalled();
  });

  it('S6: sin matchMedia, WhatsApp Web', async () => {
    const nav = { share: vi.fn() };
    const v = { open: vi.fn() };
    expect(usaLaHojaDeCompartir(nav, v)).toBe(false);
    await compartirEnlace({ texto: TEXTO, url: URL, nav, ventana: v });
    expect(v.open).toHaveBeenCalledTimes(1);
  });

  it('S7: la dirección lleva el texto y el enlace, codificados', () => {
    expect(direccionDeWhatsApp(TEXTO, URL)).toBe(
      `https://wa.me/?text=${encodeURIComponent(`${TEXTO} ${URL}`)}`,
    );
  });
});

describe('copiarEnlace', () => {
  it('S8: con portapapeles, copia', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    await expect(copiarEnlace(URL, { clipboard: { writeText } })).resolves.toBe(
      true,
    );
    expect(writeText).toHaveBeenCalledWith(URL);
  });

  it.each([
    [{}],
    [{ clipboard: { writeText: vi.fn().mockRejectedValue(new Error('x')) } }],
  ])('S9: %o no copia', async (nav) => {
    await expect(copiarEnlace(URL, nav)).resolves.toBe(false);
  });
});

// El enlace personal va al chat de esa persona si se sabe su teléfono
// (ADR-067; R1-R5): `wa.me/<número>`, solo con el formato internacional
describe('numeroDeWhatsApp', () => {
  it.each([
    ['+34 600 11 22 33', '34600112233'],
    ['+34-600-112-233', '34600112233'],
    ['0034 600112233', '34600112233'],
    ['(+44) 7700 900123', '447700900123'],
  ])('%s → %s', (telefono, numero) => {
    expect(numeroDeWhatsApp(telefono)).toBe(numero);
  });

  it.each([
    ['600 11 22 33', 'sin prefijo de país no se adivina'],
    ['+34', 'demasiado corto'],
    ['+1234567890123456', 'demasiado largo'],
    ['', 'vacío'],
    [null, 'nada'],
    [undefined, 'nada'],
    ['+34 600 ab 22 33', 'con letras'],
  ])('%s: null (%s)', (telefono) => {
    expect(numeroDeWhatsApp(telefono)).toBeNull();
  });
});

describe('direccionDeWhatsApp con número', () => {
  it('al chat de esa persona, con el mensaje', () => {
    expect(direccionDeWhatsApp('Hola', 'https://x/i/t', '34600112233')).toBe(
      `https://wa.me/34600112233?text=${encodeURIComponent('Hola https://x/i/t')}`,
    );
  });
});
