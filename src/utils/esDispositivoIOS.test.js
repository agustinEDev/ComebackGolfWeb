import { afterEach, describe, it, expect, vi } from 'vitest';
import { esDispositivoIOS } from './standalone';

const con = (userAgent, platform = '', maxTouchPoints = 0) => {
  vi.stubGlobal('navigator', { userAgent, platform, maxTouchPoints });
};

describe('esDispositivoIOS', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('iPhone, iPad e iPod (también Chrome en iOS)', () => {
    for (const ua of [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1',
      'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Safari/604.1',
      'Mozilla/5.0 (iPod touch; CPU iPhone OS 16_0 like Mac OS X)',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) CriOS/131.0 Mobile/15E148',
    ]) {
      con(ua);
      expect(esDispositivoIOS()).toBe(true);
    }
  });

  it('el iPad que se declara Mac: con pantalla táctil', () => {
    con('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5);
    expect(esDispositivoIOS()).toBe(true);
    con('Mozilla/5.0 (X11; Linux)', 'MacIntel', 5);
    expect(esDispositivoIOS()).toBe(true);
  });

  it('un Mac de verdad, Android u ordenador: no', () => {
    con('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0);
    expect(esDispositivoIOS()).toBe(false);
    con('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 1);
    expect(esDispositivoIOS()).toBe(false);
    con('Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/131.0', 'Linux', 5);
    expect(esDispositivoIOS()).toBe(false);
    con('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Win32', 10);
    expect(esDispositivoIOS()).toBe(false);
  });
});
