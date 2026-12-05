import { describe, it, expect } from 'vitest';
import {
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

  it('un token: texto de 1 a 1024', () => {
    expect(MAXIMO_DEL_TOKEN_DE_AVISOS).toBe(1024);
    expect(esTokenDeAvisos('a')).toBe(true);
    expect(esTokenDeAvisos('x'.repeat(1024))).toBe(true);
    expect(esTokenDeAvisos('x'.repeat(1025))).toBe(false);
    expect(esTokenDeAvisos('')).toBe(false);
    expect(esTokenDeAvisos(5)).toBe(false);
  });

  it('el entorno de APNs, solo en iOS y solo los dos que hay', () => {
    expect(entornoQueVale('IOS', 'sandbox')).toBe('sandbox');
    expect(entornoQueVale('IOS', 'production')).toBe('production');
    expect(entornoQueVale('IOS', 'staging')).toBeNull();
    expect(entornoQueVale('IOS', undefined)).toBeNull();
    expect(entornoQueVale('ANDROID', 'production')).toBeNull();
  });
});
