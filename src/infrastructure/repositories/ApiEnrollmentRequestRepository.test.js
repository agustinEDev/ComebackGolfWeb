import { describe, it, expect, vi } from 'vitest';
import ApiEnrollmentRequestRepository from './ApiEnrollmentRequestRepository';

vi.mock('../http/api.js', async () => ({
  segmento: (await vi.importActual('../http/rutaDeLaApi')).segmento,
  default: vi.fn(),
}));

import apiRequest from '../http/api.js';

describe('ApiEnrollmentRequestRepository', () => {
  it('retirar es un POST a /cancel de su id, codificado', async () => {
    apiRequest.mockResolvedValue({ id: 'e 1' });
    await expect(
      new ApiEnrollmentRequestRepository().cancel('e 1'),
    ).resolves.toBeUndefined();
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/enrollments/e%201/cancel',
      { method: 'POST' },
    );
  });
});
