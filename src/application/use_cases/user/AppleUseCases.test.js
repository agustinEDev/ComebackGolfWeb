import { describe, it, expect, vi } from 'vitest';
import AppleLoginUseCase from './AppleLoginUseCase';
import LinkAppleAccountUseCase from './LinkAppleAccountUseCase';
import UnlinkAppleAccountUseCase from './UnlinkAppleAccountUseCase';

/**
 * Los casos de uso de Apple (ADR-016), con el repositorio de mentira.
 *
 *   #   caso                                   | se espera
 *   ----|----------------------------------------|----------------------------------------------
 *   U1  sin repositorio                         | lanza al construir
 *   U2  login con ticket                        | appleLogin(ticket recortado, nonce)
 *   U3  login con el código nativo              | appleNativeLogin, con el nombre
 *   U4  sin nonce                               | lanza sin llamar al repositorio
 *   U5  sin ticket ni código                    | lanza sin llamar al repositorio
 *   U6  vincular con ticket / con código        | linkAppleAccount / linkAppleNativeAccount
 *   U7  desvincular                             | unlinkAppleAccount
 *   U8  nativo con identityToken (entrar, vincular) | pasa el token al repositorio
 */
const NONCE = 'n'.repeat(43);
const repositorio = () => ({
  appleLogin: vi.fn().mockResolvedValue({ nameMissing: false }),
  appleNativeLogin: vi.fn().mockResolvedValue({ nameMissing: true }),
  linkAppleAccount: vi.fn().mockResolvedValue({ provider: 'apple' }),
  linkAppleNativeAccount: vi.fn().mockResolvedValue({ provider: 'apple' }),
  unlinkAppleAccount: vi.fn().mockResolvedValue({ provider: 'apple' }),
});

describe('casos de uso de Apple', () => {
  it.each([
    AppleLoginUseCase,
    LinkAppleAccountUseCase,
    UnlinkAppleAccountUseCase,
  ])('U1 %o sin repositorio lanza', (Caso) => {
    expect(() => new Caso({})).toThrow(/authRepository/);
  });

  it('U2 login con ticket', async () => {
    const repo = repositorio();
    await new AppleLoginUseCase({ authRepository: repo }).execute({
      ticket: ' t ',
      nonce: NONCE,
    });
    expect(repo.appleLogin).toHaveBeenCalledWith('t', NONCE);
    expect(repo.appleNativeLogin).not.toHaveBeenCalled();
  });

  it('U3 login con el código de la hoja nativa', async () => {
    const repo = repositorio();
    const r = await new AppleLoginUseCase({ authRepository: repo }).execute({
      authorizationCode: 'c',
      nonce: NONCE,
      givenName: 'Ana',
      familyName: 'Pérez',
    });
    expect(repo.appleNativeLogin).toHaveBeenCalledWith({
      authorizationCode: 'c',
      nonce: NONCE,
      givenName: 'Ana',
      familyName: 'Pérez',
    });
    expect(r.nameMissing).toBe(true);
    expect(repo.appleLogin).not.toHaveBeenCalled();
  });

  it.each([
    ['sin nonce', { ticket: 't' }, /Nonce/],
    ['nonce que no es texto', { ticket: 't', nonce: 5 }, /Nonce/],
    ['sin ticket ni código', { nonce: NONCE }, /Ticket or authorization code/],
    ['ticket vacío', { ticket: '  ', nonce: NONCE }, /Ticket/],
    ['sin nada', undefined, /Nonce/],
  ])(
    'U4-U5 login %s: lanza sin preguntar',
    async (_caso, credencial, error) => {
      const repo = repositorio();
      await expect(
        new AppleLoginUseCase({ authRepository: repo }).execute(credencial),
      ).rejects.toThrow(error);
      await expect(
        new LinkAppleAccountUseCase({ authRepository: repo }).execute(
          credencial,
        ),
      ).rejects.toThrow(error);
      for (const metodo of Object.values(repo))
        expect(metodo).not.toHaveBeenCalled();
    },
  );

  it('U6 vincular con ticket y con código', async () => {
    const repo = repositorio();
    const caso = new LinkAppleAccountUseCase({ authRepository: repo });
    await caso.execute({ ticket: 't', nonce: NONCE });
    expect(repo.linkAppleAccount).toHaveBeenCalledWith('t', NONCE);
    await caso.execute({ authorizationCode: ' c ', nonce: NONCE });
    expect(repo.linkAppleNativeAccount).toHaveBeenCalledWith({
      authorizationCode: 'c',
      nonce: NONCE,
    });
  });

  it('U8 Dado el identityToken de la hoja, Cuando entra o vincula, Entonces llega al repositorio', async () => {
    const repo = repositorio();
    const credencial = {
      authorizationCode: 'c',
      nonce: NONCE,
      identityToken: 'jwt',
    };

    await new AppleLoginUseCase({ authRepository: repo }).execute(credencial);
    await new LinkAppleAccountUseCase({ authRepository: repo }).execute(
      credencial,
    );

    expect(repo.appleNativeLogin.mock.calls[0][0].identityToken).toBe('jwt');
    expect(repo.linkAppleNativeAccount.mock.calls[0][0].identityToken).toBe(
      'jwt',
    );
  });

  it('U7 desvincular', async () => {
    const repo = repositorio();
    await expect(
      new UnlinkAppleAccountUseCase({ authRepository: repo }).execute(),
    ).resolves.toEqual({ provider: 'apple' });
    expect(repo.unlinkAppleAccount).toHaveBeenCalledOnce();
  });
});
