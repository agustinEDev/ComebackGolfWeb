import { describe, it, expect, vi } from 'vitest';
import CancelEnrollmentRequestUseCase from './CancelEnrollmentRequestUseCase';

describe('CancelEnrollmentRequestUseCase', () => {
  it('retira la solicitud con su id', async () => {
    const repo = { cancel: vi.fn().mockResolvedValue(undefined) };
    await new CancelEnrollmentRequestUseCase({
      enrollmentRequestRepository: repo,
    }).execute('e-1');
    expect(repo.cancel).toHaveBeenCalledWith('e-1');
  });

  it.each([[undefined], [''], [3]])('sin id (%p) no llama', async (id) => {
    const repo = { cancel: vi.fn() };
    await expect(
      new CancelEnrollmentRequestUseCase({
        enrollmentRequestRepository: repo,
      }).execute(id),
    ).rejects.toThrow();
    expect(repo.cancel).not.toHaveBeenCalled();
  });

  it('necesita su repositorio', () => {
    expect(() => new CancelEnrollmentRequestUseCase({})).toThrow();
  });
});
