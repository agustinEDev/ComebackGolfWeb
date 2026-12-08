import { describe, it, expect, vi, beforeEach } from 'vitest';
import ApiAuthRepository from './ApiAuthRepository';

vi.mock('../http/api.js', () => ({
  default: vi.fn(),
  apuntaElCierrePendiente: vi.fn(),
  mandaElCierrePendiente: vi.fn(),
}));

import apiRequest from '../http/api.js';

const USUARIO = {
  id: 'u-1',
  email: 'ana@example.com',
  first_name: 'Ana',
  last_name: 'Soto',
};

const cuerpo = (n = 0) => JSON.parse(apiRequest.mock.calls[n][1].body);

const alta = {
  firstName: 'Ana',
  lastName: 'Soto',
  email: { getValue: () => 'ana@example.com' },
  password: { getValue: () => 'Secreta123!' },
  countryCode: null,
  gender: null,
  acceptTerms: true,
};

describe('ApiAuthRepository: el idioma en el alta (caso 4, ADR-064)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiRequest.mockResolvedValue({
      ...USUARIO,
      user: USUARIO,
      csrf_token: 'c',
    });
  });

  it('registro con correo, Google, Apple web y Apple nativo llevan el de la web', async () => {
    const repo = new ApiAuthRepository({ idiomaDeLaInterfaz: () => 'en-GB' });
    await repo.register(alta);
    await repo.googleLogin('code', 'verifier');
    await repo.appleLogin('ticket', 'nonce');
    await repo.appleNativeLogin({ authorizationCode: 'a', nonce: 'n' });
    for (let i = 0; i < 4; i += 1) expect(cuerpo(i).language).toBe('en');
  });

  it('vincular Apple no lo lleva (la API no lo acepta ahí)', async () => {
    const repo = new ApiAuthRepository({ idiomaDeLaInterfaz: () => 'es' });
    await repo.linkAppleAccount('ticket', 'nonce').catch(() => {});
    await repo
      .linkAppleNativeAccount({ authorizationCode: 'a', nonce: 'n' })
      .catch(() => {});
    for (const [, opciones] of apiRequest.mock.calls)
      expect(JSON.parse(opciones.body).language).toBeUndefined();
  });

  it('sin idioma de la cuenta (otro, o que falla al leerlo) el alta sale igual, sin el campo', async () => {
    await new ApiAuthRepository({ idiomaDeLaInterfaz: () => 'fr' }).register(
      alta,
    );
    await new ApiAuthRepository({
      idiomaDeLaInterfaz: () => {
        throw new Error('x');
      },
    }).register(alta);
    await new ApiAuthRepository().register(alta);
    for (let i = 0; i < 3; i += 1)
      expect(cuerpo(i)).not.toHaveProperty('language');
  });
});
