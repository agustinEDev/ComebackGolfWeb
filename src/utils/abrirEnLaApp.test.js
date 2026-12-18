import { describe, it, expect, vi } from 'vitest';
import { enlaceParaAbrirEnLaApp, laAppEstaInstalada } from './abrirEnLaApp';

/**
 * «Abrir en la app» en las páginas `/c/` e `/i/` (app 1.3).
 *
 *   #   | situación                                   | resultado
 *   ----|---------------------------------------------|---------------------------------
 *   B2  | iPhone, /c/<ref> o /i/<token>               | https://app.comebackgolf.com/…
 *       |                                             | (otro dominio: iOS abre la app)
 *   B6  | Android                                     | intent:// solo a nuestro paquete
 *   B8  | ni iPhone ni Android                        | nada
 *   B9  | token sin su forma, o tipo desconocido      | nada
 *   B6  | getInstalledRelatedApps: nuestra app de Play | instalada
 *   B7  | otra app, ninguna, sin la API o falla       | no instalada
 */
const REF = 'AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';
const TOKEN = 'AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_';

describe('el enlace de «Abrir en la app»', () => {
  it('B2: en el iPhone, la misma página en app.comebackgolf.com', () => {
    expect(enlaceParaAbrirEnLaApp('c', REF, 'ios')).toBe(
      `https://app.comebackgolf.com/c/${REF}`,
    );
    expect(enlaceParaAbrirEnLaApp('i', TOKEN, 'ios')).toBe(
      `https://app.comebackgolf.com/i/${TOKEN}`,
    );
  });

  it('B6: en Android, un intent de esa página de www solo para nuestro paquete, y si no la abre, la página', () => {
    const vuelta = (ruta) =>
      encodeURIComponent(`https://www.comebackgolf.com${ruta}`);
    expect(enlaceParaAbrirEnLaApp('c', REF, 'android')).toBe(
      `intent://www.comebackgolf.com/c/${REF}#Intent;scheme=https;package=com.comebackgolf.app;S.browser_fallback_url=${vuelta(`/c/${REF}`)};end`,
    );
    expect(enlaceParaAbrirEnLaApp('i', TOKEN, 'android')).toBe(
      `intent://www.comebackgolf.com/i/${TOKEN}#Intent;scheme=https;package=com.comebackgolf.app;S.browser_fallback_url=${vuelta(`/i/${TOKEN}`)};end`,
    );
    // Codificada: ni «;» ni «#» que cierren el intent
    expect(vuelta(`/c/${REF}`)).not.toMatch(/[;#/:]/);
  });

  it('B8: sin plataforma con app, nada', () => {
    expect(enlaceParaAbrirEnLaApp('c', REF, null)).toBeNull();
    expect(enlaceParaAbrirEnLaApp('c', REF, 'windows')).toBeNull();
  });

  it('B9: un token sin su forma (o el de la otra página) no da enlace', () => {
    for (const plataforma of ['ios', 'android']) {
      expect(enlaceParaAbrirEnLaApp('c', TOKEN, plataforma)).toBeNull();
      expect(enlaceParaAbrirEnLaApp('i', REF, plataforma)).toBeNull();
      expect(enlaceParaAbrirEnLaApp('c', `${REF}#x`, plataforma)).toBeNull();
      expect(enlaceParaAbrirEnLaApp('c', `../${REF}`, plataforma)).toBeNull();
      expect(enlaceParaAbrirEnLaApp('c', undefined, plataforma)).toBeNull();
      expect(enlaceParaAbrirEnLaApp('x', REF, plataforma)).toBeNull();
    }
  });
});

describe('si la app de Android está instalada (getInstalledRelatedApps)', () => {
  const con = (apps) => ({
    getInstalledRelatedApps: vi.fn(() =>
      apps instanceof Error ? Promise.reject(apps) : Promise.resolve(apps),
    ),
  });

  it('B6: sí, si Chrome dice que está nuestra app de Play', async () => {
    await expect(
      laAppEstaInstalada(
        con([{ platform: 'play', id: 'com.comebackgolf.app' }]),
      ),
    ).resolves.toBe(true);
  });

  it('B7: no, si es otra app, otra plataforma o ninguna', async () => {
    for (const apps of [
      [],
      [{ platform: 'play', id: 'com.otra.app' }],
      [{ platform: 'webapp', id: 'com.comebackgolf.app' }],
      null,
      [null],
    ])
      await expect(laAppEstaInstalada(con(apps))).resolves.toBe(false);
  });

  it('B7: no, sin la API (Firefox, Safari) o si falla', async () => {
    await expect(laAppEstaInstalada({})).resolves.toBe(false);
    await expect(laAppEstaInstalada(undefined)).resolves.toBe(false);
    await expect(laAppEstaInstalada(con(new Error('x')))).resolves.toBe(false);
    await expect(
      laAppEstaInstalada({
        getInstalledRelatedApps: () => {
          throw new Error('síncrono');
        },
      }),
    ).resolves.toBe(false);
  });
});
