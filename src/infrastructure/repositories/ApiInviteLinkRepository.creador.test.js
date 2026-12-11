import { describe, it, expect, vi, beforeEach } from 'vitest';
import ApiInviteLinkRepository from './ApiInviteLinkRepository';
import { InviteLinkError } from '../../domain/value_objects/InviteLink';

vi.mock('../http/api.js', async () => ({
  segmento: (await vi.importActual('../http/rutaDeLaApi')).segmento,
  default: vi.fn(),
}));

import apiRequest from '../http/api.js';

const RESPUESTA = {
  id: 'l1',
  target_kind: 'COMPETITION',
  target_id: 'c1',
  token: 'tok',
  url: 'https://x/i/tok',
  requires_approval: false,
};

/**
 * Las llamadas del creador del enlace (ADR-066): obtenerlo (o crearlo), sacar
 * otro, anularlo y la aprobación de cada entrada.
 */
describe('ApiInviteLinkRepository (creador)', () => {
  let repo;
  beforeEach(() => {
    vi.clearAllMocks();
    repo = new ApiInviteLinkRepository();
  });

  it('obtener el mío es un POST con su destino', async () => {
    apiRequest.mockResolvedValue(RESPUESTA);
    const enlace = await repo.getMine('COMPETITION', 'c1');
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/invite-links', {
      method: 'POST',
      body: JSON.stringify({ target_kind: 'COMPETITION', target_id: 'c1' }),
    });
    expect(enlace).toMatchObject({ id: 'l1', url: 'https://x/i/tok' });
  });

  it('sacar otro es un POST a /rotate de su id, codificado', async () => {
    apiRequest.mockResolvedValue({ ...RESPUESTA, id: 'l2' });
    const enlace = await repo.rotate('l 1');
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/invite-links/l%201/rotate',
      { method: 'POST' },
    );
    expect(enlace.id).toBe('l2');
  });

  it('anular es un POST a /revoke, sin nada que devolver', async () => {
    apiRequest.mockResolvedValue(null);
    await expect(repo.revoke('l1')).resolves.toBeUndefined();
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/invite-links/l1/revoke', {
      method: 'POST',
    });
  });

  it('la aprobación manda su valor y devuelve cuántas entraron', async () => {
    apiRequest.mockResolvedValue({ ...RESPUESTA, approved_count: 2 });
    const enlace = await repo.setApproval('l1', false);
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/invite-links/l1/approval',
      { method: 'POST', body: JSON.stringify({ requires_approval: false }) },
    );
    expect(enlace.approvedCount).toBe(2);
  });

  it('un fallo sale como InviteLinkError con su problema', async () => {
    apiRequest.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 429,
        errorCode: 'INVITE_LINK_LIMIT_REACHED',
        deLaApi: true,
      }),
    );
    const error = await repo.getMine('COMPETITION', 'c1').catch((e) => e);
    expect(error).toBeInstanceOf(InviteLinkError);
    expect(error.problem).toBe('LIMIT_REACHED');
  });
});
