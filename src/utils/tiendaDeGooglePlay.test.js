import { describe, it, expect } from 'vitest';
import { URL_DE_GOOGLE_PLAY, seOfreceGooglePlay } from './tiendaDeGooglePlay';

/**
 * Google Play se ofrece en Android y con la app publicada (su URL); sin ella o
 * fuera de Android, no.
 */
describe('seOfreceGooglePlay', () => {
  it.each([
    ['https://play.google.com/x', true, true],
    ['https://play.google.com/x', false, false],
    [null, true, false],
  ])('%s en Android=%s: %s', (url, enAndroid, esperado) => {
    expect(seOfreceGooglePlay(url, enAndroid)).toBe(esperado);
  });

  it('hoy, sin publicar, no se ofrece', () => {
    expect(URL_DE_GOOGLE_PLAY).toBeNull();
    expect(seOfreceGooglePlay(undefined, true)).toBe(false);
  });
});
