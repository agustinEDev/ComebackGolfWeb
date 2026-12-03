import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  MARCA_DE_LA_APP,
  NONCE_DE_LA_APP,
  enBase64Url,
  generaElNonceDelState,
  guardaElSecreto,
  idaPorLaApp,
  recogeElSecreto,
} from './idaDeOAuth';

/**
 * Lo que comparten las idas a Google y a Apple (ADR-014, ADR-016).
 *
 *   #   caso                                           | se espera
 *   ----|----------------------------------------------|----------------------------------------
 *   I1  ¿ida por la app?                               | solo la app de Android (no iOS ni navegador)
 *   I2  navegador: guardar y recoger                   | en sessionStorage; se gasta al leerlo
 *   I3  app: guardar                                   | en localStorage, con caducidad de 10 min
 *   I4  app: recoger el mismo                          | lo devuelve y lo borra
 *   I5  app: recoger con `soloSiEs` de otro intento    | lo devuelve, pero NO lo borra
 *   I6  app: caducado o roto                           | null, y se borra
 *   I7  sin almacenamiento                             | recoger da null sin lanzar
 *   I8  nonce del state                                | 32 hex, distinto cada vez
 *   I9  base64url                                      | sin + / ni relleno
 *   I10 la marca y su forma                            | '.app'; NONCE_DE_LA_APP la exige al final
 */
const NAVEGADOR =
  'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36';
const ANDROID = `${NAVEGADOR.replace('Pixel 9)', 'Pixel 9; wv)')} ComebackGolfApp`;
const IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 ComebackGolfApp';

const conUserAgent = (valor) =>
  Object.defineProperty(navigator, 'userAgent', {
    value: valor,
    configurable: true,
  });

const almacen = () => {
  let datos = {};
  return {
    getItem: (k) => (k in datos ? datos[k] : null),
    setItem: (k, v) => {
      datos[k] = String(v);
    },
    removeItem: (k) => {
      delete datos[k];
    },
    clear: () => {
      datos = {};
    },
  };
};

describe('idaDeOAuth', () => {
  const uaOriginal = navigator.userAgent;
  let local;

  beforeEach(() => {
    sessionStorage.clear();
    local = almacen();
    vi.stubGlobal('localStorage', local);
  });

  afterEach(() => {
    conUserAgent(uaOriginal);
    vi.unstubAllGlobals();
    vi.useRealTimers();
    sessionStorage.clear();
  });

  it.each([
    [NAVEGADOR, false],
    [ANDROID, true],
    [IOS, false],
  ])('I1 %s → %s', (ua, esperado) => {
    conUserAgent(ua);
    expect(idaPorLaApp()).toBe(esperado);
  });

  it('I2 en el navegador, en la pestaña y de un solo uso', () => {
    guardaElSecreto('k', 'v');
    expect(sessionStorage.getItem('k')).toBe('v');
    expect(local.getItem('k')).toBeNull();
    expect(recogeElSecreto('k')).toBe('v');
    expect(recogeElSecreto('k')).toBeNull();
  });

  it('I3-I4 en la app, en localStorage con caducidad, y se gasta', () => {
    conUserAgent(ANDROID);
    guardaElSecreto('k', 'v');
    const guardado = JSON.parse(local.getItem('k'));
    expect(guardado.valor).toBe('v');
    expect(guardado.hasta - Date.now()).toBeLessThanOrEqual(10 * 60 * 1000);
    expect(guardado.hasta - Date.now()).toBeGreaterThan(9 * 60 * 1000);
    expect(sessionStorage.getItem('k')).toBeNull();
    expect(recogeElSecreto('k', { soloSiEs: 'v' })).toBe('v');
    expect(local.getItem('k')).toBeNull();
  });

  it('I5 en la app, la vuelta de otro intento no gasta el guardado', () => {
    conUserAgent(ANDROID);
    guardaElSecreto('k', 'v');
    expect(recogeElSecreto('k', { soloSiEs: 'otro' })).toBe('v');
    expect(local.getItem('k')).not.toBeNull();
  });

  it('I6 en la app, caducado o roto: null y fuera', () => {
    conUserAgent(ANDROID);
    vi.useFakeTimers();
    guardaElSecreto('k', 'v');
    vi.advanceTimersByTime(10 * 60 * 1000 + 1);
    expect(recogeElSecreto('k')).toBeNull();
    expect(local.getItem('k')).toBeNull();
    local.setItem('k', '{roto');
    expect(recogeElSecreto('k')).toBeNull();
    expect(local.getItem('k')).toBeNull();
  });

  it('I7 sin almacenamiento, recoger da null', () => {
    conUserAgent(ANDROID);
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('bloqueado');
      },
    });
    expect(recogeElSecreto('k')).toBeNull();
  });

  it('I8 el nonce del state', () => {
    const uno = generaElNonceDelState();
    expect(uno).toMatch(/^[a-f0-9]{32}$/);
    expect(generaElNonceDelState()).not.toBe(uno);
  });

  it('I9 base64url', () => {
    expect(enBase64Url(new Uint8Array([0xfb, 0xff, 0xbf]))).toBe('-_-_');
    expect(enBase64Url(new Uint8Array([1]))).toBe('AQ');
  });

  it('I10 la marca de la app y su forma', () => {
    expect(MARCA_DE_LA_APP).toBe('.app');
    expect(NONCE_DE_LA_APP.test(`${'a'.repeat(32)}.app`)).toBe(true);
    expect(NONCE_DE_LA_APP.test(`${'a'.repeat(32)}.apps`)).toBe(false);
    expect(NONCE_DE_LA_APP.test(`.app${'a'.repeat(32)}`)).toBe(false);
    expect(NONCE_DE_LA_APP.test('a'.repeat(32))).toBe(false);
  });
});
