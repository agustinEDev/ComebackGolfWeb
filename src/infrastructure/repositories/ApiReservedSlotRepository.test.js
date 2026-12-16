import { describe, it, expect, vi, beforeEach } from 'vitest';
import ApiReservedSlotRepository from './ApiReservedSlotRepository';

vi.mock('../http/api.js', async () => ({
  segmento: (await vi.importActual('../http/rutaDeLaApi')).segmento,
  default: vi.fn(),
}));

import apiRequest from '../http/api.js';

/**
 * Los sitios de una partida rápida: preparar, confirmar y quitar los del
 * asistente (ADR-067); liberar y poner equipo a quien entró (ADR-066).
 */
describe('ApiReservedSlotRepository', () => {
  let repo;
  beforeEach(() => {
    vi.clearAllMocks();
    repo = new ApiReservedSlotRepository();
  });

  const cuerpo = () => JSON.parse(apiRequest.mock.calls[0][1].body);

  it('preparar un sitio: POST …/participants/slot con el id de la web', async () => {
    await repo.reserve('q1', 'p1');
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/quick-matches/q1/participants/slot',
      { method: 'POST', body: JSON.stringify({ participant_id: 'p1' }) },
    );
  });

  it('confirmarlo: PATCH …/participants/{id}/slot con nombre, barra y equipo', async () => {
    await repo.confirm('q1', 'p1', {
      firstName: 'Juan',
      lastName: null,
      teeColor: 'YELLOW',
      teeGender: 'MALE',
      team: 'A',
    });
    expect(apiRequest.mock.calls[0][0]).toBe(
      '/api/v1/quick-matches/q1/participants/p1/slot',
    );
    expect(apiRequest.mock.calls[0][1].method).toBe('PATCH');
    expect(cuerpo()).toEqual({
      first_name: 'Juan',
      last_name: null,
      tee_color: 'YELLOW',
      tee_gender: 'MALE',
      team: 'A',
    });
  });

  it('quitar un sitio: DELETE …/participants/{id}', async () => {
    await repo.remove('q1', 'p1');
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/quick-matches/q1/participants/p1',
      { method: 'DELETE' },
    );
  });

  it('un sitio con un id raro no sale de su segmento', async () => {
    await expect(repo.remove('q1', '../x')).rejects.toThrow();
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it('preparar en parejas lleva su equipo', async () => {
    apiRequest.mockResolvedValue({});
    await repo.reserve('q1', 'p1', 'B');
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/quick-matches/q1/participants/slot',
      {
        method: 'POST',
        body: JSON.stringify({ participant_id: 'p1', team: 'B' }),
      },
    );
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
