/**
 * Vincular y desvincular Apple desde el perfil (ADR-016): las mismas reglas que
 * Google, en la misma ventana de la contraseña.
 *
 *   #    cuenta / caso                                  | se espera
 *   -----|-----------------------------------------------|--------------------------------------------
 *   P1   auth_providers                                  | isAppleLinked; modoDeApple del sitio
 *   P2   con contraseña: «Vincular Apple»                | ventana para vincular, proveedor apple
 *   P3   contraseña correcta (web)                       | marca y a Apple con 'link' y la API
 *   P4   sin contraseña (web)                            | ventana con el código (ADR-061); con el
 *                                                        | código bueno, {code} y a Apple
 *   P4b  app de iOS sin contraseña                       | código, luego la hoja; vincula con el
 *                                                        | identityToken de la hoja
 *   P5   app de iOS con contraseña                       | hoja nativa tras la contraseña; vincula,
 *                                                        | recarga, avisa y cierra la ventana
 *   P6   app de iOS: cierra la hoja                      | sin vincular ni avisar; la ventana se cierra
 *   P7   app de iOS: la API lo rechaza                   | su texto en la ventana
 *   P8   desvincular con contraseña                      | ventana; con la contraseña, DELETE apple
 *   P9   desvincular sin contraseña, con Google          | ventana con el código; con el código
 *                                                        | bueno, desvincula (antes: sí/no, sin marca)
 *   P9c  ... y la API pide la marca otra vez             | en la ventana: «pide otro código» (no
 *                                                        | «escribe tu contraseña»: no tiene)
 *   P10  desvincular sin contraseña ni Google            | no se puede (ni llama)
 *   P11  la API: APPLE_ONLY_SIGN_IN_METHOD               | su texto en la ventana
 *   P16  429 al desvincular o al vincular con la hoja     | «espera un rato (hasta una hora)»
 *   P12  la ventana de Apple no hace lo de Google        | desvincula Apple, no Google
 *   P13  sin Apple configurado                           | «Vincular» no hace nada
 *   P14  se vuelve de Google sin vincular con la ventana  | la de Apple no se cierra (la vuelta de
 *        de Apple abierta                                | Google solo cierra la suya)
 *   P15  con contraseña, desvincular falla (no la marca)  | su texto en la ventana, que sigue
 *                                                        | abierta; sin toast
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useEditProfile } from './useEditProfile';
import * as composition from '../composition';
import * as useAuthHook from './useAuth';
import customToast from '../utils/toast';
import { MARGEN_AL_VOLVER_MS } from './useVueltaSinEntrar';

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

const IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ComebackGolfApp';
const conUserAgent = (valor) =>
  Object.defineProperty(navigator, 'userAgent', {
    value: valor,
    configurable: true,
  });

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

describe('useEditProfile · Apple', () => {
  const uaOriginal = navigator.userAgent;
  let refetch;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('VITE_APPLE_SERVICES_ID', 'com.comebackgolf.signin');
    ida.construye.mockResolvedValue('https://appleid.apple.com/x');
    composition.fetchCountriesUseCase.execute.mockResolvedValue([]);
    composition.reauthenticateUseCase.execute.mockResolvedValue({
      expiresIn: 300,
    });
    composition.unlinkAppleAccountUseCase.execute.mockResolvedValue({
      provider: 'apple',
    });
    composition.linkAppleAccountUseCase.execute.mockResolvedValue({
      provider: 'apple',
    });
  });

  afterEach(() => {
    conUserAgent(uaOriginal);
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const monta = async (usuario = cuenta()) => {
    vi.stubGlobal('location', { href: '/profile/edit' });
    refetch = vi.fn().mockResolvedValue(undefined);
    useAuthHook.useAuth.mockReturnValue({ user: usuario, refetch });
    const { result } = renderHook(() => useEditProfile());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    return result;
  };

  const confirma = async (result, secreto = 'Actual123!') => {
    let fallo;
    await act(async () => {
      fallo = await result.current.confirmaContrasenaParaGoogle(secreto);
    });
    return fallo;
  };

  const conHoja = (entra) =>
    vi.stubGlobal('Capacitor', { Plugins: { EntrarConApple: { entra } } });

  it('P1 sabe si Apple está vinculado y cómo se vincula aquí', async () => {
    const result = await monta(cuenta({ auth_providers: ['apple'] }));
    expect(result.current.isAppleLinked).toBe(true);
    expect(result.current.modoDeApple).toBe('web');
    const otra = await monta(cuenta({ auth_providers: ['google'] }));
    expect(otra.current.isAppleLinked).toBe(false);
  });

  it('P2 con contraseña, «Vincular Apple» abre la ventana para Apple', async () => {
    const result = await monta();
    act(() => result.current.handleLinkApple());
    expect(result.current.isGooglePasswordOpen).toBe(true);
    expect(result.current.accionDeGoogle).toBe('vincular');
    expect(result.current.proveedorDeLaVentana).toBe('apple');
    expect(ida.construye).not.toHaveBeenCalled();
  });

  it('P3 con la contraseña correcta, a Apple para vincular', async () => {
    const result = await monta();
    act(() => result.current.handleLinkApple());
    expect(await confirma(result)).toBeNull();
    expect(composition.reauthenticateUseCase.execute).toHaveBeenCalled();
    expect(ida.construye).toHaveBeenCalledWith(
      'link',
      'https://api.comebackgolf.com',
    );
    expect(globalThis.location.href).toBe('https://appleid.apple.com/x');
  });

  it('P4 sin contraseña (web): la ventana con el código y, con él, a Apple', async () => {
    const result = await monta(
      cuenta({ has_password: false, auth_providers: ['google'] }),
    );
    act(() => result.current.handleLinkApple());
    expect(result.current.isGooglePasswordOpen).toBe(true);
    expect(result.current.proveedorDeLaVentana).toBe('apple');
    expect(result.current.confirmaConCodigo).toBe(true);
    expect(ida.construye).not.toHaveBeenCalled();

    expect(await confirma(result, '123456')).toBeNull();

    expect(composition.reauthenticateUseCase.execute).toHaveBeenCalledWith({
      code: '123456',
    });
    expect(globalThis.location.href).toBe('https://appleid.apple.com/x');
  });

  it('P4b app de iOS sin contraseña: el código, la hoja y vincula con su identityToken', async () => {
    conUserAgent(IOS);
    conHoja(
      vi.fn().mockResolvedValue({
        authorizationCode: 'codigo',
        identityToken: 'jwt',
      }),
    );
    const result = await monta(
      cuenta({ has_password: false, auth_providers: ['google'] }),
    );

    act(() => result.current.handleLinkApple());
    expect(await confirma(result, '123456')).toBeNull();

    expect(composition.linkAppleAccountUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({
        authorizationCode: 'codigo',
        identityToken: 'jwt',
      }),
    );
    expect(customToast.success).toHaveBeenCalledWith('auth:apple.linkSuccess');
    expect(result.current.isGooglePasswordOpen).toBe(false);
  });

  it('P5 app de iOS: la hoja nativa tras la contraseña, y vincula aquí', async () => {
    conUserAgent(IOS);
    const entra = vi.fn().mockResolvedValue({ authorizationCode: 'codigo' });
    conHoja(entra);
    const result = await monta();
    expect(result.current.modoDeApple).toBe('nativo');

    act(() => result.current.handleLinkApple());
    expect(await confirma(result)).toBeNull();

    expect(composition.linkAppleAccountUseCase.execute).toHaveBeenCalledWith(
      expect.objectContaining({ authorizationCode: 'codigo' }),
    );
    expect(refetch).toHaveBeenCalled();
    expect(customToast.success).toHaveBeenCalledWith('auth:apple.linkSuccess');
    expect(result.current.isGooglePasswordOpen).toBe(false);
    expect(ida.construye).not.toHaveBeenCalled();
  });

  it('P6 app de iOS: cerrar la hoja no vincula ni avisa', async () => {
    conUserAgent(IOS);
    conHoja(vi.fn().mockRejectedValue({ code: 'cancelado' }));
    const result = await monta();
    act(() => result.current.handleLinkApple());
    expect(await confirma(result)).toBeNull();
    expect(composition.linkAppleAccountUseCase.execute).not.toHaveBeenCalled();
    expect(customToast.error).not.toHaveBeenCalled();
    expect(result.current.isGooglePasswordOpen).toBe(false);
  });

  it('P7 app de iOS: la API lo rechaza, su texto en la ventana', async () => {
    conUserAgent(IOS);
    conHoja(vi.fn().mockResolvedValue({ authorizationCode: 'c' }));
    composition.linkAppleAccountUseCase.execute.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 409,
        errorCode: 'APPLE_ALREADY_LINKED_TO_ANOTHER_ACCOUNT',
      }),
    );
    const result = await monta();
    act(() => result.current.handleLinkApple());
    expect(await confirma(result)).toBe(
      'auth:apple.alreadyLinkedToAnotherAccount',
    );
  });

  it('P8 desvincular con contraseña: ventana y luego DELETE de Apple', async () => {
    const result = await monta(cuenta({ auth_providers: ['apple'] }));
    act(() => result.current.handleUnlinkApple());
    expect(result.current.accionDeGoogle).toBe('desvincular');
    expect(result.current.proveedorDeLaVentana).toBe('apple');
    expect(
      composition.unlinkAppleAccountUseCase.execute,
    ).not.toHaveBeenCalled();

    expect(await confirma(result)).toBeNull();

    expect(
      composition.unlinkAppleAccountUseCase.execute,
    ).toHaveBeenCalledOnce();
    expect(
      composition.unlinkGoogleAccountUseCase.execute,
    ).not.toHaveBeenCalled();
    expect(refetch).toHaveBeenCalled();
    expect(customToast.success).toHaveBeenCalledWith(
      'edit.linkedAccounts.unlinkSuccessApple',
    );
  });

  it('P9 sin contraseña pero con Google: la ventana con el código y, con él, desvincula', async () => {
    const result = await monta(
      cuenta({ has_password: false, auth_providers: ['apple', 'google'] }),
    );
    expect(result.current.canUnlinkApple).toBe(true);
    act(() => result.current.handleUnlinkApple());
    expect(result.current.isGooglePasswordOpen).toBe(true);
    expect(result.current.accionDeGoogle).toBe('desvincular');
    expect(result.current.confirmaConCodigo).toBe(true);
    expect(
      composition.unlinkAppleAccountUseCase.execute,
    ).not.toHaveBeenCalled();

    expect(await confirma(result, '123456')).toBeNull();

    expect(composition.reauthenticateUseCase.execute).toHaveBeenCalledWith({
      code: '123456',
    });
    expect(
      composition.unlinkAppleAccountUseCase.execute,
    ).toHaveBeenCalledOnce();
    expect(customToast.success).toHaveBeenCalledWith(
      'edit.linkedAccounts.unlinkSuccessApple',
    );
  });

  it('P9c sin contraseña, la API pide la marca otra vez: pide otro código, en la ventana', async () => {
    composition.unlinkAppleAccountUseCase.execute.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 403,
        errorCode: 'REAUTHENTICATION_REQUIRED',
      }),
    );
    const result = await monta(
      cuenta({ has_password: false, auth_providers: ['apple', 'google'] }),
    );
    act(() => result.current.handleUnlinkApple());

    // El código ya se gastó: la ventana pide otro
    expect(await confirma(result, '123456')).toEqual({
      clave: 'edit.linkedAccounts.reauthExpiredCode',
      codigoGastado: true,
    });
    expect(customToast.error).not.toHaveBeenCalled();
  });

  it('P10 sin contraseña ni Google: no se puede desvincular', async () => {
    const result = await monta(
      cuenta({ has_password: false, auth_providers: ['apple'] }),
    );
    expect(result.current.canUnlinkApple).toBe(false);
    act(() => result.current.handleUnlinkApple());
    expect(result.current.isGooglePasswordOpen).toBe(false);
    expect(
      composition.unlinkAppleAccountUseCase.execute,
    ).not.toHaveBeenCalled();
  });

  it('P11 la API dice que es el único método: su texto, en la ventana', async () => {
    composition.unlinkAppleAccountUseCase.execute.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 409,
        errorCode: 'APPLE_ONLY_SIGN_IN_METHOD',
      }),
    );
    const result = await monta(
      cuenta({ has_password: false, auth_providers: ['apple', 'google'] }),
    );
    act(() => result.current.handleUnlinkApple());

    expect(await confirma(result, '123456')).toEqual({
      clave: 'auth:apple.onlySignInMethod',
      codigoGastado: true,
    });
    expect(result.current.isUnlinkingApple).toBe(false);
  });

  it('P16 Dado un 429 al desvincular, Cuando confirma, Entonces «espera hasta una hora»', async () => {
    composition.unlinkAppleAccountUseCase.execute.mockRejectedValue(
      Object.assign(new Error('x'), { status: 429 }),
    );
    const result = await monta(cuenta({ auth_providers: ['apple'] }));
    act(() => result.current.handleUnlinkApple());

    expect(await confirma(result)).toBe('auth:apple.tooManyLinkChanges');
  });

  it('P16b Dado un 429 al vincular con la hoja, Cuando confirma, Entonces «espera hasta una hora»', async () => {
    conUserAgent(IOS);
    conHoja(vi.fn().mockResolvedValue({ authorizationCode: 'c' }));
    composition.linkAppleAccountUseCase.execute.mockRejectedValue(
      Object.assign(new Error('x'), { status: 429 }),
    );
    const result = await monta();
    act(() => result.current.handleLinkApple());

    expect(await confirma(result)).toBe('auth:apple.tooManyLinkChanges');
  });

  it('P12 la ventana de Google sigue desvinculando Google', async () => {
    composition.unlinkGoogleAccountUseCase.execute.mockResolvedValue({});
    const result = await monta(cuenta({ auth_providers: ['apple', 'google'] }));
    act(() => result.current.handleUnlinkGoogle());
    expect(result.current.proveedorDeLaVentana).toBe('google');
    await confirma(result);
    expect(composition.unlinkGoogleAccountUseCase.execute).toHaveBeenCalled();
    expect(
      composition.unlinkAppleAccountUseCase.execute,
    ).not.toHaveBeenCalled();
  });

  it('P13 sin Apple configurado, «Vincular» no hace nada', async () => {
    vi.stubEnv('VITE_APPLE_SERVICES_ID', '');
    const result = await monta();
    expect(result.current.modoDeApple).toBeNull();
    act(() => result.current.handleLinkApple());
    expect(result.current.isGooglePasswordOpen).toBe(false);
    expect(ida.construye).not.toHaveBeenCalled();
  });

  it('P14 la vuelta de Google no cierra la ventana de Apple', async () => {
    const result = await monta();
    // Con contraseña: la ventana de Google, y tras ella la ida queda en marcha
    act(() => result.current.handleLinkGoogle());
    await confirma(result);
    expect(result.current.isGoingToGoogle).toBe(true);
    // En la app la página se queda: se cierra esa ventana y se abre la de Apple
    act(() => result.current.cierraContrasenaParaGoogle());
    act(() => result.current.handleLinkApple());
    expect(result.current.proveedorDeLaVentana).toBe('apple');
    expect(result.current.accionDeGoogle).toBe('vincular');
    expect(result.current.isGooglePasswordOpen).toBe(true);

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
    expect(result.current.isGooglePasswordOpen).toBe(true);
  });

  it('P15 con contraseña, si desvincular falla, el texto va a la ventana', async () => {
    composition.unlinkAppleAccountUseCase.execute.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 400,
        errorCode: 'APPLE_NOT_LINKED',
      }),
    );
    const result = await monta(cuenta({ auth_providers: ['apple'] }));
    act(() => result.current.handleUnlinkApple());
    expect(await confirma(result)).toBe('auth:apple.notLinked');
    expect(result.current.isGooglePasswordOpen).toBe(true);
    expect(customToast.error).not.toHaveBeenCalled();
    expect(result.current.isUnlinkingApple).toBe(false);
  });

  it('P17 Dada una cuenta sin contraseña en iOS, Cuando la hoja falla tras el código, Entonces la marca sigue y se reintenta sin otro código', async () => {
    conUserAgent(IOS);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const hoja = vi
      .fn()
      .mockRejectedValueOnce(new Error('hoja rota'))
      .mockResolvedValueOnce({ authorizationCode: 'codigo' });
    conHoja(hoja);
    const result = await monta(
      cuenta({ has_password: false, auth_providers: ['google'] }),
    );
    act(() => result.current.handleLinkApple());

    // La API no llegó a llamarse: solo el aviso, sin «pide otro código»
    expect(await confirma(result, '123456')).toBe('auth:apple.linkError');

    expect(await confirma(result, '123456')).toBeNull();
    expect(composition.reauthenticateUseCase.execute).toHaveBeenCalledTimes(1);
    expect(composition.linkAppleAccountUseCase.execute).toHaveBeenCalledTimes(
      1,
    );
  });

  it('P17b Dada una cuenta sin contraseña en la web, Cuando no se puede montar la ida tras el código, Entonces la marca sigue', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    ida.construye.mockRejectedValueOnce(new Error('sin crypto'));
    const result = await monta(
      cuenta({ has_password: false, auth_providers: ['google'] }),
    );
    act(() => result.current.handleLinkApple());

    expect(await confirma(result, '123456')).toBe('auth:apple.linkError');
    expect(await confirma(result, '123456')).toBeNull();

    expect(composition.reauthenticateUseCase.execute).toHaveBeenCalledTimes(1);
    expect(globalThis.location.href).toBe('https://appleid.apple.com/x');
  });

  it('P17d Dada la hoja cerrada tras el código, Cuando se abre otra vez la ventana, Entonces ya consta confirmado', async () => {
    conUserAgent(IOS);
    conHoja(vi.fn().mockRejectedValue({ code: 'cancelado' }));
    const result = await monta(
      cuenta({ has_password: false, auth_providers: ['google'] }),
    );
    act(() => result.current.handleLinkApple());
    expect(result.current.yaConfirmado).toBe(false);
    expect(await confirma(result, '123456')).toBeNull();
    expect(result.current.isGooglePasswordOpen).toBe(false);

    act(() => result.current.handleLinkApple());

    expect(result.current.yaConfirmado).toBe(true);
  });

  it('P17e Dada la API de vincular llamada y rechazada, Cuando vuelve, Entonces el código consta como gastado', async () => {
    conUserAgent(IOS);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    conHoja(vi.fn().mockResolvedValue({ authorizationCode: 'c' }));
    composition.linkAppleAccountUseCase.execute.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 409,
        errorCode: 'APPLE_ALREADY_LINKED_TO_ANOTHER_ACCOUNT',
      }),
    );
    const result = await monta(
      cuenta({ has_password: false, auth_providers: ['google'] }),
    );
    act(() => result.current.handleLinkApple());

    expect(await confirma(result, '123456')).toEqual({
      clave: 'auth:apple.alreadyLinkedToAnotherAccount',
      codigoGastado: true,
    });
    act(() => result.current.cierraContrasenaParaGoogle());
    act(() => result.current.handleLinkApple());
    expect(result.current.yaConfirmado).toBe(false);
  });

  it('P17f Dada una marca usada que ya caducó, Cuando se reintenta, Entonces pide otro código sin llamar a la API', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    ida.construye.mockRejectedValueOnce(new Error('sin crypto'));
    const result = await monta(
      cuenta({ has_password: false, auth_providers: ['google'] }),
    );
    act(() => result.current.handleLinkApple());
    expect(await confirma(result, '123456')).toBe('auth:apple.linkError');

    const ahora = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(ahora + 5 * 60 * 1000);

    expect(await confirma(result, '123456')).toEqual({
      clave: 'edit.linkedAccounts.reauthExpiredCode',
      codigoGastado: true,
    });
    expect(composition.reauthenticateUseCase.execute).toHaveBeenCalledTimes(1);
  });

  it('P17c Con contraseña, un fallo tras confirmarla sigue siendo solo su clave', async () => {
    composition.unlinkAppleAccountUseCase.execute.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 400,
        errorCode: 'APPLE_NOT_LINKED',
      }),
    );
    const result = await monta(cuenta({ auth_providers: ['apple'] }));
    act(() => result.current.handleUnlinkApple());

    expect(await confirma(result)).toBe('auth:apple.notLinked');
  });

  it.each([
    ['un 429 del limitador', { status: 429 }, 'auth:apple.tooManyLinkChanges'],
    [
      'sin conexión',
      { status: 0, sinConexion: true },
      'auth:apple.unlinkError',
    ],
  ])(
    'P18 Dado %s al desvincular tras el código, Cuando vuelve, Entonces la marca sigue (la API no la gastó)',
    async (_caso, extra, clave) => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      composition.unlinkAppleAccountUseCase.execute
        .mockRejectedValueOnce(Object.assign(new Error('x'), extra))
        .mockResolvedValueOnce({ provider: 'apple' });
      const result = await monta(
        cuenta({ has_password: false, auth_providers: ['apple', 'google'] }),
      );
      act(() => result.current.handleUnlinkApple());

      expect(await confirma(result, '123456')).toBe(clave);
      expect(await confirma(result, '123456')).toBeNull();

      expect(composition.reauthenticateUseCase.execute).toHaveBeenCalledTimes(
        1,
      );
      expect(
        composition.unlinkAppleAccountUseCase.execute,
      ).toHaveBeenCalledTimes(2);
    },
  );

  it('P18b Dado un 429 al vincular con la hoja tras el código, Cuando vuelve, Entonces la marca sigue', async () => {
    conUserAgent(IOS);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    conHoja(vi.fn().mockResolvedValue({ authorizationCode: 'c' }));
    composition.linkAppleAccountUseCase.execute.mockRejectedValueOnce(
      Object.assign(new Error('x'), { status: 429 }),
    );
    const result = await monta(
      cuenta({ has_password: false, auth_providers: ['google'] }),
    );
    act(() => result.current.handleLinkApple());

    expect(await confirma(result, '123456')).toBe(
      'auth:apple.tooManyLinkChanges',
    );
    act(() => result.current.cierraContrasenaParaGoogle());
    act(() => result.current.handleLinkApple());

    expect(result.current.yaConfirmado).toBe(true);
  });

  it('P19 Dada una marca usada ya caducada, Cuando se pide un código nuevo y se manda, Entonces llega a /reauthenticate', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    ida.construye.mockRejectedValueOnce(new Error('sin crypto'));
    composition.requestReauthenticationCodeUseCase.execute.mockResolvedValue({
      expiresIn: 600,
    });
    const result = await monta(
      cuenta({ has_password: false, auth_providers: ['google'] }),
    );
    act(() => result.current.handleLinkApple());
    expect(await confirma(result, '123456')).toBe('auth:apple.linkError');
    const ahora = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(ahora + 5 * 60 * 1000);

    await act(async () => {
      await result.current.pideElCodigoDeConfirmacion();
    });
    expect(await confirma(result, '654321')).toBeNull();

    expect(composition.reauthenticateUseCase.execute).toHaveBeenCalledTimes(2);
    expect(composition.reauthenticateUseCase.execute).toHaveBeenLastCalledWith({
      code: '654321',
    });
  });

  it('P19b Dada una marca vigente, Cuando se pide otro código, Entonces la marca sigue', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    ida.construye.mockRejectedValueOnce(new Error('sin crypto'));
    composition.requestReauthenticationCodeUseCase.execute.mockResolvedValue({
      expiresIn: 600,
    });
    const result = await monta(
      cuenta({ has_password: false, auth_providers: ['google'] }),
    );
    act(() => result.current.handleLinkApple());
    expect(await confirma(result, '123456')).toBe('auth:apple.linkError');

    await act(async () => {
      await result.current.pideElCodigoDeConfirmacion();
    });
    act(() => result.current.cierraContrasenaParaGoogle());
    act(() => result.current.handleLinkApple());

    expect(result.current.yaConfirmado).toBe(true);
  });

  it('P20 Dadas dos llamadas solapadas, Cuando la primera falla con 429 después de que la segunda gastara su marca, Entonces no se restaura', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let fallaLaPrimera;
    let fallaLaSegunda;
    composition.unlinkAppleAccountUseCase.execute
      .mockImplementationOnce(
        () => new Promise((_, rechaza) => (fallaLaPrimera = rechaza)),
      )
      .mockImplementationOnce(
        () => new Promise((_, rechaza) => (fallaLaSegunda = rechaza)),
      );
    const result = await monta(
      cuenta({ has_password: false, auth_providers: ['apple', 'google'] }),
    );
    act(() => result.current.handleUnlinkApple());

    let primera;
    let segunda;
    await act(async () => {
      primera = result.current.confirmaContrasenaParaGoogle('111111');
    });
    await act(async () => {
      segunda = result.current.confirmaContrasenaParaGoogle('222222');
    });
    await act(async () => {
      fallaLaSegunda(
        Object.assign(new Error('x'), {
          status: 400,
          errorCode: 'APPLE_NOT_LINKED',
        }),
      );
      await segunda;
    });
    await act(async () => {
      fallaLaPrimera(Object.assign(new Error('x'), { status: 429 }));
      await primera;
    });

    act(() => result.current.cierraContrasenaParaGoogle());
    act(() => result.current.handleUnlinkApple());
    expect(result.current.yaConfirmado).toBe(false);
  });
});
