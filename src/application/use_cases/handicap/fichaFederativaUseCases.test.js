import { describe, it, expect, vi } from 'vitest';
import ListRfegCandidatesUseCase from './ListRfegCandidatesUseCase';
import ConfirmRfegRecordUseCase from './ConfirmRfegRecordUseCase';
import UnlinkRfegRecordUseCase from './UnlinkRfegRecordUseCase';
import DeclareNotFederatedUseCase from './DeclareNotFederatedUseCase';

/** La ficha de la RFEG (23 dic 2026). Las reglas las aplica el servidor. */
describe('Casos de uso de la ficha federativa', () => {
  it.each([
    [ListRfegCandidatesUseCase, 'listRfegCandidates'],
    [UnlinkRfegRecordUseCase, 'unlinkRfegRecord'],
    [DeclareNotFederatedUseCase, 'declareNotFederated'],
  ])('U1: %o delega en el repositorio', async (CasoDeUso, metodo) => {
    const respuesta = { cualquier: 'cosa' };
    const handicapRepository = {
      [metodo]: vi.fn().mockResolvedValue(respuesta),
    };

    const resultado = await new CasoDeUso({ handicapRepository }).execute();

    expect(handicapRepository[metodo]).toHaveBeenCalledTimes(1);
    expect(handicapRepository[metodo]).toHaveBeenCalledWith();
    expect(resultado).toBe(respuesta);
  });

  it('U2: confirmar manda la licencia, sin espacios alrededor', async () => {
    const usuario = { id: 'u1' };
    const handicapRepository = {
      confirmRfegRecord: vi.fn().mockResolvedValue(usuario),
    };

    const resultado = await new ConfirmRfegRecordUseCase({
      handicapRepository,
    }).execute({ licence: ' GC01234567 ' });

    expect(handicapRepository.confirmRfegRecord).toHaveBeenCalledWith(
      'GC01234567',
    );
    expect(resultado).toBe(usuario);
  });

  it.each([[undefined], [null], [''], ['   '], [1234567]])(
    'U3: sin licencia (%j) no se pregunta al servidor',
    async (licence) => {
      const handicapRepository = { confirmRfegRecord: vi.fn() };

      await expect(
        new ConfirmRfegRecordUseCase({ handicapRepository }).execute({
          licence,
        }),
      ).rejects.toThrow('Licence is required');
      expect(handicapRepository.confirmRfegRecord).not.toHaveBeenCalled();
    },
  );

  it('U4: el fallo del repositorio llega a quien llama', async () => {
    const fallo = Object.assign(new Error('no'), { status: 400 });
    const handicapRepository = {
      confirmRfegRecord: vi.fn().mockRejectedValue(fallo),
    };

    await expect(
      new ConfirmRfegRecordUseCase({ handicapRepository }).execute({
        licence: 'GC01234567',
      }),
    ).rejects.toBe(fallo);
  });
});
