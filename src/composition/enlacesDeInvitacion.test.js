import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../infrastructure/http/api.js', async () => ({
  segmento: (await vi.importActual('../infrastructure/http/rutaDeLaApi'))
    .segmento,
  default: vi.fn(),
}));

const { default: apiRequest } = await import('../infrastructure/http/api.js');
const {
  getFreshMyInviteLinkUseCase,
  getMyInviteLinkUseCase,
  releaseReservedSlotUseCase,
} = await import('./enlacesDeInvitacion');

/**
 * La caché de los enlaces personales, cableada al liberar (revisión de
 * CodeRabbit, PR #177): liberar un sitio olvida SOLO el enlace guardado de
 * ese sitio; los demás siguen saliendo de lo guardado.
 */
const pedidosDelEnlace = (sitio) =>
  apiRequest.mock.calls.filter(
    ([ruta, op]) =>
      ruta === '/api/v1/invite-links' && op.body.includes(`"${sitio}"`),
  ).length;

describe('enlacesDeInvitacion · liberar y la caché', () => {
  beforeEach(() => {
    apiRequest.mockReset();
    apiRequest.mockImplementation((ruta) =>
      Promise.resolve(
        ruta === '/api/v1/invite-links'
          ? { id: 'l1', token: 't', url: 'https://x/i/t' }
          : {},
      ),
    );
  });

  it('liberar olvida el enlace de ese sitio, y solo el suyo', async () => {
    await getMyInviteLinkUseCase.execute('QUICK_MATCH', 'q1', 's1');
    await getMyInviteLinkUseCase.execute('QUICK_MATCH', 'q1', 's2');
    await getMyInviteLinkUseCase.execute('QUICK_MATCH', 'q1', 's1');
    expect(pedidosDelEnlace('s1')).toBe(1);
    await releaseReservedSlotUseCase.execute('q1', 's1');
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/quick-matches/q1/participants/s1/release',
      { method: 'POST' },
    );
    await getMyInviteLinkUseCase.execute('QUICK_MATCH', 'q1', 's1');
    await getMyInviteLinkUseCase.execute('QUICK_MATCH', 'q1', 's2');
    expect(pedidosDelEnlace('s1')).toBe(2);
    expect(pedidosDelEnlace('s2')).toBe(1);
  });

  it('aunque liberar falle (ya estaba libre), su enlace se vuelve a pedir', async () => {
    await getMyInviteLinkUseCase.execute('QUICK_MATCH', 'q2', 's3');
    apiRequest.mockImplementationOnce(() =>
      Promise.reject(Object.assign(new Error('x'), { status: 409 })),
    );
    await expect(
      releaseReservedSlotUseCase.execute('q2', 's3'),
    ).rejects.toThrow();
    await getMyInviteLinkUseCase.execute('QUICK_MATCH', 'q2', 's3');
    expect(pedidosDelEnlace('s3')).toBe(2);
  });

  it('quien lo ocupó tiene su propio id: se olvida el del SITIO (slotId)', async () => {
    await getMyInviteLinkUseCase.execute('QUICK_MATCH', 'q3', 'sitio-9');
    await releaseReservedSlotUseCase.execute('q3', 'cuenta-9', 'sitio-9');
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/quick-matches/q3/participants/cuenta-9/release',
      { method: 'POST' },
    );
    await getMyInviteLinkUseCase.execute('QUICK_MATCH', 'q3', 'sitio-9');
    expect(pedidosDelEnlace('sitio-9')).toBe(2);
  });

  it('el enlace fresco de un sitio no sale de lo guardado, y los demás sí', async () => {
    await getMyInviteLinkUseCase.execute('QUICK_MATCH', 'q4', 's7');
    await getMyInviteLinkUseCase.execute('QUICK_MATCH', 'q4', 's8');
    await getFreshMyInviteLinkUseCase.execute('QUICK_MATCH', 'q4', 's7');
    await getMyInviteLinkUseCase.execute('QUICK_MATCH', 'q4', 's8');
    expect(pedidosDelEnlace('s7')).toBe(2);
    expect(pedidosDelEnlace('s8')).toBe(1);
  });
});
