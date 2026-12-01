import { describe, it, expect, beforeEach, vi } from 'vitest';
import ApiAuthRepository from './ApiAuthRepository';
import * as api from '../http/api.js';

/**
 * PKCE (fase 3): el canje del código de Google, al entrar y al vincular, lleva el
 * verifier que se guardó al empezar la ida.
 */
vi.mock('../http/api.js', async () => ({
  segmento: (await vi.importActual('../http/rutaDeLaApi')).segmento,
  default: vi.fn(),
}));

const VERIFIER = 'a'.repeat(43);
const usuario = {
  id: 'u1',
  email: 'ana@example.com',
  first_name: 'Ana',
  last_name: 'Pérez',
};

describe('ApiAuthRepository · canje de Google con PKCE', () => {
  beforeEach(() => vi.clearAllMocks());

  it('al entrar manda el código y el verifier', async () => {
    api.default.mockResolvedValue({
      user: usuario,
      csrf_token: 'c',
      is_new_user: false,
    });

    await new ApiAuthRepository().googleLogin('codigo', VERIFIER);

    expect(api.default).toHaveBeenCalledWith('/api/v1/auth/google', {
      method: 'POST',
      body: JSON.stringify({
        authorization_code: 'codigo',
        code_verifier: VERIFIER,
      }),
    });
  });

  it('al vincular manda el código y el verifier', async () => {
    api.default.mockResolvedValue({
      message: 'ok',
      provider: 'google',
      provider_email: 'ana@gmail.com',
    });

    await new ApiAuthRepository().linkGoogleAccount('codigo', VERIFIER);

    expect(api.default).toHaveBeenCalledWith('/api/v1/auth/google/link', {
      method: 'POST',
      body: JSON.stringify({
        authorization_code: 'codigo',
        code_verifier: VERIFIER,
      }),
    });
  });

  // La vuelta de la app de las tiendas (ADR-014; backend ADR-058)
  it.each([
    ['googleLogin', '/api/v1/auth/google'],
    ['linkGoogleAccount', '/api/v1/auth/google/link'],
  ])(
    '%s: desde la app manda from_app, y solo entonces',
    async (metodo, ruta) => {
      api.default.mockResolvedValue({ user: usuario, csrf_token: 'c' });
      const cuerpoDe = async (...opciones) => {
        api.default.mockClear();
        await new ApiAuthRepository()[metodo]('codigo', VERIFIER, ...opciones);
        expect(api.default).toHaveBeenCalledWith(ruta, expect.anything());
        return JSON.parse(api.default.mock.calls[0][1].body);
      };

      expect(await cuerpoDe({ desdeLaApp: true })).toEqual({
        authorization_code: 'codigo',
        code_verifier: VERIFIER,
        from_app: true,
      });
      // Sin el campo el backend canjea con la direccion de la web: no se manda
      // ni un false, y solo un true de verdad cuenta
      for (const opciones of [
        [],
        [{}],
        [{ desdeLaApp: false }],
        [{ desdeLaApp: 'true' }],
        [{ desdeLaApp: 1 }],
        [undefined],
      ]) {
        expect(await cuerpoDe(...opciones), JSON.stringify(opciones)).toEqual({
          authorization_code: 'codigo',
          code_verifier: VERIFIER,
        });
      }
    },
  );
});
