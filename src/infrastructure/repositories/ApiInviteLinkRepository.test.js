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

  it('ya no hay /claim («¿Eres Juan?» se quitó, ADR-067)', () => {
    expect(repo.claim).toBeUndefined();
  });

  it('el enlace personal se pide con personal_for (ADR-067)', async () => {
    apiRequest.mockResolvedValue({ id: 'l1', url: 'u', personal_for: 'p9' });
    const mio = await repo.getMine('QUICK_MATCH', 'q1', 'p9');
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/invite-links', {
      method: 'POST',
      body: JSON.stringify({
        target_kind: 'QUICK_MATCH',
        target_id: 'q1',
        personal_for: 'p9',
      }),
    });
    expect(mio.personalFor).toBe('p9');
  });

  it('el de grupo, sin personal_for', async () => {
    apiRequest.mockResolvedValue({ id: 'l1', url: 'u' });
    await repo.getMine('COMPETITION', 'c1');
    expect(JSON.parse(apiRequest.mock.calls[0][1].body)).toEqual({
      target_kind: 'COMPETITION',
      target_id: 'c1',
    });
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
    ['getMine', ['QUICK_MATCH', 'q1', 'p9']],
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
