/**
 * Las idas a vincular Google y Apple desde el perfil, sobre la ida común
 * (`useIdaAlProveedor`; doble toque 2.100.0 y su revisión).
 *
 *   #   proveedor | caso                                  | se espera
 *   ----|-----------|---------------------------------------|----------------------------------
 *   V1  Google    | la página no se va y sigue a la vista | «Vincular» vuelve a servir y su
 *               |                                       | ventana de la contraseña se cierra
 *   V2  Apple     | lo mismo                              | ídem, la de Apple
 *   V3  Google    | volver atrás con la página guardada   | vuelve a servir
 *   V4  Apple     | volver atrás con la página guardada   | vuelve a servir
 *   V5  Google    | pagehide                              | sigue en marcha (la página se va)
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useEditProfile } from './useEditProfile';
import * as composition from '../composition';
import * as useAuthHook from './useAuth';
import { MARGEN_SIN_SALIR_MS } from './useIdaAlProveedor';

const ida = vi.hoisted(() => ({ construye: vi.fn() }));
vi.mock('../utils/appleSignIn', async (importOriginal) => ({
  ...(await importOriginal()),
  construyeLaIdaAApple: ida.construye,
}));
vi.mock('../utils/googleOAuth', () => ({
  buildGoogleOAuthUrl: vi.fn(() => 'https://google/vincular'),
}));
vi.mock('../composition/http', () => ({
  getApiBaseUrl: () => 'https://api.comebackgolf.com',
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'es' } }),
}));
vi.mock('../composition', () => ({
  reauthenticateUseCase: { execute: vi.fn() },
  requestReauthenticationCodeUseCase: { execute: vi.fn() },
  unlinkGoogleAccountUseCase: { execute: vi.fn() },
  unlinkAppleAccountUseCase: { execute: vi.fn() },
  linkAppleAccountUseCase: { execute: vi.fn() },
  updateUserSecurityUseCase: { execute: vi.fn() },
  fetchCountriesUseCase: { execute: vi.fn() },
}));
vi.mock('./useAuth', () => ({ useAuth: vi.fn() }));
vi.mock('../utils/toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    dismiss: vi.fn(),
  },
}));

const cuenta = (extra = {}) => ({
  id: 'user-123',
  first_name: 'Ana',
  last_name: 'Pérez',
  email: 'ana@example.com',
  country_code: 'ES',
  has_password: true,
  auth_providers: [],
  handicap: null,
  ...extra,
});

describe('useEditProfile · idas a vincular', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('VITE_APPLE_SERVICES_ID', 'com.comebackgolf.signin');
    ida.construye.mockResolvedValue('https://appleid.apple.com/x');
    composition.fetchCountriesUseCase.execute.mockResolvedValue([]);
    composition.reauthenticateUseCase.execute.mockResolvedValue({
      expiresIn: 300,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const monta = async () => {
    vi.stubGlobal('location', { href: '/profile/edit' });
    useAuthHook.useAuth.mockReturnValue({
      user: cuenta(),
      refetch: vi.fn().mockResolvedValue(undefined),
    });
    const { result } = renderHook(() => useEditProfile());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    return result;
  };

  /** Abre la ventana del proveedor y confirma la contraseña: sale. */
  const sale = async (result, proveedor) => {
    act(() =>
      proveedor === 'apple'
        ? result.current.handleLinkApple()
        : result.current.handleLinkGoogle(),
    );
    await act(async () => {
      await result.current.confirmaContrasenaParaGoogle('Actual123!');
    });
  };
  const yendo = (result, proveedor) =>
    proveedor === 'apple'
      ? result.current.isGoingToApple
      : result.current.isGoingToGoogle;

  it.each([['google'], ['apple']])(
    'V1-V2 %s: si la página no se va, vuelve a servir y se cierra su ventana',
    async (proveedor) => {
      const result = await monta();
      vi.useFakeTimers({ shouldAdvanceTime: true });
      await sale(result, proveedor);
      expect(yendo(result, proveedor)).toBe(true);
      expect(result.current.isGooglePasswordOpen).toBe(true);
      act(() => vi.advanceTimersByTime(MARGEN_SIN_SALIR_MS + 10));
      expect(yendo(result, proveedor)).toBe(false);
      expect(result.current.isGooglePasswordOpen).toBe(false);
    },
  );

  it.each([['google'], ['apple']])(
    'V3-V4 %s: volver atrás con la página guardada la libera',
    async (proveedor) => {
      const result = await monta();
      await sale(result, proveedor);
      expect(yendo(result, proveedor)).toBe(true);
      // Salió de verdad a la dirección del proveedor
      expect(globalThis.location.href).toBe(
        proveedor === 'apple'
          ? 'https://appleid.apple.com/x'
          : 'https://google/vincular',
      );
      act(() => {
        globalThis.dispatchEvent(
          Object.assign(new window.Event('pageshow'), { persisted: true }),
        );
      });
      expect(yendo(result, proveedor)).toBe(false);
    },
  );

  it('V5 si la página se va (pagehide), sigue en marcha', async () => {
    const result = await monta();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await sale(result, 'google');
    act(() => {
      globalThis.dispatchEvent(new window.Event('pagehide'));
    });
    act(() => vi.advanceTimersByTime(MARGEN_SIN_SALIR_MS * 2));
    expect(result.current.isGoingToGoogle).toBe(true);
  });
});
