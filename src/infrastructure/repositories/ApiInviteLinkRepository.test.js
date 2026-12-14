import { describe, it, expect, vi, beforeEach } from 'vitest';
import ApiInviteLinkRepository from './ApiInviteLinkRepository';
import { InviteLinkError } from '../../domain/value_objects/InviteLink';

vi.mock('../http/api.js', async () => ({
  segmento: (await vi.importActual('../http/rutaDeLaApi')).segmento,
  default: vi.fn(),
}));

import apiRequest from '../http/api.js';

const TOKEN = 'AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_';

/**
 * El repositorio de los enlaces: las tres llamadas de quien recibe uno (vista
 * previa, entrar, ocupar un hueco), por `apiRequest` (con su sesión y su CSRF),
 * y los errores convertidos en un `InviteLinkError` con su problema.
 */
describe('ApiInviteLinkRepository', () => {
  let repo;
  beforeEach(() => {
    vi.clearAllMocks();
    repo = new ApiInviteLinkRepository();
  });

  it('la vista previa es un GET de su token, a camelCase', async () => {
    apiRequest.mockResolvedValue({ state: 'OPEN', token: TOKEN });
    const vista = await repo.preview(TOKEN);
    expect(apiRequest).toHaveBeenCalledWith(`/api/v1/invite-links/${TOKEN}`);
    expect(vista).toMatchObject({ state: 'OPEN', token: TOKEN });
  });

  it('entrar es un POST a /join, sin cuerpo', async () => {
    apiRequest.mockResolvedValue({
      target_kind: 'COMPETITION',
      target_id: 'c1',
      already_in: false,
    });
    const r = await repo.join(TOKEN);
    expect(apiRequest).toHaveBeenCalledWith(
      `/api/v1/invite-links/${TOKEN}/join`,
      { method: 'POST' },
    );
    expect(r).toEqual({
      targetKind: 'COMPETITION',
      targetId: 'c1',
      alreadyIn: false,
      pendingApproval: false,
    });
  });

  it('ocupar un hueco es un POST a /claim con su participant_id', async () => {
    apiRequest.mockResolvedValue({
      target_kind: 'QUICK_MATCH',
      target_id: 'q1',
      already_in: false,
    });
    await repo.claim(TOKEN, 'p1');
    expect(apiRequest).toHaveBeenCalledWith(
      `/api/v1/invite-links/${TOKEN}/claim`,
      { method: 'POST', body: JSON.stringify({ participant_id: 'p1' }) },
    );
  });

  it.each([['a/b'], ['..']])(
    'el token va como un segmento: «%s» no llega a pedirse',
    async (token) => {
      const error = await repo.preview(token).catch((e) => e);
      expect(error).toBeInstanceOf(InviteLinkError);
      expect(apiRequest).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['preview', [TOKEN]],
    ['join', [TOKEN]],
    ['claim', [TOKEN, 'p1']],
  ])(
    '%s: un error de la API sale con su problema y su causa',
    async (metodo, args) => {
      const causa = Object.assign(new Error('409'), {
        status: 409,
        errorCode: 'INVITE_LINK_NOT_AVAILABLE',
        data: { reason: 'FULL' },
        deLaApi: true,
      });
      apiRequest.mockRejectedValue(causa);
      const error = await repo[metodo](...args).catch((e) => e);
      expect(error).toBeInstanceOf(InviteLinkError);
      expect(error.problem).toBe('FULL');
      expect(error.cause).toBe(causa);
    },
  );
});
