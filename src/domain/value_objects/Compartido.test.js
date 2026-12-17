import { describe, it, expect } from 'vitest';
import {
  CompartidoError,
  ProblemaDelCompartido,
  esUnTokenDeCompartido,
  FORMA_DEL_TOKEN_DE_COMPARTIDO,
} from './Compartido';

/**
 *   #   | caso                                         | qué pasa
 *   ----|----------------------------------------------|---------------------------
 *   D1  | 32 caracteres base64url                      | es un token
 *   D2  | 31 o 33, otro carácter, la forma de /i/, nada| no lo es
 *   D3  | el error lleva su problema y su causa        |
 */
const TOKEN = 'AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';

describe('Compartido', () => {
  it('D1: un token de 32 caracteres base64url', () => {
    expect(TOKEN).toHaveLength(32);
    expect(esUnTokenDeCompartido(TOKEN)).toBe(true);
    expect(FORMA_DEL_TOKEN_DE_COMPARTIDO.source).toBe('^[A-Za-z0-9_-]{32}$');
  });

  it.each([
    [TOKEN.slice(1)],
    [`${TOKEN}a`],
    [`${TOKEN.slice(1)}.`],
    ['AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_'],
    [''],
    [undefined],
    [42],
  ])('D2: %p no es un token', (token) => {
    expect(esUnTokenDeCompartido(token)).toBe(false);
  });

  it('D3: el error lleva su problema y su causa', () => {
    const causa = new Error('x');
    const error = new CompartidoError(ProblemaDelCompartido.OFFLINE, {
      cause: causa,
    });
    expect(error).toBeInstanceOf(Error);
    expect(error.problem).toBe('OFFLINE');
    expect(error.cause).toBe(causa);
    expect(error.name).toBe('CompartidoError');
  });
});
