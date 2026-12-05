import { describe, it, expect, vi, beforeEach } from 'vitest';
import ApiUserRepository from './ApiUserRepository';

vi.mock('../http/api.js', async () => ({
  segmento: (await vi.importActual('../http/rutaDeLaApi')).segmento,
  default: vi.fn(),
}));

import apiRequest from '../http/api.js';

describe('ApiUserRepository: preferencias y avisos (ADR-063, ADR-064)', () => {
  let repo;
  beforeEach(() => {
    vi.clearAllMocks();
    repo = new ApiUserRepository();
  });

  it('PATCH de preferencias con solo lo que se manda, y lo que queda', async () => {
    apiRequest.mockResolvedValue({ language: 'en', time_zone: null });
    const r = await repo.updatePreferences({ language: 'en' });
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/users/me/preferences', {
      method: 'PATCH',
      body: JSON.stringify({ language: 'en' }),
    });
    expect(r).toEqual({ language: 'en', timeZone: null });
  });

  it('la zona va como time_zone', async () => {
    apiRequest.mockResolvedValue({ language: null, time_zone: 'Asia/Tokyo' });
    const r = await repo.updatePreferences({ timeZone: 'Asia/Tokyo' });
    expect(JSON.parse(apiRequest.mock.calls[0][1].body)).toEqual({
      time_zone: 'Asia/Tokyo',
    });
    expect(r).toEqual({ language: null, timeZone: 'Asia/Tokyo' });
  });

  it('PUT del token: iOS con su entorno, Android sin él', async () => {
    apiRequest.mockResolvedValue(null);
    await repo.registerPushToken({
      platform: 'IOS',
      token: 't',
      apnsEnvironment: 'sandbox',
    });
    await repo.registerPushToken({
      platform: 'ANDROID',
      token: 'u',
      apnsEnvironment: 'sandbox',
    });
    expect(apiRequest.mock.calls[0][0]).toBe('/api/v1/users/me/push-token');
    expect(apiRequest.mock.calls[0][1].method).toBe('PUT');
    expect(JSON.parse(apiRequest.mock.calls[0][1].body)).toEqual({
      platform: 'IOS',
      token: 't',
      apns_environment: 'sandbox',
    });
    expect(JSON.parse(apiRequest.mock.calls[1][1].body)).toEqual({
      platform: 'ANDROID',
      token: 'u',
    });
  });

  it('DELETE del token', async () => {
    apiRequest.mockResolvedValue(null);
    await repo.deletePushToken();
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/users/me/push-token', {
      method: 'DELETE',
    });
  });

  it('el número del icono, y lo que no es un número es un fallo', async () => {
    apiRequest.mockResolvedValueOnce({ count: 7 });
    expect(await repo.getBadge()).toBe(7);
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/users/me/badge');
    apiRequest.mockResolvedValueOnce({ count: 140 });
    expect(await repo.getBadge()).toBe(99);
    apiRequest.mockResolvedValueOnce({});
    await expect(repo.getBadge()).rejects.toThrow();
    apiRequest.mockResolvedValueOnce({ count: -1 });
    await expect(repo.getBadge()).rejects.toThrow();
  });
});
