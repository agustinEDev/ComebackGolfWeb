import { describe, it, expect, vi, beforeEach } from 'vitest';
import ApiReservedSlotRepository from './ApiReservedSlotRepository';

vi.mock('../http/api.js', async () => ({
  segmento: (await vi.importActual('../http/rutaDeLaApi')).segmento,
  default: vi.fn(),
}));

import apiRequest from '../http/api.js';

/** Liberar un hueco y poner equipo a quien entró por el enlace (ADR-066). */
describe('ApiReservedSlotRepository', () => {
  let repo;
  beforeEach(() => {
    vi.clearAllMocks();
    repo = new ApiReservedSlotRepository();
  });

  it('liberar es un POST a /release del participante', async () => {
    apiRequest.mockResolvedValue({ id: 'q1' });
    await expect(repo.release('q1', 'p 1')).resolves.toBeUndefined();
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/quick-matches/q1/participants/p%201/release',
      { method: 'POST' },
    );
  });

  it('el equipo es un PUT con su letra', async () => {
    apiRequest.mockResolvedValue({ id: 'q1' });
    await expect(repo.setTeam('q1', 'p1', 'B')).resolves.toBeUndefined();
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/quick-matches/q1/participants/p1/team',
      { method: 'PUT', body: JSON.stringify({ team: 'B' }) },
    );
  });

  it('un fallo llega tal cual', async () => {
    const fallo = Object.assign(new Error('x'), { status: 409 });
    apiRequest.mockRejectedValue(fallo);
    await expect(repo.release('q1', 'p1')).rejects.toBe(fallo);
  });
});
