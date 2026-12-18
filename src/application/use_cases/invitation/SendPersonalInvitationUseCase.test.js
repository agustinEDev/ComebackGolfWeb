import { describe, it, expect, vi } from 'vitest';
import SendPersonalInvitationUseCase from './SendPersonalInvitationUseCase';

// Invitar a alguien a un torneo por WhatsApp (ADR-067; R11): solo su nombre
describe('SendPersonalInvitationUseCase', () => {
  const repo = () => ({
    send: vi.fn().mockResolvedValue({ id: 'i1', inviteeName: 'Juan' }),
  });

  it('crea la invitación con el nombre, sin espacios de más', async () => {
    const r = repo();
    const uc = new SendPersonalInvitationUseCase({
      personalInvitationRepository: r,
    });
    await expect(uc.execute('c1', '  Juan Pérez ')).resolves.toEqual({
      id: 'i1',
      inviteeName: 'Juan',
    });
    expect(r.send).toHaveBeenCalledWith('c1', 'Juan Pérez');
  });

  it.each([
    ['sin torneo', '', 'Juan'],
    ['sin nombre', 'c1', '   '],
    ['un nombre que no es texto', 'c1', 7],
    ['un nombre de más de 100', 'c1', 'x'.repeat(101)],
  ])('%s: no se pide', async (_caso, id, nombre) => {
    const r = repo();
    const uc = new SendPersonalInvitationUseCase({
      personalInvitationRepository: r,
    });
    await expect(uc.execute(id, nombre)).rejects.toThrow();
    expect(r.send).not.toHaveBeenCalled();
  });

  it('necesita su repositorio', () => {
    expect(() => new SendPersonalInvitationUseCase({})).toThrow();
  });
});
