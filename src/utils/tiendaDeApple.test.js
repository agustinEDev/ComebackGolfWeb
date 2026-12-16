import { describe, it, expect } from 'vitest';
import {
  ENLACE_DE_LA_APP_STORE,
  esAndroid,
  insigniaDeLaAppStore,
  seOfreceLaAppStore,
} from './tiendaDeApple';

/**
 * La insignia de la App Store en la landing (Agustín, 9 dic 2026).
 *
 *   #   dónde se abre                       | ¿insignia?
 *   ----|-----------------------------------|-----------------------------------
 *   C1  iPhone en Safari, sin la app       | sí
 *   C2  iPad (se presenta como Mac)        | sí
 *   C3  ordenador                          | sí: quien tiene iPhone la ve aquí
 *   C4  Android en el navegador            | no: no puede instalarla
 *   C5  dentro de la app (tiendas o PWA)   | no: ya la tiene
 *   C6  el idioma y el tema                | española o inglesa; negra o blanca
 */
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1';
const IPAD =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15';
const ORDENADOR =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36';

describe('seOfreceLaAppStore', () => {
  it('C1: en un iPhone sin la app, sí', () => {
    expect(seOfreceLaAppStore(false, IPHONE)).toBe(true);
  });

  it('C2: en un iPad, que se presenta como Mac, sí', () => {
    expect(seOfreceLaAppStore(false, IPAD)).toBe(true);
  });

  it('C3: en el ordenador, sí', () => {
    expect(seOfreceLaAppStore(false, ORDENADOR)).toBe(true);
  });

  it('C4: en Android, no', () => {
    expect(seOfreceLaAppStore(false, ANDROID)).toBe(false);
  });

  it('C5: dentro de la app, no, sea cual sea el dispositivo', () => {
    expect(seOfreceLaAppStore(true, IPHONE)).toBe(false);
    expect(seOfreceLaAppStore(true, ORDENADOR)).toBe(false);
  });

  it('C4: Android con «versión de escritorio» (sin «Android» en el agente), tampoco', () => {
    expect(seOfreceLaAppStore(false, ORDENADOR, 'Android')).toBe(false);
  });

  it('sin agente de usuario (un entorno raro), se ofrece', () => {
    expect(seOfreceLaAppStore(false, '')).toBe(true);
    expect(seOfreceLaAppStore(false, undefined)).toBe(true);
  });
});

describe('insigniaDeLaAppStore', () => {
  it('C6: en español, las insignias españolas, la negra y la blanca', () => {
    expect(insigniaDeLaAppStore('es', 'negra')).toBe(
      '/images/tiendas/app-store-negra-es.svg',
    );
    expect(insigniaDeLaAppStore('es-ES', 'blanca')).toBe(
      '/images/tiendas/app-store-blanca-es.svg',
    );
  });

  it('C6: en inglés o en un idioma sin traducción, las inglesas (como el resto de la web)', () => {
    expect(insigniaDeLaAppStore('en', 'negra')).toBe(
      '/images/tiendas/app-store-negra-en.svg',
    );
    expect(insigniaDeLaAppStore('fr', 'blanca')).toBe(
      '/images/tiendas/app-store-blanca-en.svg',
    );
    expect(insigniaDeLaAppStore(undefined, 'negra')).toBe(
      '/images/tiendas/app-store-negra-en.svg',
    );
  });
});

describe('ENLACE_DE_LA_APP_STORE', () => {
  it('lleva a la ficha de la app sin país fijo: Apple abre la tienda de cada uno', () => {
    expect(ENLACE_DE_LA_APP_STORE).toBe(
      'https://apps.apple.com/app/comeback-golf/id6842559469',
    );
  });
});

describe('esAndroid', () => {
  it('por el agente o por la plataforma (la «versión de escritorio»)', () => {
    expect(esAndroid('Mozilla/5.0 (Linux; Android 14)', undefined)).toBe(true);
    expect(esAndroid('Mozilla/5.0 (X11; Linux x86_64)', 'Android')).toBe(true);
    expect(esAndroid('Mozilla/5.0 (iPhone)', 'iOS')).toBe(false);
    expect(esAndroid(undefined, undefined)).toBe(false);
  });
});
