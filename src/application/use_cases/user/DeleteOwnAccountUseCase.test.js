import { describe, it, expect, vi } from 'vitest';
import DeleteOwnAccountUseCase from './DeleteOwnAccountUseCase';
import RequestAccountDeletionCodeUseCase from './RequestAccountDeletionCodeUseCase';

/**
 * Eliminar la cuenta propia (1 dic 2026). Con contraseña o, si la cuenta no la
 * tiene (solo Google), con el código de 6 cifras que llega por correo.
 *
 *   #   | entrada                          | repositorio                    | resultado
 *   ----|----------------------------------|--------------------------------|-------------------
 *   D1  | { password }                     | deleteOwnAccount({password})   | lo que diga: 'deleted'
 *   D2  | { code: ' 123456 ' }             | deleteOwnAccount({code:'123456'})| 'deactivated'
 *   D3  | { password: '' }                 | no se llama                    | rechaza
 *   D4  | { code: '12345' } / '12a456'     | no se llama                    | rechaza
 *   D5  | { password, code } a la vez      | no se llama                    | rechaza
 *   D6  | nada                             | no se llama                    | rechaza
 *   D7  | el repositorio falla             | -                              | el mismo error
 *   C1  | pedir el código                  | requestAccountDeletionCode()   | nada
 *   C2  | sin repositorio                  | -                              | no se construye
 */
const repo = (resultado = 'deleted') => ({
  deleteOwnAccount: vi.fn().mockResolvedValue(resultado),
  requestAccountDeletionCode: vi.fn().mockResolvedValue(undefined),
});

describe('DeleteOwnAccountUseCase', () => {
  it('D1: con la contraseña, tal cual', async () => {
    const userRepository = repo('deleted');

    await expect(
      new DeleteOwnAccountUseCase({ userRepository }).execute({
        password: ' Secreta1! ',
      }),
    ).resolves.toBe('deleted');
    // La contraseña no se recorta: un espacio puede ser parte de ella
    expect(userRepository.deleteOwnAccount).toHaveBeenCalledWith({
      password: ' Secreta1! ',
    });
  });

  it('D2: con el código, sin espacios', async () => {
    const userRepository = repo('deactivated');

    await expect(
      new DeleteOwnAccountUseCase({ userRepository }).execute({
        code: ' 123456 ',
      }),
    ).resolves.toBe('deactivated');
    expect(userRepository.deleteOwnAccount).toHaveBeenCalledWith({
      code: '123456',
    });
  });

  it.each([
    ['D3', { password: '' }],
    ['D4', { code: '12345' }],
    ['D4', { code: '12a456' }],
    ['D5', { password: 'x', code: '123456' }],
    ['D6', {}],
    ['D6', undefined],
  ])('%s: sin una credencial válida no pregunta', async (_caso, entrada) => {
    const userRepository = repo();

    await expect(
      new DeleteOwnAccountUseCase({ userRepository }).execute(entrada),
    ).rejects.toThrow();
    expect(userRepository.deleteOwnAccount).not.toHaveBeenCalled();
  });

  it('D7: el error del repositorio sube tal cual', async () => {
    const fallo = Object.assign(new Error('x'), { status: 403 });
    const userRepository = {
      deleteOwnAccount: vi.fn().mockRejectedValue(fallo),
    };

    await expect(
      new DeleteOwnAccountUseCase({ userRepository }).execute({
        password: 'x',
      }),
    ).rejects.toBe(fallo);
  });

  it('C2: sin repositorio no se construye', () => {
    expect(() => new DeleteOwnAccountUseCase({})).toThrow();
    expect(() => new RequestAccountDeletionCodeUseCase({})).toThrow();
  });
});

describe('RequestAccountDeletionCodeUseCase', () => {
  it('C1: pide el código', async () => {
    const userRepository = repo();

    await expect(
      new RequestAccountDeletionCodeUseCase({ userRepository }).execute(),
    ).resolves.toBeUndefined();
    expect(userRepository.requestAccountDeletionCode).toHaveBeenCalledTimes(1);
  });
});
