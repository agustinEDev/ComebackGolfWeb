import { describe, it, expect, vi } from 'vitest';
import RequestReauthenticationCodeUseCase from './RequestReauthenticationCodeUseCase';

describe('RequestReauthenticationCodeUseCase (ADR-061)', () => {
  it('Dado un repositorio, Cuando pide el código, Entonces se lo pide a él y devuelve cuánto dura', async () => {
    const authRepository = {
      requestReauthenticationCode: vi
        .fn()
        .mockResolvedValue({ expiresIn: 600 }),
    };

    const resultado = await new RequestReauthenticationCodeUseCase({
      authRepository,
    }).execute();

    expect(authRepository.requestReauthenticationCode).toHaveBeenCalledTimes(1);
    expect(resultado).toEqual({ expiresIn: 600 });
  });

  it('Dado que la API falla, Cuando pide el código, Entonces el fallo llega tal cual (con su código)', async () => {
    const fallo = Object.assign(new Error('x'), {
      errorCode: 'REAUTHENTICATION_NEEDS_VERIFIED_EMAIL',
    });
    const authRepository = {
      requestReauthenticationCode: vi.fn().mockRejectedValue(fallo),
    };

    await expect(
      new RequestReauthenticationCodeUseCase({ authRepository }).execute(),
    ).rejects.toBe(fallo);
  });

  it('Sin repositorio no se construye', () => {
    expect(() => new RequestReauthenticationCodeUseCase({})).toThrow();
  });
});
