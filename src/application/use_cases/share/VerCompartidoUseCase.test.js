import { describe, it, expect, vi } from 'vitest';
import VerCompartidoUseCase from './VerCompartidoUseCase';
import { CompartidoError } from '../../../domain/value_objects/Compartido';

/**
 *   #   | caso                              | qué pasa
 *   ----|-----------------------------------|--------------------------------
 *   U1  | un token bueno                    | la ficha del repositorio
 *   U2  | un token sin la forma de uno      | NOT_FOUND sin preguntar
 *   U3  | sin repositorio                   | no se construye
 */
const TOKEN = 'AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';

describe('VerCompartidoUseCase', () => {
  it('U1: la ficha del repositorio', async () => {
    const compartidoRepository = {
      ver: vi.fn().mockResolvedValue({ estado: 'OK' }),
    };
    const uc = new VerCompartidoUseCase({ compartidoRepository });
    await expect(uc.execute(TOKEN)).resolves.toEqual({ estado: 'OK' });
    expect(compartidoRepository.ver).toHaveBeenCalledWith(TOKEN);
  });

  it.each([['malo'], [''], [undefined], [`${TOKEN}/x`]])(
    'U2: %p no se pregunta',
    async (token) => {
      const compartidoRepository = { ver: vi.fn() };
      const uc = new VerCompartidoUseCase({ compartidoRepository });
      const error = await uc.execute(token).catch((e) => e);
      expect(error).toBeInstanceOf(CompartidoError);
      expect(error.problem).toBe('NOT_FOUND');
      expect(compartidoRepository.ver).not.toHaveBeenCalled();
    },
  );

  it('U3: necesita su repositorio', () => {
    expect(() => new VerCompartidoUseCase({})).toThrow();
  });
});
