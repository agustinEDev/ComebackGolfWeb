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
 *   U3  | entrar                                | join, solo con el token
 *   U4  | (ADR-067) ya no se ocupa un hueco     | ni con un participantId se llama a otra cosa
 *   U5  | entrar con un token sin forma         | NOT_FOUND sin llamar
 *   U6  | sin repositorio                       | no se construye
 */
const repo = () => ({
  preview: vi.fn().mockResolvedValue({ state: 'OPEN' }),
  join: vi.fn().mockResolvedValue({ alreadyIn: false }),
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
  it('U3: entra, solo con el token', async () => {
    const r = repo();
    const uc = new JoinByInviteLinkUseCase({ inviteLinkRepository: r });
    await expect(uc.execute(TOKEN)).resolves.toEqual({ alreadyIn: false });
    expect(r.join).toHaveBeenCalledWith(TOKEN);
  });

  it('U4: lo que se le pase de más no cambia nada (ya no hay huecos que elegir)', async () => {
    const r = repo();
    const uc = new JoinByInviteLinkUseCase({ inviteLinkRepository: r });
    await uc.execute(TOKEN, { participantId: 'p1' });
    expect(r.join).toHaveBeenCalledWith(TOKEN);
    expect(r.join.mock.calls[0]).toHaveLength(1);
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
