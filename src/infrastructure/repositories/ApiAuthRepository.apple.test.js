import { describe, it, expect, beforeEach, vi } from 'vitest';
import ApiAuthRepository from './ApiAuthRepository';
import * as api from '../http/api.js';

/**
 * Apple en el repositorio (ADR-016; contrato en la API, docs/API.md).
 *
 *   #   método                    | ruta y cuerpo
 *   ----|---------------------------|----------------------------------------------------
 *   R1  appleLogin                | POST /auth/apple {ticket, nonce}; name_missing → nameMissing
 *   R2  appleNativeLogin          | POST /auth/apple/native {authorization_code, nonce, given_name?, family_name?}
 *   R3  appleNativeLogin sin nombre | sin given_name ni family_name
 *   R4  linkAppleAccount          | POST /auth/apple/link {ticket, nonce}; provider_email
 *   R5  linkAppleNativeAccount    | POST /auth/apple/native/link, sin nombre
 *   R6  unlinkAppleAccount        | DELETE /auth/apple/unlink
 *   R7  sin name_missing          | nameMissing false
 *   R8  nativas con identityToken | identity_token en el cuerpo (entrar y vincular)
 */
vi.mock('../http/api.js', async () => ({
  segmento: (await vi.importActual('../http/rutaDeLaApi')).segmento,
  default: vi.fn(),
}));

const NONCE = 'n'.repeat(43);
// Sin nombre: Apple no lo dio (name_missing)
const usuario = {
  id: 'u1',
  email: 'x@privaterelay.appleid.com',
  first_name: '',
  last_name: '',
};
const sesion = (extra = {}) => ({
  user: usuario,
  csrf_token: 'c',
  is_new_user: true,
  device_id: 'd',
  ...extra,
});

describe('ApiAuthRepository · Apple', () => {
  beforeEach(() => vi.clearAllMocks());

  it('R1 entra con el ticket y el nonce', async () => {
    api.default.mockResolvedValue(sesion({ name_missing: true }));

    const r = await new ApiAuthRepository().appleLogin('ticket', NONCE);

    expect(api.default).toHaveBeenCalledWith('/api/v1/auth/apple', {
      method: 'POST',
      body: JSON.stringify({ ticket: 'ticket', nonce: NONCE }),
    });
    expect(r).toMatchObject({
      csrfToken: 'c',
      isNewUser: true,
      nameMissing: true,
    });
    expect(r.user.id).toBe('u1');
  });

  it('R2 entra con la hoja nativa, con el nombre', async () => {
    api.default.mockResolvedValue(sesion());

    await new ApiAuthRepository().appleNativeLogin({
      authorizationCode: 'codigo',
      nonce: NONCE,
      givenName: 'Ana',
      familyName: 'Pérez',
    });

    expect(api.default).toHaveBeenCalledWith('/api/v1/auth/apple/native', {
      method: 'POST',
      body: JSON.stringify({
        authorization_code: 'codigo',
        nonce: NONCE,
        given_name: 'Ana',
        family_name: 'Pérez',
      }),
    });
  });

  it('R3 sin nombre, sin esos campos', async () => {
    api.default.mockResolvedValue(sesion());

    await new ApiAuthRepository().appleNativeLogin({
      authorizationCode: 'codigo',
      nonce: NONCE,
    });

    expect(JSON.parse(api.default.mock.calls[0][1].body)).toEqual({
      authorization_code: 'codigo',
      nonce: NONCE,
    });
  });

  it('R4 vincula con el ticket', async () => {
    api.default.mockResolvedValue({
      message: 'ok',
      provider: 'apple',
      provider_email: 'x@privaterelay.appleid.com',
    });

    const r = await new ApiAuthRepository().linkAppleAccount('ticket', NONCE);

    expect(api.default).toHaveBeenCalledWith('/api/v1/auth/apple/link', {
      method: 'POST',
      body: JSON.stringify({ ticket: 'ticket', nonce: NONCE }),
    });
    expect(r).toEqual({
      message: 'ok',
      provider: 'apple',
      providerEmail: 'x@privaterelay.appleid.com',
    });
  });

  it('R5 vincula con la hoja nativa', async () => {
    api.default.mockResolvedValue({ message: 'ok', provider: 'apple' });

    await new ApiAuthRepository().linkAppleNativeAccount({
      authorizationCode: 'codigo',
      nonce: NONCE,
    });

    expect(api.default).toHaveBeenCalledWith('/api/v1/auth/apple/native/link', {
      method: 'POST',
      body: JSON.stringify({ authorization_code: 'codigo', nonce: NONCE }),
    });
  });

  it.each([
    ['appleNativeLogin', '/api/v1/auth/apple/native'],
    ['linkAppleNativeAccount', '/api/v1/auth/apple/native/link'],
  ])(
    'R8 Dado el identityToken de la hoja, Cuando %s, Entonces va como identity_token',
    async (metodo, ruta) => {
      api.default.mockResolvedValue(sesion());

      await new ApiAuthRepository()[metodo]({
        authorizationCode: 'codigo',
        nonce: NONCE,
        identityToken: 'jwt',
      });

      expect(api.default.mock.calls[0][0]).toBe(ruta);
      expect(JSON.parse(api.default.mock.calls[0][1].body)).toEqual({
        authorization_code: 'codigo',
        nonce: NONCE,
        identity_token: 'jwt',
      });
    },
  );

  it('R6 desvincula', async () => {
    api.default.mockResolvedValue({ message: 'ok', provider: 'apple' });

    const r = await new ApiAuthRepository().unlinkAppleAccount();

    expect(api.default).toHaveBeenCalledWith('/api/v1/auth/apple/unlink', {
      method: 'DELETE',
    });
    expect(r).toEqual({ message: 'ok', provider: 'apple' });
  });

  it('R7 sin name_missing ni is_new_user, los dos a false', async () => {
    api.default.mockResolvedValue({ user: usuario, csrf_token: 'c' });

    const r = await new ApiAuthRepository().appleLogin('ticket', NONCE);

    expect(r.nameMissing).toBe(false);
    expect(r.isNewUser).toBe(false);
  });
});
