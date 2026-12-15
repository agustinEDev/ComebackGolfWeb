import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../http/api.js', async () => ({
  segmento: (await vi.importActual('../http/rutaDeLaApi')).segmento,
  default: vi.fn(),
}));

const { default: apiRequest } = await import('../http/api.js');
const { default: ApiPersonalInvitationRepository } =
  await import('./ApiPersonalInvitationRepository');

describe('ApiPersonalInvitationRepository', () => {
  beforeEach(() => vi.clearAllMocks());

  it('POST /competitions/{id}/invitations/personal con su nombre', async () => {
    apiRequest.mockResolvedValue({
      id: 'i1',
      invitee_name: 'Juan',
      invitee_email: null,
    });
    const r = await new ApiPersonalInvitationRepository().send('c1', 'Juan');
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/competitions/c1/invitations/personal',
      { method: 'POST', body: JSON.stringify({ invitee_name: 'Juan' }) },
    );
    expect(r).toEqual({ id: 'i1', inviteeName: 'Juan' });
  });

  it('el id del torneo va como un segmento', async () => {
    await expect(
      new ApiPersonalInvitationRepository().send('a/b', 'Juan'),
    ).rejects.toThrow();
    expect(apiRequest).not.toHaveBeenCalled();
  });
});
