/**
 * Vincular Google pide confirmar que es el dueño (BE #753, punto 2; ADR-061).
 *
 *   H1 con contraseña: «Vincular» abre la ventana y aún no va a Google
 *   H2 sin contraseña: también abre la ventana, con el código (antes iba directo)
 *   H3 contraseña correcta: se va a Google
 *   H4 incorrecta: lo dice en la ventana, sin ir a Google
 *   H5 demasiados intentos: lo dice
 *   H6 otro fallo: un aviso general
 *   H9  sin contraseña, el código correcto: confirma con {code} y va a Google
 *   H10 pedir el código: lo pide al caso de uso; si va bien, null
 *   H11 pedirlo falla: la clave de su fallo; ACCOUNT_HAS_PASSWORD pasa a la contraseña
 *   H12 la API corrige el método al confirmar (tiene / no tiene contraseña)
 *   H13 código incorrecto: lo dice, sin ir a Google
 *   H14 un código pedido se recuerda al abrir otra vez la ventana; gastado, se olvida
 *   H15 si cambia has_password del usuario, manda él otra vez (no lo que dijo la API antes)
 *   H16 un código que no vale (o la cuenta tiene contraseña): se olvida lo pedido
 *   H17 sin configuración de Google tras el código: la marca sigue y se reintenta sin otro
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useEditProfile } from './useEditProfile';
import { MARGEN_AL_VOLVER_MS } from './useVueltaSinEntrar';
import * as composition from '../composition';
import * as useAuthHook from './useAuth';

vi.mock('../utils/googleOAuth', () => ({
  buildGoogleOAuthUrl: vi.fn(() => 'https://google/vincular'),
}));
import * as googleOAuth from '../utils/googleOAuth';

// Mock react-i18next
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => key,
    i18n: { language: 'en' },
  }),
}));

// Mock dependencies
vi.mock('../composition', () => ({
  reauthenticateUseCase: {
    execute: vi.fn(),
  },
  requestReauthenticationCodeUseCase: {
    execute: vi.fn(),
  },
  updateUserSecurityUseCase: {
    execute: vi.fn(),
  },
  fetchCountriesUseCase: {
    execute: vi.fn(),
  },
}));

vi.mock('./useAuth', () => ({
  useAuth: vi.fn(),
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
    custom: vi.fn(),
    dismiss: vi.fn(),
  },
}));

vi.mock('../utils/toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    dismiss: vi.fn(),
  },
}));

describe('useEditProfile · la contraseña antes de vincular Google', () => {
  const usuario = (hasPassword) => ({
    id: 'user-123',
    first_name: 'John',
    last_name: 'Doe',
    email: 'john@example.com',
    country_code: 'ES',
    has_password: hasPassword,
    auth_providers: [],
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('location', { href: '/profile/edit' });
    composition.fetchCountriesUseCase.execute.mockResolvedValue([
      { code: 'ES', name: 'Spain' },
    ]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const monta = async (hasPassword = true) => {
    useAuthHook.useAuth.mockReturnValue({
      user: usuario(hasPassword),
      refetch: vi.fn().mockResolvedValue(undefined),
    });
    const { result } = renderHook(() => useEditProfile());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    return result;
  };

  it('H1: con contraseña, abre la ventana y no va a Google', async () => {
    const result = await monta(true);

    act(() => result.current.handleLinkGoogle());

    expect(result.current.isGooglePasswordOpen).toBe(true);
    expect(globalThis.location.href).toBe('/profile/edit');
  });

  it('H2: sin contraseña, abre la ventana con el código y no va a Google', async () => {
    const result = await monta(false);

    act(() => result.current.handleLinkGoogle());

    expect(result.current.isGooglePasswordOpen).toBe(true);
    expect(result.current.confirmaConCodigo).toBe(true);
    expect(result.current.correoDeLaCuenta).toBe('john@example.com');
    expect(googleOAuth.buildGoogleOAuthUrl).not.toHaveBeenCalled();
    expect(globalThis.location.href).toBe('/profile/edit');
  });

  it('H2d: en la app, sin contraseña: al volver de Google sin vincular, se cierra y «Vincular» sirve otra vez (ADR-014)', async () => {
    const result = await monta(false);
    act(() => result.current.handleLinkGoogle());
    composition.reauthenticateUseCase.execute.mockResolvedValue({
      expiresIn: 300,
    });
    await act(async () => {
      await result.current.confirmaContrasenaParaGoogle('123456');
    });
    expect(result.current.isGoingToGoogle).toBe(true);

    vi.useFakeTimers();
    try {
      act(() => {
        document.dispatchEvent(new window.Event('visibilitychange'));
      });
      act(() => vi.advanceTimersByTime(MARGEN_AL_VOLVER_MS));
    } finally {
      vi.useRealTimers();
    }

    expect(result.current.isGoingToGoogle).toBe(false);
    expect(result.current.isGooglePasswordOpen).toBe(false);
  });

  it('H2e: en la app, con contraseña: al volver de Google sin vincular se cierra la ventana (ADR-014)', async () => {
    // Se quedaba abierta en «Comprobando…»: esperaba una página que en la app no
    // se va. Cerrada, «Vincular» vuelve a servir desde el principio
    const result = await monta(true);
    act(() => result.current.handleLinkGoogle());
    composition.reauthenticateUseCase.execute.mockResolvedValue({
      expiresIn: 300,
    });
    await act(async () => {
      await result.current.confirmaContrasenaParaGoogle('Clave-Buena-1');
    });
    expect(result.current.isGooglePasswordOpen).toBe(true);
    expect(result.current.isGoingToGoogle).toBe(true);

    vi.useFakeTimers();
    try {
      act(() => {
        document.dispatchEvent(new window.Event('visibilitychange'));
      });
      act(() => vi.advanceTimersByTime(MARGEN_AL_VOLVER_MS));
    } finally {
      vi.useRealTimers();
    }

    expect(result.current.isGooglePasswordOpen).toBe(false);
    expect(result.current.isGoingToGoogle).toBe(false);
  });

  it('H3: con la contraseña correcta, va a Google', async () => {
    const result = await monta(true);
    act(() => result.current.handleLinkGoogle());
    composition.reauthenticateUseCase.execute.mockResolvedValue({
      expiresIn: 300,
    });

    let fallo;
    await act(async () => {
      fallo = await result.current.confirmaContrasenaParaGoogle('Actual123!');
    });

    expect(composition.reauthenticateUseCase.execute).toHaveBeenCalledWith({
      password: 'Actual123!',
    });
    expect(fallo).toBeNull();
    expect(globalThis.location.href).toBe('https://google/vincular');
  });

  it('H7: si se cancela mientras comprueba, no va a Google aunque la contraseña valga', async () => {
    const result = await monta(true);
    let suelta;
    composition.reauthenticateUseCase.execute.mockReturnValue(
      new Promise((r) => {
        suelta = r;
      }),
    );
    act(() => result.current.handleLinkGoogle());

    let pendiente;
    act(() => {
      pendiente = result.current.confirmaContrasenaParaGoogle('Actual123!');
    });
    act(() => result.current.cierraContrasenaParaGoogle());
    await act(async () => {
      suelta({ expiresIn: 300 });
      await pendiente;
    });

    expect(globalThis.location.href).toBe('/profile/edit');
  });

  it('H8: si no se puede montar la ida a Google, lo dice en vez de quedarse comprobando', async () => {
    const result = await monta(true);
    composition.reauthenticateUseCase.execute.mockResolvedValue({
      expiresIn: 300,
    });
    googleOAuth.buildGoogleOAuthUrl.mockImplementationOnce(() => {
      throw new Error(
        'VITE_GOOGLE_CLIENT_ID environment variable is not configured',
      );
    });
    act(() => result.current.handleLinkGoogle());

    let fallo;
    await act(async () => {
      fallo = await result.current.confirmaContrasenaParaGoogle('Actual123!');
    });

    expect(fallo).toBe('auth:google.genericError');
  });

  it.each([
    ['H4', 'CURRENT_PASSWORD_INCORRECT', 'edit.linkedAccounts.wrongPassword'],
    ['H5', 'TOO_MANY_SECURITY_CHANGES', 'toasts.tooManySecurityChanges'],
    ['H6', undefined, 'edit.linkedAccounts.passwordCheckFailed'],
  ])('%s: %s no va a Google y dice por qué', async (_caso, codigo, clave) => {
    const result = await monta(true);
    composition.reauthenticateUseCase.execute.mockRejectedValue(
      Object.assign(new Error('no'), { errorCode: codigo }),
    );

    let fallo;
    await act(async () => {
      fallo = await result.current.confirmaContrasenaParaGoogle('Mala123!');
    });

    expect(fallo).toBe(clave);
    expect(globalThis.location.href).toBe('/profile/edit');
  });

  it('H9: sin contraseña, con el código correcto confirma con él y va a Google', async () => {
    const result = await monta(false);
    act(() => result.current.handleLinkGoogle());
    composition.reauthenticateUseCase.execute.mockResolvedValue({
      expiresIn: 300,
    });

    let fallo;
    await act(async () => {
      fallo = await result.current.confirmaContrasenaParaGoogle('012345');
    });

    expect(composition.reauthenticateUseCase.execute).toHaveBeenCalledWith({
      code: '012345',
    });
    expect(fallo).toBeNull();
    expect(globalThis.location.href).toBe('https://google/vincular');
  });

  it('H10: pedir el código se lo pide al caso de uso; si va bien, nada que enseñar', async () => {
    const result = await monta(false);
    composition.requestReauthenticationCodeUseCase.execute.mockResolvedValue({
      expiresIn: 600,
    });

    let fallo;
    await act(async () => {
      fallo = await result.current.pideElCodigoDeConfirmacion();
    });

    expect(
      composition.requestReauthenticationCodeUseCase.execute,
    ).toHaveBeenCalledTimes(1);
    expect(fallo).toBeNull();
  });

  it.each([
    [
      'REAUTHENTICATION_NEEDS_VERIFIED_EMAIL',
      403,
      'edit.linkedAccounts.codeNeedsVerifiedEmail',
      true,
    ],
    [
      'REAUTHENTICATION_EMAIL_UNREACHABLE',
      409,
      'edit.linkedAccounts.codeEmailUnreachable',
      true,
    ],
    [undefined, 429, 'edit.linkedAccounts.codeTooMany', true],
    [
      'REAUTHENTICATION_CODE_NOT_SENT',
      502,
      'edit.linkedAccounts.codeNotSent',
      true,
    ],
    ['ACCOUNT_HAS_PASSWORD', 409, 'edit.linkedAccounts.codeHasPassword', false],
  ])(
    'H11: pedirlo falla con %s (%s): %s; ¿sigue con código? %s',
    async (errorCode, status, clave, sigueConCodigo) => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const result = await monta(false);
      composition.requestReauthenticationCodeUseCase.execute.mockRejectedValue(
        Object.assign(new Error('no'), { errorCode, status }),
      );

      let fallo;
      await act(async () => {
        fallo = await result.current.pideElCodigoDeConfirmacion();
      });

      expect(fallo).toBe(clave);
      expect(result.current.confirmaConCodigo).toBe(sigueConCodigo);
    },
  );

  it.each([
    [
      false,
      'ACCOUNT_HAS_PASSWORD',
      'edit.linkedAccounts.codeHasPassword',
      false,
    ],
    [
      true,
      'ACCOUNT_WITHOUT_PASSWORD',
      'edit.linkedAccounts.passwordNotSet',
      true,
    ],
  ])(
    'H12: con contraseña=%s, la API responde %s: %s y pasa a código=%s',
    async (hasPassword, errorCode, clave, conCodigo) => {
      const result = await monta(hasPassword);
      act(() => result.current.handleLinkGoogle());
      composition.reauthenticateUseCase.execute.mockRejectedValue(
        Object.assign(new Error('no'), { errorCode, status: 409 }),
      );

      let fallo;
      await act(async () => {
        fallo = await result.current.confirmaContrasenaParaGoogle(
          hasPassword ? 'Actual123!' : '123456',
        );
      });

      expect(fallo).toBe(clave);
      expect(result.current.confirmaConCodigo).toBe(conCodigo);
      expect(globalThis.location.href).toBe('/profile/edit');
    },
  );

  it('H13: código incorrecto: lo dice y no va a Google', async () => {
    const result = await monta(false);
    act(() => result.current.handleLinkGoogle());
    composition.reauthenticateUseCase.execute.mockRejectedValue(
      Object.assign(new Error('no'), {
        errorCode: 'INVALID_REAUTHENTICATION_CODE',
        status: 400,
      }),
    );

    let fallo;
    await act(async () => {
      fallo = await result.current.confirmaContrasenaParaGoogle('999999');
    });

    expect(fallo).toBe('edit.linkedAccounts.invalidCode');
    expect(globalThis.location.href).toBe('/profile/edit');
  });

  it('H14: Dado un código pedido, Cuando se abre otra vez la ventana, Entonces sabe hace cuánto; gastado, ya no', async () => {
    sessionStorage.clear();
    const result = await monta(false);
    composition.requestReauthenticationCodeUseCase.execute.mockResolvedValue({
      expiresIn: 600,
    });
    act(() => result.current.handleLinkGoogle());
    expect(result.current.codigoPedidoHaceMs).toBeNull();
    await act(async () => {
      await result.current.pideElCodigoDeConfirmacion();
    });
    act(() => result.current.cierraContrasenaParaGoogle());

    act(() => result.current.handleLinkGoogle());
    expect(result.current.codigoPedidoHaceMs).toBeGreaterThanOrEqual(0);
    expect(result.current.codigoPedidoHaceMs).toBeLessThan(5_000);

    composition.reauthenticateUseCase.execute.mockResolvedValue({
      expiresIn: 300,
    });
    await act(async () => {
      await result.current.confirmaContrasenaParaGoogle('123456');
    });
    act(() => result.current.cierraContrasenaParaGoogle());
    act(() => result.current.handleLinkGoogle());
    expect(result.current.codigoPedidoHaceMs).toBeNull();
  });

  it('H15: Dado que la API corrigió el método, Cuando cambia has_password del usuario, Entonces manda el usuario', async () => {
    useAuthHook.useAuth.mockReturnValue({
      user: usuario(true),
      refetch: vi.fn().mockResolvedValue(undefined),
    });
    const { result, rerender } = renderHook(() => useEditProfile());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    composition.reauthenticateUseCase.execute.mockRejectedValue(
      Object.assign(new Error('no'), {
        errorCode: 'ACCOUNT_WITHOUT_PASSWORD',
        status: 409,
      }),
    );
    act(() => result.current.handleLinkGoogle());
    await act(async () => {
      await result.current.confirmaContrasenaParaGoogle('Actual123!');
    });
    expect(result.current.confirmaConCodigo).toBe(true);

    // Llega el usuario de verdad (sin contraseña) y luego crea una
    for (const tiene of [false, true]) {
      useAuthHook.useAuth.mockReturnValue({
        user: usuario(tiene),
        refetch: vi.fn().mockResolvedValue(undefined),
      });
      rerender();
      // Sin proveedores: Google se puede quitar solo con contraseña
      await waitFor(() => expect(result.current.canUnlinkGoogle).toBe(tiene));
    }

    expect(result.current.confirmaConCodigo).toBe(false);
  });

  it.each([
    ['INVALID_REAUTHENTICATION_CODE', 400],
    ['ACCOUNT_HAS_PASSWORD', 409],
  ])(
    'H16: Dado un código pedido, Cuando la API responde %s, Entonces se olvida',
    async (errorCode, status) => {
      sessionStorage.clear();
      const result = await monta(false);
      composition.requestReauthenticationCodeUseCase.execute.mockResolvedValue({
        expiresIn: 600,
      });
      act(() => result.current.handleLinkGoogle());
      await act(async () => {
        await result.current.pideElCodigoDeConfirmacion();
      });
      composition.reauthenticateUseCase.execute.mockRejectedValue(
        Object.assign(new Error('no'), { errorCode, status }),
      );
      await act(async () => {
        await result.current.confirmaContrasenaParaGoogle('999999');
      });
      act(() => result.current.cierraContrasenaParaGoogle());

      act(() => result.current.handleLinkGoogle());

      expect(result.current.codigoPedidoHaceMs).toBeNull();
    },
  );

  it('H17: Dado que no se puede montar la ida a Google tras el código, Cuando se reintenta, Entonces no vuelve a confirmar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = await monta(false);
    composition.reauthenticateUseCase.execute.mockResolvedValue({
      expiresIn: 300,
    });
    googleOAuth.buildGoogleOAuthUrl.mockImplementationOnce(() => {
      throw new Error('sin configuración');
    });
    act(() => result.current.handleLinkGoogle());

    let fallo;
    await act(async () => {
      fallo = await result.current.confirmaContrasenaParaGoogle('123456');
    });
    expect(fallo).toBe('auth:google.genericError');
    await act(async () => {
      fallo = await result.current.confirmaContrasenaParaGoogle('123456');
    });

    expect(fallo).toBeNull();
    expect(composition.reauthenticateUseCase.execute).toHaveBeenCalledTimes(1);
    expect(globalThis.location.href).toBe('https://google/vincular');
  });
});
