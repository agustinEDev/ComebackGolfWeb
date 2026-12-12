import { describe, it, expect, vi, beforeEach } from 'vitest';
import SubmitQuickMatchProxyHoleScoreUseCase from './SubmitQuickMatchProxyHoleScoreUseCase';

describe('SubmitQuickMatchProxyHoleScoreUseCase', () => {
  let useCase;
  let mockRepo;

  beforeEach(() => {
    mockRepo = {
      submitProxyHoleScore: vi.fn().mockResolvedValue({
        hole_number: 3,
        participant_id: 'p-2',
        score: 6,
        recorded_by_participant_id: 'p-1',
      }),
    };
    useCase = new SubmitQuickMatchProxyHoleScoreUseCase({
      quickMatchRepository: mockRepo,
    });
  });

  it('exige repositorio', () => {
    expect(() => new SubmitQuickMatchProxyHoleScoreUseCase({})).toThrow(
      'requires quickMatchRepository',
    );
  });

  it('exige partida, jugador y hoyo', async () => {
    await expect(useCase.execute('qm-1', '', 3, 4)).rejects.toThrow(
      'are required',
    );
  });

  it('devuelve lo que contestó el servidor, aunque no sea lo enviado', async () => {
    // Con un hueco que cambió de manos, el servidor contesta 200 con el golpe
    // que ya había: ese es el que se pinta
    const golpe = await useCase.execute('qm-1', 'p-2', 3, 4);

    expect(golpe).toEqual(
      expect.objectContaining({
        holeNumber: 3,
        participantId: 'p-2',
        score: 6,
      }),
    );
  });

  it('manda la hora a la que se anotó cuando la hay', async () => {
    await useCase.execute('qm-1', 'slot-1', 3, 4, {
      annotatedAt: '2026-12-12T10:00:00.000Z',
    });

    expect(mockRepo.submitProxyHoleScore).toHaveBeenCalledWith(
      'qm-1',
      'slot-1',
      3,
      4,
      { annotatedAt: '2026-12-12T10:00:00.000Z' },
    );
  });

  it('sin hora, la opción va igual: lo decide el repositorio', async () => {
    await useCase.execute('qm-1', 'p-2', 3, 4);

    expect(mockRepo.submitProxyHoleScore).toHaveBeenCalledWith(
      'qm-1',
      'p-2',
      3,
      4,
      { annotatedAt: undefined },
    );
  });
});
