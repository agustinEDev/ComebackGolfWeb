import { describe, it, expect, vi } from 'vitest';
import PreviewInviteLinkUseCase from './PreviewInviteLinkUseCase';
import JoinByInviteLinkUseCase from './JoinByInviteLinkUseCase';
import { InviteLinkError } from '../../../domain/value_objects/InviteLink';

const TOKEN = 'AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_';

/**
 *   #   | caso                                  | qué pasa
 *   ----|---------------------------------------|-------------------------------------
 *   U1  | vista previa de un token bueno        | la del repositorio
 *   U2  | token sin la forma de uno             | InviteLinkError NOT_FOUND sin llamar
 *   U3  | entrar sin hueco                      | join
 *   U4  | entrar con un hueco                   | claim con su participant_id
 *   U5  | entrar con un token sin forma         | NOT_FOUND sin llamar
 *   U6  | sin repositorio                       | no se construye
 */
const repo = () => ({
  preview: vi.fn().mockResolvedValue({ state: 'OPEN' }),
  join: vi.fn().mockResolvedValue({ alreadyIn: false }),
  claim: vi.fn().mockResolvedValue({ alreadyIn: true }),
});

describe('PreviewInviteLinkUseCase', () => {
  it('U1: la vista previa del repositorio', async () => {
    const r = repo();
    const uc = new PreviewInviteLinkUseCase({ inviteLinkRepository: r });
    await expect(uc.execute(TOKEN)).resolves.toEqual({ state: 'OPEN' });
    expect(r.preview).toHaveBeenCalledWith(TOKEN);
  });

  it.each([['nada'], [''], [undefined], [`${TOKEN}/x`]])(
    'U2: %p no se pregunta',
    async (token) => {
      const r = repo();
      const uc = new PreviewInviteLinkUseCase({ inviteLinkRepository: r });
      const error = await uc.execute(token).catch((e) => e);
      expect(error).toBeInstanceOf(InviteLinkError);
      expect(error.problem).toBe('NOT_FOUND');
      expect(r.preview).not.toHaveBeenCalled();
    },
  );

  it('U6: necesita su repositorio', () => {
    expect(() => new PreviewInviteLinkUseCase({})).toThrow();
  });
});

describe('JoinByInviteLinkUseCase', () => {
  it('U3: sin hueco, entra', async () => {
    const r = repo();
    const uc = new JoinByInviteLinkUseCase({ inviteLinkRepository: r });
    await expect(uc.execute(TOKEN)).resolves.toEqual({ alreadyIn: false });
    expect(r.join).toHaveBeenCalledWith(TOKEN);
    expect(r.claim).not.toHaveBeenCalled();
  });

  it('U4: con un hueco, lo ocupa', async () => {
    const r = repo();
    const uc = new JoinByInviteLinkUseCase({ inviteLinkRepository: r });
    await expect(uc.execute(TOKEN, { participantId: 'p1' })).resolves.toEqual({
      alreadyIn: true,
    });
    expect(r.claim).toHaveBeenCalledWith(TOKEN, 'p1');
    expect(r.join).not.toHaveBeenCalled();
  });

  it('U5: un token sin forma no se usa', async () => {
    const r = repo();
    const uc = new JoinByInviteLinkUseCase({ inviteLinkRepository: r });
    const error = await uc.execute('malo').catch((e) => e);
    expect(error.problem).toBe('NOT_FOUND');
    expect(r.join).not.toHaveBeenCalled();
  });

  it('U6: necesita su repositorio', () => {
    expect(() => new JoinByInviteLinkUseCase({})).toThrow();
  });
});
