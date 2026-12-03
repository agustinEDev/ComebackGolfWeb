import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';

/**
 * El botón de Apple (ADR-016).
 *
 *   #    caso                                           | se espera
 *   -----|-----------------------------------------------|-------------------------------------------
 *   A1   sin VITE_APPLE_SERVICES_ID                      | no se pinta
 *   A2   navegador, configurado                          | «apple.signIn», negro/blanco por tokens, logo propio
 *   A3   mismo tamaño que el de Google                   | las clases de tamaño de Google, y min-h-11 (44 px)
 *   A3b  la misma constante en los dos botones           | `clasesDeBotonDeProveedor.js`
 *   A4   el texto que se le pase (registro)              | ese texto
 *   A5   pulsar en el navegador                          | sale a Apple con 'login' y la API; se desactiva
 *   A6   no se puede construir la ida                    | toast genérico, el botón vuelve a servir
 *   A7   app de iOS sin el plugin                        | no se pinta (nunca a appleid.apple.com)
 *   A8   app de iOS con el plugin: bien                  | entra.nonce = sha256(crudo); POST nativo; entra
 *   A9   app de iOS: la persona cierra la hoja           | sin toast, sin POST, el botón vuelve a servir
 *   A10  app de iOS: la API lo rechaza                   | toast con su texto
 *   A11  en las tres pantallas                           | Apple ENCIMA de Google
 *   A12  la página de la que venía, en la web            | se guarda DESPUÉS de preparar la ida;
 *                                                        | si prepararla falla, no se guarda
 *   A13  la página de la que venía, en iOS               | se sigue a ella tras entrar, como en la web
 *   A14  avisa de que hay un intento en marcha (iOS)     | onEnCurso(true) al pulsar; (false) al cancelar
 *   A14b por la web, mientras se prepara la ida          | onEnCurso(true): no se entra a la vez por
 *                                                        | el formulario
 *   A14c volver atrás con la página guardada (bfcache)   | onEnCurso(false) y el botón sirve otra vez;
 *                                                        | un pageshow normal no cambia nada
 *   A15  el botón se desmontó con la API contestando     | solo la sesión: usuario, CSRF y releerla;
 *                                                        | ni navega ni avisa
 *   A15b otro intento empezó después (otro botón)        | el viejo no pone sesión, ni navega, ni avisa;
 *                                                        | entró, así que la compartida se relee
 *   A16  app de iOS con el plugin y sin Services ID      | el botón sale (la hoja va con el bundle id)
 *   A17  iOS: la API falla (429) y se reintenta          | la página de vuelta no se gasta con el fallo;
 *                                                        | se gasta al entrar, y se sigue a ella
 *   A18  desmontado, la API falla (429)                  | sin aviso: ya no está en esa pantalla
 *   A19  desmontado, el plugin falla (no es cancelar)    | sin aviso
 *   A20  desmontado, entra                               | no gasta la página de vuelta guardada (puede
 *                                                        | ser de otra ida); montado, sí (A17)
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave }),
}));
vi.mock('framer-motion', () => ({
  motion: {
    button: ({ children, ...props }) => (
      <button
        {...Object.fromEntries(
          Object.entries(props).filter(([k]) => !k.startsWith('while')),
        )}
      >
        {children}
      </button>
    ),
  },
}));
const toast = vi.hoisted(() => ({
  error: vi.fn(),
  success: vi.fn(),
  info: vi.fn(),
}));
vi.mock('../../utils/toast', () => ({ default: toast }));
const auth = vi.hoisted(() => ({ setUser: vi.fn(), updateCsrfToken: vi.fn() }));
vi.mock('../../hooks/useAuthContext', () => ({ useAuthContext: () => auth }));
vi.mock('../../composition', () => ({
  appleLoginUseCase: { execute: vi.fn() },
}));
const navegaciones = vi.hoisted(() => []);
vi.mock('react-router', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    useNavigate: () => {
      const navega = real.useNavigate();
      return (...args) => {
        navegaciones.push(args);
        return navega(...args);
      };
    },
  };
});
const sesionCompartida = vi.hoisted(() => ({ consulta: vi.fn() }));
vi.mock('../../services/sesionCompartida', async (importOriginal) => ({
  ...(await importOriginal()),
  consultaLaSesion: sesionCompartida.consulta,
}));
vi.mock('../../composition/http', () => ({
  getApiBaseUrl: () => 'https://api.comebackgolf.com',
}));
const ida = vi.hoisted(() => ({ construye: vi.fn() }));
vi.mock('../../utils/appleSignIn', async (importOriginal) => ({
  ...(await importOriginal()),
  construyeLaIdaAApple: ida.construye,
}));
const vuelta = vi.hoisted(() => ({ guardada: null }));
vi.mock('../../utils/googleOAuth', () => ({
  guardaLaVueltaDeGoogle: vi.fn((from) => {
    vuelta.guardada = from?.pathname
      ? { ruta: `${from.pathname}${from.search ?? ''}`, cuenta: null }
      : null;
  }),
  miraLaVueltaDeGoogleConSuCuenta: vi.fn(() => vuelta.guardada),
  recogeLaVueltaDeGoogleConSuCuenta: vi.fn(() => {
    const guardada = vuelta.guardada;
    vuelta.guardada = null;
    return guardada;
  }),
  buildGoogleOAuthUrl: vi.fn(() => '#google'),
}));

const { default: AppleSignInButton, TAMANO_DEL_BOTON_DE_PROVEEDOR } =
  await import('./AppleSignInButton');
const { default: GoogleSignInButton } = await import('./GoogleSignInButton');
const { appleLoginUseCase } = await import('../../composition');
const { sha256Hex } = await import('../../utils/appleSignIn');
const { guardaLaVueltaDeGoogle, recogeLaVueltaDeGoogleConSuCuenta } =
  await import('../../utils/googleOAuth');

const IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ComebackGolfApp';
const conUserAgent = (valor) =>
  Object.defineProperty(navigator, 'userAgent', {
    value: valor,
    configurable: true,
  });

const pintar = (props = {}) =>
  render(
    <MemoryRouter>
      <AppleSignInButton {...props} />
    </MemoryRouter>,
  );

describe('AppleSignInButton (ADR-016)', () => {
  const uaOriginal = navigator.userAgent;

  beforeEach(() => {
    vi.stubEnv('VITE_APPLE_SERVICES_ID', 'com.comebackgolf.signin');
    ida.construye.mockResolvedValue('#apple');
  });

  afterEach(() => {
    navegaciones.length = 0;
    conUserAgent(uaOriginal);
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    globalThis.location.hash = '';
  });

  it('A1 sin Services ID no se pinta', () => {
    vi.stubEnv('VITE_APPLE_SERVICES_ID', '');
    const { container } = pintar();
    expect(container).toBeEmptyDOMElement();
  });

  it('A2 se pinta con su texto, los colores del tema y el logo propio', () => {
    pintar();
    const boton = screen.getByRole('button', { name: 'apple.signIn' });
    expect(boton.className).toContain('bg-apple');
    expect(boton.className).toContain('text-sobre-apple');
    // Sin colores fijos ni de marca: negro o blanco según el tema (HIG)
    expect(boton.className).not.toMatch(/bg-(black|white|forest|lime)/);
    const logo = boton.querySelector('svg');
    expect(logo).toHaveAttribute('fill', 'currentColor');
    expect(logo).toHaveAttribute('aria-hidden', 'true');
    expect(logo.querySelector('use, image')).toBeNull();
  });

  it('A3 del mismo tamaño que el de Google, y de 44 px como poco', () => {
    render(
      <MemoryRouter>
        <AppleSignInButton />
        <GoogleSignInButton />
      </MemoryRouter>,
    );
    const apple = screen.getByRole('button', { name: 'apple.signIn' });
    const google = screen.getByRole('button', {
      name: 'google.continueWithGoogle',
    });
    const TAMANO = [
      'w-full',
      'py-3',
      'px-3',
      'text-sm',
      'font-semibold',
      'gap-2',
      'whitespace-nowrap',
      'rounded-none',
    ];
    for (const clase of TAMANO) {
      expect(google.classList).toContain(clase);
      expect(apple.classList).toContain(clase);
    }
    expect(TAMANO_DEL_BOTON_DE_PROVEEDOR.split(' ')).toEqual(
      expect.arrayContaining([...TAMANO, 'min-h-11']),
    );
    // Las dos con TODAS las clases de la constante común, 44 px incluidos
    for (const clase of TAMANO_DEL_BOTON_DE_PROVEEDOR.split(' ')) {
      expect(google.classList).toContain(clase);
      expect(apple.classList).toContain(clase);
    }
  });

  it('A3b los dos botones usan la misma constante de tamaño', () => {
    for (const fichero of ['AppleSignInButton.jsx', 'GoogleSignInButton.jsx']) {
      const fuente = readFileSync(
        resolve(process.cwd(), 'src/components/ui', fichero),
        'utf8',
      );
      expect(fuente).toMatch(
        /import \{ TAMANO_DEL_BOTON_DE_PROVEEDOR \} from '\.\/clasesDeBotonDeProveedor'/,
      );
      expect(fuente).toContain('${TAMANO_DEL_BOTON_DE_PROVEEDOR}');
    }
  });

  it('A4 con el texto que se le pase', () => {
    pintar({ label: 'apple.signUp' });
    expect(
      screen.getByRole('button', { name: 'apple.signUp' }),
    ).toBeInTheDocument();
  });

  it('A5 en el navegador sale a Apple para entrar, con la API de este sitio', async () => {
    pintar();
    const boton = screen.getByRole('button', { name: 'apple.signIn' });
    fireEvent.click(boton);
    await waitFor(() => expect(globalThis.location.hash).toBe('#apple'));
    expect(ida.construye).toHaveBeenCalledWith(
      'login',
      'https://api.comebackgolf.com',
    );
    expect(boton).toBeDisabled();
  });

  it('A6 si no se puede preparar la ida, lo dice y vuelve a servir', async () => {
    ida.construye.mockRejectedValue(new Error('sin config'));
    pintar();
    const boton = screen.getByRole('button', { name: 'apple.signIn' });
    fireEvent.click(boton);
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('apple.genericError'),
    );
    expect(boton).toBeEnabled();
  });

  it('A7 en la app de iOS sin el plugin no se pinta', () => {
    conUserAgent(IOS);
    const { container } = pintar();
    expect(container).toBeEmptyDOMElement();
  });

  it('A8 en la app de iOS entra con la hoja nativa', async () => {
    conUserAgent(IOS);
    const entra = vi.fn().mockResolvedValue({
      authorizationCode: 'codigo',
      identityToken: 'id',
      givenName: 'Ana',
      familyName: 'Pérez',
    });
    vi.stubGlobal('Capacitor', { Plugins: { EntrarConApple: { entra } } });
    appleLoginUseCase.execute.mockResolvedValue({
      user: { id: 'u1', firstName: 'Ana' },
      csrfToken: 'c',
      isNewUser: true,
      nameMissing: false,
    });

    pintar();
    fireEvent.click(screen.getByRole('button', { name: 'apple.signIn' }));

    await waitFor(() => expect(auth.setUser).toHaveBeenCalled());
    const credencial = appleLoginUseCase.execute.mock.calls[0][0];
    expect(credencial).toEqual({
      authorizationCode: 'codigo',
      nonce: expect.stringMatching(/^[A-Za-z0-9\-_]{43}$/),
      // El de la hoja va a la API: comprueba en él el nonce (ADR-060)
      identityToken: 'id',
      givenName: 'Ana',
      familyName: 'Pérez',
    });
    expect(entra).toHaveBeenCalledWith({
      nonce: await sha256Hex(credencial.nonce),
    });
    // Nunca a appleid.apple.com dentro de iOS
    expect(ida.construye).not.toHaveBeenCalled();
  });

  it.each([[{ code: 'cancelado' }], [{ code: 1001 }]])(
    'A9 cerrar la hoja (%o) no es un fallo',
    async (cancelacion) => {
      conUserAgent(IOS);
      const entra = vi.fn().mockRejectedValue(cancelacion);
      vi.stubGlobal('Capacitor', { Plugins: { EntrarConApple: { entra } } });

      pintar();
      const boton = screen.getByRole('button', { name: 'apple.signIn' });
      fireEvent.click(boton);

      await waitFor(() => expect(boton).toBeEnabled());
      expect(entra).toHaveBeenCalled();
      expect(toast.error).not.toHaveBeenCalled();
      expect(appleLoginUseCase.execute).not.toHaveBeenCalled();
    },
  );

  it('A10 la API lo rechaza: su texto', async () => {
    conUserAgent(IOS);
    const entra = vi.fn().mockResolvedValue({ authorizationCode: 'c' });
    vi.stubGlobal('Capacitor', { Plugins: { EntrarConApple: { entra } } });
    appleLoginUseCase.execute.mockRejectedValue(
      Object.assign(new Error('x'), {
        status: 400,
        errorCode: 'APPLE_EMAIL_NOT_VERIFIED',
      }),
    );

    pintar();
    const boton = screen.getByRole('button', { name: 'apple.signIn' });
    fireEvent.click(boton);

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('apple.emailNotVerified'),
    );
    expect(boton).toBeEnabled();
  });

  it.each([
    'src/components/auth/SignInForm.jsx',
    'src/pages/Register.jsx',
    'src/pages/AppStart.jsx',
  ])('A11 %s pinta Apple encima de Google', (ruta) => {
    const fuente = readFileSync(resolve(process.cwd(), ruta), 'utf8');
    const apple = fuente.indexOf('<AppleSignInButton');
    const google = fuente.indexOf('<GoogleSignInButton');
    expect(apple).toBeGreaterThan(-1);
    expect(google).toBeGreaterThan(apple);
  });

  it('A12 la vuelta se guarda solo con la ida ya preparada', async () => {
    const orden = [];
    ida.construye.mockImplementation(async () => {
      orden.push('ida');
      return '#apple';
    });
    guardaLaVueltaDeGoogle.mockImplementationOnce(() => orden.push('vuelta'));
    pintar();
    fireEvent.click(screen.getByRole('button', { name: 'apple.signIn' }));
    await waitFor(() => expect(orden).toEqual(['ida', 'vuelta']));
  });

  it('A12b si no se puede preparar la ida, no se guarda la vuelta', async () => {
    ida.construye.mockRejectedValue(new Error('sin config'));
    pintar();
    fireEvent.click(screen.getByRole('button', { name: 'apple.signIn' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(guardaLaVueltaDeGoogle).not.toHaveBeenCalled();
  });

  it('A13 en iOS, tras entrar se sigue a la página de la que venía', async () => {
    conUserAgent(IOS);
    const entra = vi.fn().mockResolvedValue({ authorizationCode: 'c' });
    vi.stubGlobal('Capacitor', { Plugins: { EntrarConApple: { entra } } });
    appleLoginUseCase.execute.mockResolvedValue({
      user: { id: 'u1', firstName: 'Ana' },
      csrfToken: 'c',
      isNewUser: false,
      nameMissing: false,
    });

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/login',
            state: {
              from: { pathname: '/confirm-email-change', search: '?token=t' },
            },
          },
        ]}
      >
        <Routes>
          <Route path="/login" element={<AppleSignInButton />} />
          <Route
            path="/confirm-email-change"
            element={<p>confirmar el correo</p>}
          />
          <Route path="/dashboard" element={<p>panel</p>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'apple.signIn' }));

    expect(await screen.findByText('confirmar el correo')).toBeInTheDocument();
    expect(guardaLaVueltaDeGoogle).toHaveBeenCalledWith({
      pathname: '/confirm-email-change',
      search: '?token=t',
    });
  });

  it('A14 avisa de que hay un intento en marcha', async () => {
    conUserAgent(IOS);
    vi.stubGlobal('Capacitor', {
      Plugins: {
        EntrarConApple: {
          entra: vi.fn().mockRejectedValue({ code: 'cancelado' }),
        },
      },
    });
    const onEnCurso = vi.fn();
    pintar({ onEnCurso });
    expect(onEnCurso).toHaveBeenLastCalledWith(false);
    fireEvent.click(screen.getByRole('button', { name: 'apple.signIn' }));
    expect(onEnCurso).toHaveBeenCalledWith(true);
    await waitFor(() => expect(onEnCurso).toHaveBeenLastCalledWith(false));
  });

  it('A14b por la web, el intento se avisa mientras se prepara la ida', async () => {
    let lista;
    ida.construye.mockReturnValue(
      new Promise((r) => {
        lista = r;
      }),
    );
    const onEnCurso = vi.fn();
    pintar({ onEnCurso });
    fireEvent.click(screen.getByRole('button', { name: 'apple.signIn' }));
    await waitFor(() => expect(onEnCurso).toHaveBeenLastCalledWith(true));
    lista('#apple');
    await waitFor(() => expect(globalThis.location.hash).toBe('#apple'));
    expect(onEnCurso).toHaveBeenLastCalledWith(true);
  });

  it('A14c al volver atrás con la página guardada, deja de estar en marcha', async () => {
    const onEnCurso = vi.fn();
    pintar({ onEnCurso });
    const boton = screen.getByRole('button', { name: 'apple.signIn' });
    fireEvent.click(boton);
    await waitFor(() => expect(globalThis.location.hash).toBe('#apple'));
    expect(boton).toBeDisabled();

    // Un pageshow corriente (no de la caché) no cambia nada
    act(() => {
      globalThis.dispatchEvent(
        Object.assign(new window.Event('pageshow'), { persisted: false }),
      );
    });
    expect(boton).toBeDisabled();

    act(() => {
      globalThis.dispatchEvent(
        Object.assign(new window.Event('pageshow'), { persisted: true }),
      );
    });
    expect(boton).toBeEnabled();
    expect(onEnCurso).toHaveBeenLastCalledWith(false);
  });

  const conHoja = () =>
    vi.stubGlobal('Capacitor', {
      Plugins: {
        EntrarConApple: {
          entra: vi.fn().mockResolvedValue({ authorizationCode: 'c' }),
        },
      },
    });
  const sesionDeAna = {
    user: { id: 'u1', firstName: 'Ana' },
    csrfToken: 'c',
    isNewUser: false,
    nameMissing: false,
  };
  const pendiente = () => {
    let contesta;
    let falla;
    const promesa = new Promise((r, f) => {
      contesta = r;
      falla = f;
    });
    return { promesa, contesta: (v) => contesta(v), falla: (e) => falla(e) };
  };

  it('A15 desmontado con la API contestando: la sesión se aplica y se confirma', async () => {
    conUserAgent(IOS);
    conHoja();
    sesionCompartida.consulta.mockResolvedValue(undefined);
    const api = pendiente();
    appleLoginUseCase.execute.mockReturnValue(api.promesa);
    const { unmount } = pintar();
    fireEvent.click(screen.getByRole('button', { name: 'apple.signIn' }));
    await waitFor(() => expect(appleLoginUseCase.execute).toHaveBeenCalled());

    unmount();
    api.contesta(sesionDeAna);

    await waitFor(() =>
      expect(auth.setUser).toHaveBeenCalledWith(sesionDeAna.user),
    );
    expect(auth.updateCsrfToken).toHaveBeenCalledWith('c');
    await waitFor(() =>
      expect(sesionCompartida.consulta).toHaveBeenCalledWith({ forzar: true }),
    );
    // Ni navega ni avisa: ya está en otra pantalla
    expect(navegaciones).toEqual([]);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
  });

  it('A15b si después empezó otro intento, el resultado del viejo se descarta', async () => {
    conUserAgent(IOS);
    conHoja();
    const viejo = pendiente();
    appleLoginUseCase.execute.mockReturnValueOnce(viejo.promesa);
    const primero = pintar();
    fireEvent.click(screen.getByRole('button', { name: 'apple.signIn' }));
    await waitFor(() => expect(appleLoginUseCase.execute).toHaveBeenCalled());
    primero.unmount();

    // Otro botón (otra pantalla), otro intento, que se queda en la hoja
    const hoja = pendiente();
    vi.stubGlobal('Capacitor', {
      Plugins: { EntrarConApple: { entra: () => hoja.promesa } },
    });
    pintar();
    fireEvent.click(screen.getByRole('button', { name: 'apple.signIn' }));

    viejo.contesta(sesionDeAna);
    await new Promise((r) => setTimeout(r, 0));

    expect(auth.setUser).not.toHaveBeenCalled();
    expect(auth.updateCsrfToken).not.toHaveBeenCalled();
    expect(navegaciones).toEqual([]);
    expect(toast.success).not.toHaveBeenCalled();
    // Pero entró: la API puso sus cookies, y la sesión compartida se relee
    await waitFor(() =>
      expect(sesionCompartida.consulta).toHaveBeenCalledWith({ forzar: true }),
    );
  });

  it('A16 en la app de iOS con el plugin no hace falta el Services ID', () => {
    vi.stubEnv('VITE_APPLE_SERVICES_ID', '');
    conUserAgent(IOS);
    conHoja();
    pintar();
    expect(
      screen.getByRole('button', { name: 'apple.signIn' }),
    ).toBeInTheDocument();
  });

  it('A17 un 429 no gasta la página de vuelta; el reintento sigue a ella', async () => {
    conUserAgent(IOS);
    const entra = vi.fn().mockResolvedValue({ authorizationCode: 'c' });
    vi.stubGlobal('Capacitor', { Plugins: { EntrarConApple: { entra } } });
    appleLoginUseCase.execute
      .mockRejectedValueOnce(Object.assign(new Error('x'), { status: 429 }))
      .mockResolvedValueOnce({
        user: { id: 'u1', firstName: 'Ana' },
        csrfToken: 'c',
        isNewUser: false,
        nameMissing: false,
      });

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/login',
            state: {
              from: { pathname: '/confirm-email-change', search: '?token=t' },
            },
          },
        ]}
      >
        <Routes>
          <Route path="/login" element={<AppleSignInButton />} />
          <Route
            path="/confirm-email-change"
            element={<p>confirmar el correo</p>}
          />
          <Route path="/dashboard" element={<p>panel</p>} />
        </Routes>
      </MemoryRouter>,
    );
    const boton = screen.getByRole('button', { name: 'apple.signIn' });
    fireEvent.click(boton);
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('apple.rateLimited'),
    );
    // El fallo no la gasta
    expect(recogeLaVueltaDeGoogleConSuCuenta).not.toHaveBeenCalled();
    expect(vuelta.guardada).toEqual({
      ruta: '/confirm-email-change?token=t',
      cuenta: null,
    });

    await waitFor(() => expect(boton).toBeEnabled());
    fireEvent.click(boton);
    expect(await screen.findByText('confirmar el correo')).toBeInTheDocument();
    expect(recogeLaVueltaDeGoogleConSuCuenta).toHaveBeenCalledOnce();
  });

  it('A18 desmontado, un fallo de la API no avisa', async () => {
    conUserAgent(IOS);
    conHoja();
    const api = pendiente();
    appleLoginUseCase.execute.mockReturnValue(api.promesa);
    const { unmount } = pintar();
    fireEvent.click(screen.getByRole('button', { name: 'apple.signIn' }));
    await waitFor(() => expect(appleLoginUseCase.execute).toHaveBeenCalled());

    unmount();
    api.falla(Object.assign(new Error('x'), { status: 429 }));
    await new Promise((r) => setTimeout(r, 0));

    expect(toast.error).not.toHaveBeenCalled();
    expect(auth.setUser).not.toHaveBeenCalled();
  });

  it('A19 desmontado, un fallo del plugin no avisa', async () => {
    conUserAgent(IOS);
    const hoja = pendiente();
    const entra = vi.fn(() => hoja.promesa);
    vi.stubGlobal('Capacitor', { Plugins: { EntrarConApple: { entra } } });
    const { unmount } = pintar();
    fireEvent.click(screen.getByRole('button', { name: 'apple.signIn' }));

    // La hoja ya está abierta (si no, el rechazo no tendría aún quien lo recoja)
    await waitFor(() => expect(entra).toHaveBeenCalled());
    unmount();
    hoja.falla(Object.assign(new Error('roto'), { code: 'x' }));
    await new Promise((r) => setTimeout(r, 0));

    expect(toast.error).not.toHaveBeenCalled();
    expect(appleLoginUseCase.execute).not.toHaveBeenCalled();
  });

  it('A20 desmontado, entrar no gasta la página de vuelta guardada', async () => {
    conUserAgent(IOS);
    conHoja();
    sesionCompartida.consulta.mockResolvedValue(undefined);
    const api = pendiente();
    appleLoginUseCase.execute.mockReturnValue(api.promesa);
    const { unmount } = pintar();
    fireEvent.click(screen.getByRole('button', { name: 'apple.signIn' }));
    await waitFor(() => expect(appleLoginUseCase.execute).toHaveBeenCalled());

    unmount();
    // Otra ida guarda la suya mientras tanto
    vuelta.guardada = {
      ruta: '/confirm-email-change?token=otra',
      cuenta: null,
    };
    api.contesta(sesionDeAna);

    await waitFor(() => expect(auth.setUser).toHaveBeenCalled());
    expect(recogeLaVueltaDeGoogleConSuCuenta).not.toHaveBeenCalled();
    expect(vuelta.guardada).toEqual({
      ruta: '/confirm-email-change?token=otra',
      cuenta: null,
    });
  });
});
