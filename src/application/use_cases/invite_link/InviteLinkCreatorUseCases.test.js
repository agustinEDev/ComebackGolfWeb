import { describe, it, expect, vi } from 'vitest';
import GetMyInviteLinkUseCase from './GetMyInviteLinkUseCase';
import RotateInviteLinkUseCase from './RotateInviteLinkUseCase';
import SetInviteLinkApprovalUseCase from './SetInviteLinkApprovalUseCase';

/**
 *   #   | caso                                     | qué pasa
 *   ----|------------------------------------------|-----------------------------
 *   O1  | obtener el de un torneo                  | getMine(COMPETITION, id)
 *   O2  | destino que no es torneo ni partida      | lanza sin llamar
 *   O3  | sin id de destino                        | lanza sin llamar
 *   O4  | sacar otro con su id                     | rotate
 *   O5  | sacar otro sin id                        | lanza sin llamar
 *   O6  | aprobación con un booleano               | setApproval(id, valor)
 *   O7  | aprobación con algo que no es booleano   | lanza sin llamar
 *   O8  | sin repositorio                          | no se construye
 */
const repo = () => ({
  getMine: vi.fn().mockResolvedValue({ id: 'l1' }),
  rotate: vi.fn().mockResolvedValue({ id: 'l2' }),
  setApproval: vi.fn().mockResolvedValue({ id: 'l1', approvedCount: 1 }),
});
const con = (Clase, r) => new Clase({ inviteLinkRepository: r });

describe('casos de uso del creador del enlace', () => {
  it('O1: obtener el de un torneo', async () => {
    const r = repo();
    await expect(
      con(GetMyInviteLinkUseCase, r).execute('COMPETITION', 'c1'),
    ).resolves.toEqual({ id: 'l1' });
    expect(r.getMine).toHaveBeenCalledWith('COMPETITION', 'c1', null);
  });

  it('O1b: el personal de un hueco o una invitación (ADR-067)', async () => {
    const r = repo();
    await con(GetMyInviteLinkUseCase, r).execute('QUICK_MATCH', 'q1', 'p9');
    expect(r.getMine).toHaveBeenCalledWith('QUICK_MATCH', 'q1', 'p9');
  });

  it('O1c: un personalFor que no es texto no se pide', async () => {
    const r = repo();
    await expect(
      con(GetMyInviteLinkUseCase, r).execute('QUICK_MATCH', 'q1', 7),
    ).rejects.toThrow();
    expect(r.getMine).not.toHaveBeenCalled();
  });

  it('O2: un destino que no existe no se pide', async () => {
    const r = repo();
    await expect(
      con(GetMyInviteLinkUseCase, r).execute('OTRA', 'c1'),
    ).rejects.toThrow();
    expect(r.getMine).not.toHaveBeenCalled();
  });

  it('O3: sin id de destino no se pide', async () => {
    const r = repo();
    await expect(
      con(GetMyInviteLinkUseCase, r).execute('QUICK_MATCH', ''),
    ).rejects.toThrow();
    expect(r.getMine).not.toHaveBeenCalled();
  });

  it('O4: sacar otro con su id', async () => {
    const r = repo();
    await expect(
      con(RotateInviteLinkUseCase, r).execute('l1'),
    ).resolves.toEqual({ id: 'l2' });
    expect(r.rotate).toHaveBeenCalledWith('l1');
  });

  it('O5: sacar otro sin id no llama', async () => {
    const r = repo();
    await expect(
      con(RotateInviteLinkUseCase, r).execute(undefined),
    ).rejects.toThrow();
    expect(r.rotate).not.toHaveBeenCalled();
  });

  it('O6: la aprobación con su valor', async () => {
    const r = repo();
    await expect(
      con(SetInviteLinkApprovalUseCase, r).execute('l1', false),
    ).resolves.toEqual({ id: 'l1', approvedCount: 1 });
    expect(r.setApproval).toHaveBeenCalledWith('l1', false);
  });

  it.each([['true'], [1], [undefined]])(
    'O7: aprobación %p no llama',
    async (valor) => {
      const r = repo();
      await expect(
        con(SetInviteLinkApprovalUseCase, r).execute('l1', valor),
      ).rejects.toThrow();
      expect(r.setApproval).not.toHaveBeenCalled();
    },
  );

  it.each([
    [GetMyInviteLinkUseCase],
    [RotateInviteLinkUseCase],
    [SetInviteLinkApprovalUseCase],
  ])('O8: %o necesita su repositorio', (Clase) => {
    expect(() => new Clase({})).toThrow();
  });
});
