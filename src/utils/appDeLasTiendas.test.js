import { describe, it, expect } from 'vitest';
import {
  ABRIR_EN_LA_APP,
  APPS_RELACIONADAS,
  PAQUETE_DE_LA_APP,
} from './appDeLasTiendas';

/**
 * Lo que la web sabe de la app de las tiendas (ComebackGolfApp), en un solo sitio.
 */
describe('la app de las tiendas', () => {
  it('su paquete de Android es el de capacitor.config.json', () => {
    expect(PAQUETE_DE_LA_APP).toBe('com.comebackgolf.app');
  });

  it('el manifiesto la declara como relacionada: solo ella, en Play', () => {
    expect(APPS_RELACIONADAS).toEqual([
      { platform: 'play', id: 'com.comebackgolf.app' },
    ]);
    expect(Object.isFrozen(APPS_RELACIONADAS)).toBe(true);
    expect(Object.isFrozen(APPS_RELACIONADAS[0])).toBe(true);
  });

  it('«Abrir en la app»: encendido en iPhone y iPad (app 1.3 en la App Store), apagado en Android', () => {
    // Android, cuando la 1.3 (con sus App Links) esté en Google Play: ADR-021
    expect(ABRIR_EN_LA_APP).toEqual({ ios: true, android: false });
    expect(Object.isFrozen(ABRIR_EN_LA_APP)).toBe(true);
  });
});
