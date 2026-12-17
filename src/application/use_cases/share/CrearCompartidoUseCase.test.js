import { describe, it, expect, vi } from 'vitest';
import CrearCompartidoUseCase from './CrearCompartidoUseCase';
import ImagenDelCompartidoUseCase from './ImagenDelCompartidoUseCase';
import { CompartidoError } from '../../../domain/value_objects/Compartido';

/**
 *   #   | caso                                       | qué pasa
 *   ----|--------------------------------------------|--------------------------------
 *   U1  | crear con un tema de la imagen             | lo crea el repositorio, tal cual
 *   U2  | un tema que no es claro ni oscuro          | se pide en claro
 *   U3  | la imagen de un tema                       | la descarga el repositorio
 *   U4  | una ruta que no es la de una imagen        | UNKNOWN sin pedirla
 *   U5  | sin repositorio                            | no se construyen
 */
const PETICION = {
  kind: 'SCORECARD',
  scope: 'QUICK_MATCH',
  targetId: 'q1',
  subjectId: 'p1',
  theme: 'dark',
  language: 'es',
  timeZone: 'Europe/Madrid',
};
const RUTA =
  '/api/v1/shares/AbCdEfGhIjKlMnOpQrStUvWxYz012-_9/image/v1/dark.png';

describe('CrearCompartidoUseCase', () => {
  it('U1: lo crea el repositorio', async () => {
    const compartidoRepository = {
      crear: vi.fn().mockResolvedValue({ url: 'u' }),
    };
    const uc = new CrearCompartidoUseCase({ compartidoRepository });
    await expect(uc.execute(PETICION)).resolves.toEqual({ url: 'u' });
    expect(compartidoRepository.crear).toHaveBeenCalledWith(PETICION);
  });

  it('U2: un tema raro se pide en claro', async () => {
    const compartidoRepository = { crear: vi.fn().mockResolvedValue({}) };
    await new CrearCompartidoUseCase({ compartidoRepository }).execute({
      ...PETICION,
      theme: 'sepia',
    });
    expect(compartidoRepository.crear).toHaveBeenCalledWith({
      ...PETICION,
      theme: 'light',
    });
  });

  it('U5: necesita su repositorio', () => {
    expect(() => new CrearCompartidoUseCase({})).toThrow();
    expect(() => new ImagenDelCompartidoUseCase({})).toThrow();
  });
});

describe('ImagenDelCompartidoUseCase', () => {
  it('U3: la descarga el repositorio', async () => {
    const png = new globalThis.Blob(['x']);
    const compartidoRepository = { imagen: vi.fn().mockResolvedValue(png) };
    const uc = new ImagenDelCompartidoUseCase({ compartidoRepository });
    await expect(uc.execute(RUTA)).resolves.toBe(png);
    expect(compartidoRepository.imagen).toHaveBeenCalledWith(RUTA);
  });

  it.each([['/api/v1/avatars/x.png'], ['https://evil.test/x.png'], [null]])(
    'U4: %p no se pide',
    async (ruta) => {
      const compartidoRepository = { imagen: vi.fn() };
      const error = await new ImagenDelCompartidoUseCase({
        compartidoRepository,
      })
        .execute(ruta)
        .catch((e) => e);
      expect(error).toBeInstanceOf(CompartidoError);
      expect(error.problem).toBe('UNKNOWN');
      expect(compartidoRepository.imagen).not.toHaveBeenCalled();
    },
  );
});
