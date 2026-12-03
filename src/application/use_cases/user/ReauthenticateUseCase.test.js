import { describe, it, expect, vi } from 'vitest';
import ReauthenticateUseCase from './ReauthenticateUseCase';

/**
 * Tabla de casos (BE #753, ADR-061)
 *
 *   #   credencial                         | se manda al repositorio
 *   R1  {password}                         | {password}
 *   R2  {code: '123456'}                   | {code}
 *   R3  {code: '000000'} (ceros delante)   | {code} tal cual, como texto
 *   R4  nada, {}, {password: ''}           | no pregunta (falta)
 *   R5  {password, code} (las dos)         | no pregunta (la API: 422)
 *   R6  código de 5 o 7, con letras, con   | no pregunta (la API: 422)
 *       espacios, dígitos no ASCII, número
 *   R7  contraseña que no es texto, sola o | no pregunta (no es «solo el código»)
 *       con un código válido
 */
const repositorio = () => ({
  reauthenticate: vi.fn().mockResolvedValue({ expiresIn: 300 }),
});

describe('ReauthenticateUseCase (BE #753, ADR-061)', () => {
  it('R1 Dada la contraseña, Cuando confirma, Entonces manda la contraseña', async () => {
    const authRepository = repositorio();

    const resultado = await new ReauthenticateUseCase({
      authRepository,
    }).execute({ password: 'Actual123!' });

    expect(authRepository.reauthenticate).toHaveBeenCalledWith({
      password: 'Actual123!',
    });
    expect(resultado).toEqual({ expiresIn: 300 });
  });

  it.each(['123456', '000000'])(
    'R2-R3 Dado el código %s, Cuando confirma, Entonces manda el código como texto',
    async (code) => {
      const authRepository = repositorio();

      await new ReauthenticateUseCase({ authRepository }).execute({ code });

      expect(authRepository.reauthenticate).toHaveBeenCalledWith({ code });
    },
  );

  it.each([
    ['nada', undefined],
    ['un objeto vacío', {}],
    ['la contraseña vacía', { password: '' }],
    ['el código vacío', { code: '' }],
    ['las dos', { password: 'Actual123!', code: '123456' }],
    ['un código de 5', { code: '12345' }],
    ['un código de 7', { code: '1234567' }],
    ['un código con letras', { code: '12a456' }],
    ['un código con espacios', { code: '123 45' }],
    ['dígitos no ASCII', { code: '١٢٣٤٥٦' }],
    ['un número', { code: 123456 }],
    ['una contraseña que no es texto', { password: 123456 }],
    [
      'una contraseña que no es texto con un código válido',
      { password: 123456, code: '123456' },
    ],
  ])(
    'R4-R6 Dado %s, Cuando confirma, Entonces no pregunta',
    async (_caso, credencial) => {
      const authRepository = repositorio();

      await expect(
        new ReauthenticateUseCase({ authRepository }).execute(credencial),
      ).rejects.toThrow();
      expect(authRepository.reauthenticate).not.toHaveBeenCalled();
    },
  );

  it('Sin repositorio no se construye', () => {
    expect(() => new ReauthenticateUseCase({})).toThrow();
  });
});
