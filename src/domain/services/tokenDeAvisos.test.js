import { describe, it, expect } from 'vitest';
import {
  MAXIMO_DEL_NUMERO_DEL_ICONO,
  MAXIMO_DEL_TOKEN_DE_AVISOS,
  esPlataformaDeAvisos,
  esTokenDeAvisos,
  entornoQueVale,
} from './tokenDeAvisos';

describe('tokenDeAvisos: lo que acepta la API (ADR-063)', () => {
  it('las plataformas son IOS y ANDROID', () => {
    expect(esPlataformaDeAvisos('IOS')).toBe(true);
    expect(esPlataformaDeAvisos('ANDROID')).toBe(true);
    expect(esPlataformaDeAvisos('ios')).toBe(false);
    expect(esPlataformaDeAvisos('WEB')).toBe(false);
    expect(esPlataformaDeAvisos(undefined)).toBe(false);
  });

  const HEX_64 = 'a1'.repeat(32);

  it('B1: en iOS, hexadecimal de 64 a 200 (como el PushToken de la API)', () => {
    expect(esTokenDeAvisos(HEX_64, 'IOS')).toBe(true);
    expect(esTokenDeAvisos('F'.repeat(200), 'IOS')).toBe(true);
    expect(esTokenDeAvisos('f'.repeat(63), 'IOS')).toBe(false);
    expect(esTokenDeAvisos('f'.repeat(201), 'IOS')).toBe(false);
    expect(esTokenDeAvisos('g'.repeat(64), 'IOS')).toBe(false);
    expect(esTokenDeAvisos(`${'a'.repeat(63)}:`, 'IOS')).toBe(false);
  });

  it('B1: en Android, letras, cifras y : _ . - de 1 a 1024', () => {
    expect(MAXIMO_DEL_TOKEN_DE_AVISOS).toBe(1024);
    expect(esTokenDeAvisos('dK3:APA91b_x-y.z', 'ANDROID')).toBe(true);
    expect(esTokenDeAvisos('x'.repeat(1024), 'ANDROID')).toBe(true);
    expect(esTokenDeAvisos('x'.repeat(1025), 'ANDROID')).toBe(false);
    expect(esTokenDeAvisos('', 'ANDROID')).toBe(false);
    expect(esTokenDeAvisos('con espacio', 'ANDROID')).toBe(false);
    expect(esTokenDeAvisos('salto\nde linea', 'ANDROID')).toBe(false);
    expect(esTokenDeAvisos('a/b', 'ANDROID')).toBe(false);
    expect(esTokenDeAvisos(5, 'ANDROID')).toBe(false);
  });

  it('B1: sin una plataforma conocida no hay token que valga', () => {
    expect(esTokenDeAvisos(HEX_64, 'WEB')).toBe(false);
    expect(esTokenDeAvisos(HEX_64, undefined)).toBe(false);
  });

  it('el número del icono llega hasta 99', () => {
    expect(MAXIMO_DEL_NUMERO_DEL_ICONO).toBe(99);
  });

  it('el entorno de APNs, solo en iOS y solo los dos que hay', () => {
    expect(entornoQueVale('IOS', 'sandbox')).toBe('sandbox');
    expect(entornoQueVale('IOS', 'production')).toBe('production');
    expect(entornoQueVale('IOS', 'staging')).toBeNull();
    expect(entornoQueVale('IOS', undefined)).toBeNull();
    expect(entornoQueVale('ANDROID', 'production')).toBeNull();
  });
});
