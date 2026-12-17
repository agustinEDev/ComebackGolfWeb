import { describe, it, expect, vi } from 'vitest';
// Como en la app: la respuesta de la interfaz al transporte, registrada antes de nada
import '../../composition/interfazDelTransporte';
import { apiRequest } from './api';
import * as TokenRefreshInterceptor from './tokenRefreshInterceptor';

vi.mock('./csrfTokenSync', () => ({
  getCsrfCookie: () => null,
  getCsrfToken: () => null,
}));
vi.mock('./tokenRefreshInterceptor', () => ({
  fetchWithTokenRefresh: vi.fn(),
  refrescoCompartido: vi.fn(async () => true),
}));

/**
 * La imagen de lo compartido (ADR-068) se descarga por apiRequest, con su cuerpo
 * como `Blob` (`comoBlob`), para la vista previa de la hoja de compartir (ya no se
 * adjunta: ADR-021): sin otro `fetch`.
 */
describe('apiRequest · comoBlob', () => {
  it('devuelve el cuerpo como Blob y no lee JSON', async () => {
    const png = new globalThis.Blob(['png'], { type: 'image/png' });
    const json = vi.fn();
    TokenRefreshInterceptor.fetchWithTokenRefresh.mockResolvedValue({
      ok: true,
      status: 200,
      blob: async () => png,
      json,
    });

    const cuerpo = await apiRequest('/api/v1/shares/x/image/v1/light.png', {
      comoBlob: true,
    });

    expect(cuerpo).toBe(png);
    expect(json).not.toHaveBeenCalled();
    const [, config] =
      TokenRefreshInterceptor.fetchWithTokenRefresh.mock.calls[0];
    expect(config.comoBlob).toBeUndefined();
  });
});
