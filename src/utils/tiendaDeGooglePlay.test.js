import { describe, it, expect } from 'vitest';
import {
  URL_DE_GOOGLE_PLAY,
  insigniaDeGooglePlay,
  seEnsenaGooglePlay,
  seOfreceGooglePlay,
} from './tiendaDeGooglePlay';

/**
 * Google Play, publicada el 24 dic 2026.
 *
 *   #   qué se mira                         | qué tiene que pasar
 *   ----|-----------------------------------|--------------------------------
 *   G1  la tienda de ESTE dispositivo       | Play solo en Android y con ficha
 *   G2  la ficha                            | la de `com.comebackgolf.app`,
 *                                           | sin país ni idioma
 *   G3  la portada                          | Play en Android y en el
 *                                           | ordenador; no en iPhone/iPad ni
 *                                           | dentro de la app de la tienda
 *   G4  la insignia                         | la española o, si no, la inglesa
 */
describe('seOfreceGooglePlay', () => {
  it.each([
    ['https://play.google.com/x', true, true],
    ['https://play.google.com/x', false, false],
    [null, true, false],
  ])('G1: %s en Android=%s: %s', (url, enAndroid, esperado) => {
    expect(seOfreceGooglePlay(url, enAndroid)).toBe(esperado);
  });

  it('G1: publicada: en Android se ofrece sin decir la ficha', () => {
    expect(seOfreceGooglePlay(undefined, true)).toBe(true);
    expect(seOfreceGooglePlay(undefined, false)).toBe(false);
  });

  it('G2: la ficha de la app, sin país ni idioma', () => {
    expect(URL_DE_GOOGLE_PLAY).toBe(
      'https://play.google.com/store/apps/details?id=com.comebackgolf.app',
    );
  });
});

describe('seEnsenaGooglePlay', () => {
  it.each([
    // enLaApp, enIOS, esperado
    [false, false, true],
    [false, true, false],
    [true, false, false],
    [true, true, false],
  ])('G3: en la app=%s, iOS=%s: %s', (enLaApp, enIOS, esperado) => {
    expect(seEnsenaGooglePlay(enLaApp, enIOS)).toBe(esperado);
  });
});

describe('insigniaDeGooglePlay', () => {
  it.each([
    ['es', '/images/tiendas/google-play-es.png'],
    ['es-ES', '/images/tiendas/google-play-es.png'],
    ['en', '/images/tiendas/google-play-en.png'],
    ['fr', '/images/tiendas/google-play-en.png'],
    [undefined, '/images/tiendas/google-play-en.png'],
  ])('G4: en %s, %s', (idioma, esperado) => {
    expect(insigniaDeGooglePlay(idioma)).toBe(esperado);
  });
});
