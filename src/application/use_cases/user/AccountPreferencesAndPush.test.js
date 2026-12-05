import { describe, it, expect, vi, beforeEach } from 'vitest';
import UpdateAccountPreferencesUseCase from './UpdateAccountPreferencesUseCase';
import {
  RegisterPushTokenUseCase,
  DeletePushTokenUseCase,
  GetAppBadgeUseCase,
} from './PushNotificationUseCases';

const repositorio = () => ({
  updatePreferences: vi
    .fn()
    .mockResolvedValue({ language: 'es', timeZone: 'Europe/Madrid' }),
  registerPushToken: vi.fn().mockResolvedValue(undefined),
  deletePushToken: vi.fn().mockResolvedValue(undefined),
  getBadge: vi.fn().mockResolvedValue(4),
});

describe('UpdateAccountPreferencesUseCase', () => {
  let repo;
  beforeEach(() => {
    repo = repositorio();
  });

  it('sin repositorio no se construye', () => {
    expect(() => new UpdateAccountPreferencesUseCase({})).toThrow();
  });

  it('manda el idioma normalizado y la zona', async () => {
    const r = await new UpdateAccountPreferencesUseCase({
      userRepository: repo,
    }).execute({ language: 'es-ES', timeZone: 'Europe/Madrid' });
    expect(repo.updatePreferences).toHaveBeenCalledWith({
      language: 'es',
      timeZone: 'Europe/Madrid',
    });
    expect(r).toEqual({ language: 'es', timeZone: 'Europe/Madrid' });
  });

  it('solo lo que vale: un idioma que no es es/en no va', async () => {
    await new UpdateAccountPreferencesUseCase({ userRepository: repo }).execute(
      { language: 'fr', timeZone: 'Asia/Tokyo' },
    );
    expect(repo.updatePreferences).toHaveBeenCalledWith({
      timeZone: 'Asia/Tokyo',
    });
  });

  it('sin nada que mandar no llama a la API', async () => {
    const r = await new UpdateAccountPreferencesUseCase({
      userRepository: repo,
    }).execute({ language: 'fr', timeZone: 'x'.repeat(65) });
    expect(r).toBeNull();
    expect(repo.updatePreferences).not.toHaveBeenCalled();
  });
});

const TOKEN_IOS =
  'a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1';

describe('RegisterPushTokenUseCase', () => {
  let repo;
  let caso;
  beforeEach(() => {
    repo = repositorio();
    caso = new RegisterPushTokenUseCase({ userRepository: repo });
  });

  it('iOS con su entorno', async () => {
    await caso.execute({
      platform: 'IOS',
      token: TOKEN_IOS,
      apnsEnvironment: 'sandbox',
    });
    expect(repo.registerPushToken).toHaveBeenCalledWith({
      platform: 'IOS',
      token: TOKEN_IOS,
      apnsEnvironment: 'sandbox',
    });
  });

  it('Android sin entorno, aunque llegue', async () => {
    await caso.execute({
      platform: 'ANDROID',
      token: 't',
      apnsEnvironment: 'production',
    });
    expect(repo.registerPushToken).toHaveBeenCalledWith({
      platform: 'ANDROID',
      token: 't',
      apnsEnvironment: null,
    });
  });

  it.each([
    [{ platform: 'WEB', token: 't' }],
    [{ platform: 'IOS', token: '' }],
    [{ platform: 'IOS', token: 'x'.repeat(1025) }],
    [{ platform: 'IOS', token: 5 }],
    // B1: un token de iOS que no es hexadecimal de 64 a 200
    [{ platform: 'IOS', token: 'tok' }],
    [{ platform: 'ANDROID', token: 'con espacio' }],
  ])('rechaza lo que la API no acepta: %o', async (datos) => {
    await expect(caso.execute(datos)).rejects.toThrow();
    expect(repo.registerPushToken).not.toHaveBeenCalled();
  });
});

describe('DeletePushTokenUseCase y GetAppBadgeUseCase', () => {
  it('quitan el token y dan el número', async () => {
    const repo = repositorio();
    await new DeletePushTokenUseCase({ userRepository: repo }).execute();
    expect(repo.deletePushToken).toHaveBeenCalled();
    expect(
      await new GetAppBadgeUseCase({ userRepository: repo }).execute(),
    ).toBe(4);
    expect(() => new GetAppBadgeUseCase({})).toThrow();
    expect(() => new DeletePushTokenUseCase({})).toThrow();
  });
});
