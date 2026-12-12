import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router';

/**
 * La vuelta de Apple (ADR-016), con la ida de verdad (`appleSignIn.js`): el
 * state y el nonce se guardan como lo hace el botón.
 *
 *   #    vuelta                                        | se espera
 *   -----|---------------------------------------------|-------------------------------------------
 *   C1   cualquiera                                   | ni ticket ni state en la barra
 *   C2   state que no es el guardado                  | apple.callbackError, SIN POST
 *   C3   sin ida guardada (otra pestaña)              | apple.callbackError, SIN POST
 *   C4   ?error=user_cancelled_authorize&state        | apple.cancelled, SIN POST
 *   C5   ?error=generic&state / sin ticket            | apple.genericError (o linkError), SIN POST
 *   C6   ?error=generic sin state                     | apple.callbackError, SIN POST
 *   C7   login bien                                   | POST {ticket, nonce crudo}; al panel; lo guardado, gastado
 *   C8   login con name_missing                       | a completar el perfil, pidiendo el nombre
 *   C9   alta con nombre                              | a completar el perfil, sin pedir el nombre
 *   C10  link bien                                    | POST de vincular, toast y al perfil
 *   C10b link bien                                    | recarga la sesión ANTES de ir al perfil;
 *                                                     | si recargar falla, va igual
 *   C11  fallos de la API                             | su texto; con otro Apple, botón de entrar con correo
 *   C12  la vuelta de la app, en el navegador          | botón para volver a la app, SIN POST
 *   C13  ticket con state válido pero sin nonce        | apple.missingNonce, SIN POST
 *   C14  algo lanza antes de llamar a la API           | la pantalla de error (genericError), no
 *                                                     | una espera sin fin; SIN POST
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave, i18n: { language: 'es' } }),
}));
const toast = vi.hoisted(() => ({
  error: vi.fn(),
  success: vi.fn(),
  info: vi.fn(),
}));
vi.mock('../utils/toast', () => ({ default: toast }));
const auth = vi.hoisted(() => ({ setUser: vi.fn(), updateCsrfToken: vi.fn() }));
vi.mock('../hooks/useAuthContext', () => ({ useAuthContext: () => auth }));
vi.mock('../composition', () => ({
  appleLoginUseCase: { execute: vi.fn() },
  linkAppleAccountUseCase: { execute: vi.fn() },
}));
const sesionCompartida = vi.hoisted(() => ({ consulta: vi.fn() }));
vi.mock('../services/sesionCompartida', async (importOriginal) => ({
  ...(await importOriginal()),
  consultaLaSesion: sesionCompartida.consulta,
}));
const saleA = vi.hoisted(() => vi.fn());
const comprobar = vi.hoisted(() => ({ lanza: false }));
vi.mock('../utils/appleSignIn', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    compruebaLaVueltaDeApple: (...args) => {
      if (comprobar.lanza) throw new Error('almacenamiento bloqueado');
      return real.compruebaLaVueltaDeApple(...args);
    },
  };
});
vi.mock('../utils/saleA', () => ({ saleA }));

const { appleLoginUseCase, linkAppleAccountUseCase } =
  await import('../composition');
const { construyeLaIdaAApple } = await import('../utils/appleSignIn');
const { default: AppleCallback } = await import('./AppleCallback');

const Destino = ({ nombre }) => {
  const location = useLocation();
  return (
    <p>
      {nombre}
      {location.state?.faltaElNombre ? ' pidiendo el nombre' : ''}
      {location.state?.from ? ` después ${location.state.from.pathname}` : ''}
    </p>
  );
};

const abrir = (query, ruta = '/auth/apple/callback') => {
  window.history.replaceState(null, '', `${ruta}${query}`);
  render(
    <BrowserRouter>
      <Routes>
        <Route path="/auth/apple/callback" element={<AppleCallback />} />
        <Route path="/auth/apple/app-callback" element={<AppleCallback />} />
        <Route
          path="/auth/complete-profile"
          element={<Destino nombre="completar perfil" />}
        />
        <Route path="/dashboard" element={<Destino nombre="panel" />} />
        <Route path="/profile/edit" element={<Destino nombre="perfil" />} />
      </Routes>
    </BrowserRouter>,
  );
};

/** Sale a Apple como el botón y devuelve el state y el nonce guardados. */
const sale = async (flow = 'login') => {
  const url = await construyeLaIdaAApple(flow, 'https://api.example.com');
  return {
    state: new globalThis.URL(url).searchParams.get('state'),
    nonce: sessionStorage.getItem('apple_oauth_nonce'),
  };
};

const sinPost = () => {
  expect(appleLoginUseCase.execute).not.toHaveBeenCalled();
  expect(linkAppleAccountUseCase.execute).not.toHaveBeenCalled();
};

const sesion = (extra = {}) => ({
  user: { id: 'u1', firstName: 'Ana' },
  csrfToken: 'csrf',
  isNewUser: false,
  nameMissing: false,
  ...extra,
});

describe('AppleCallback (ADR-016)', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_APPLE_SERVICES_ID', 'com.comebackgolf.signin');
    sessionStorage.clear();
    sesionCompartida.consulta.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('C1b la barra ya está limpia cuando se llama a la API', async () => {
    const { state } = await sale();
    let barraAlLlamar;
    appleLoginUseCase.execute.mockImplementation(async () => {
      barraAlLlamar = globalThis.location.href;
      return new Promise(() => {});
    });
    abrir(`?ticket=secreto&state=${encodeURIComponent(state)}`);
    await waitFor(() => expect(appleLoginUseCase.execute).toHaveBeenCalled());
    expect(barraAlLlamar).not.toContain('secreto');
    expect(barraAlLlamar).not.toContain('state=');
  });

  it('C4b cancelar al vincular: su propio texto', async () => {
    const { state } = await sale('link');
    abrir(`?error=user_cancelled_authorize&state=${state}`);
    expect(await screen.findByText('apple.cancelledLink')).toBeInTheDocument();
    sinPost();
  });

  it('C1 el ticket y el state salen de la barra', async () => {
    const { state } = await sale();
    appleLoginUseCase.execute.mockReturnValue(new Promise(() => {}));
    abrir(`?ticket=secreto&state=${encodeURIComponent(state)}&otro=1`);
    await waitFor(() => expect(globalThis.location.search).toBe('?otro=1'));
    expect(globalThis.location.href).not.toContain('secreto');
  });

  it('C2 un state que no es el guardado: error y ni se pregunta', async () => {
    await sale();
    abrir(`?ticket=t&state=login:${'f'.repeat(32)}`);
    expect(await screen.findByText('apple.callbackError')).toBeInTheDocument();
    expect(screen.getByText('apple.errorTitle')).toBeInTheDocument();
    sinPost();
    // Lo guardado se gastó: no sirve para otra vuelta
    expect(sessionStorage.getItem('apple_oauth_state')).toBeNull();
    expect(sessionStorage.getItem('apple_oauth_nonce')).toBeNull();
  });

  it('C3 sin ida guardada (la vuelta llegó a otra pestaña)', async () => {
    abrir(`?ticket=t&state=login:${'a'.repeat(32)}`);
    expect(await screen.findByText('apple.callbackError')).toBeInTheDocument();
    sinPost();
  });

  it('C4 cancelar en Apple: lo dice, sin llamar a la API', async () => {
    const { state } = await sale();
    abrir(`?error=user_cancelled_authorize&state=${state}`);
    expect(await screen.findByText('apple.cancelled')).toBeInTheDocument();
    sinPost();
    expect(sessionStorage.length).toBe(0);
  });

  it.each([
    ['login', '?error=generic', 'apple.genericError'],
    ['login', '', 'apple.genericError'],
    ['link', '?error=generic', 'apple.linkError'],
  ])('C5 %s con %s: %s, sin llamar a la API', async (flow, query, texto) => {
    const { state } = await sale(flow);
    abrir(`${query ? `${query}&` : '?'}state=${state}`);
    expect(await screen.findByText(texto)).toBeInTheDocument();
    sinPost();
  });

  it('C6 ?error=generic sin state', async () => {
    await sale();
    abrir('?error=generic');
    expect(await screen.findByText('apple.callbackError')).toBeInTheDocument();
    sinPost();
    expect(sessionStorage.length).toBe(0);
  });

  it('C7 login: manda el ticket con el nonce en crudo y entra', async () => {
    const { state, nonce } = await sale();
    appleLoginUseCase.execute.mockResolvedValue(sesion());

    abrir(`?ticket=el-ticket&state=${state}`);

    expect(await screen.findByText('panel')).toBeInTheDocument();
    expect(appleLoginUseCase.execute).toHaveBeenCalledWith({
      ticket: 'el-ticket',
      nonce,
    });
    expect(auth.setUser).toHaveBeenCalledWith(sesion().user);
    expect(auth.updateCsrfToken).toHaveBeenCalledWith('csrf');
    expect(toast.success).toHaveBeenCalledWith('login.welcomeMessage', {
      id: 'aviso-bienvenida',
    });
    expect(sessionStorage.length).toBe(0);
  });

  it('C8 cuenta que ya existía, sin nombre: a pedirlo, guardando a dónde iba', async () => {
    const { state } = await sale();
    sessionStorage.setItem('vuelta_tras_entrar', '/competitions/7');
    appleLoginUseCase.execute.mockResolvedValue(sesion({ nameMissing: true }));

    abrir(`?ticket=t&state=${state}`);

    expect(
      await screen.findByText(
        'completar perfil pidiendo el nombre después /competitions/7',
      ),
    ).toBeInTheDocument();
    // Ni bienvenida de alta ni la de entrar: aún falta el nombre
    expect(toast.info).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('C8b alta sin nombre: bienvenida, y la vuelta guardada se olvida', async () => {
    const { state } = await sale();
    sessionStorage.setItem('vuelta_tras_entrar', '/competitions/7');
    appleLoginUseCase.execute.mockResolvedValue(
      sesion({ nameMissing: true, isNewUser: true }),
    );

    abrir(`?ticket=t&state=${state}`);

    expect(
      await screen.findByText('completar perfil pidiendo el nombre'),
    ).toBeInTheDocument();
    expect(toast.info).toHaveBeenCalledWith('google.welcomeNewUser', {
      id: 'aviso-bienvenida',
    });
    expect(sessionStorage.getItem('vuelta_tras_entrar')).toBeNull();
  });

  it('C9 alta con nombre: a completar el perfil, sin pedirlo', async () => {
    const { state } = await sale();
    appleLoginUseCase.execute.mockResolvedValue(sesion({ isNewUser: true }));

    abrir(`?ticket=t&state=${state}`);

    expect(await screen.findByText('completar perfil')).toBeInTheDocument();
    expect(toast.info).toHaveBeenCalledWith('google.welcomeNewUser', {
      id: 'aviso-bienvenida',
    });
  });

  it('C10b vincular: la sesión se recarga antes de volver al perfil', async () => {
    const { state } = await sale('link');
    linkAppleAccountUseCase.execute.mockResolvedValue({ provider: 'apple' });
    let termina;
    sesionCompartida.consulta.mockReturnValue(
      new Promise((r) => {
        termina = r;
      }),
    );

    abrir(`?ticket=t&state=${state}`);

    await waitFor(() =>
      expect(sesionCompartida.consulta).toHaveBeenCalledWith({ forzar: true }),
    );
    expect(screen.queryByText('perfil')).not.toBeInTheDocument();
    termina();
    expect(await screen.findByText('perfil')).toBeInTheDocument();
  });

  it('C10c vincular: si recargar la sesión falla, vuelve al perfil igual', async () => {
    const { state } = await sale('link');
    linkAppleAccountUseCase.execute.mockResolvedValue({ provider: 'apple' });
    sesionCompartida.consulta.mockRejectedValue(new Error('red'));
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});

    abrir(`?ticket=t&state=${state}`);

    expect(await screen.findByText('perfil')).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('apple.linkSuccess');
    aviso.mockRestore();
  });

  it('C10 vincular: llama a vincular y vuelve al perfil', async () => {
    const { state, nonce } = await sale('link');
    linkAppleAccountUseCase.execute.mockResolvedValue({ provider: 'apple' });

    abrir(`?ticket=t&state=${state}`);

    expect(await screen.findByText('perfil')).toBeInTheDocument();
    expect(linkAppleAccountUseCase.execute).toHaveBeenCalledWith({
      ticket: 't',
      nonce,
    });
    expect(appleLoginUseCase.execute).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('apple.linkSuccess');
  });

  it.each([
    [
      'login',
      'APPLE_AUTH_FAILED',
      400,
      'apple.authFailed',
      'login.signInButton',
    ],
    [
      'login',
      'APPLE_ACCOUNT_LINKED_TO_ANOTHER_APPLE',
      409,
      'apple.linkedToAnotherApple',
      'appStart.signInWithEmail',
    ],
    ['login', undefined, 429, 'apple.rateLimited', 'login.signInButton'],
    [
      'link',
      'APPLE_ALREADY_LINKED_TO_ANOTHER_ACCOUNT',
      409,
      'apple.alreadyLinkedToAnotherAccount',
      'google.backToProfile',
    ],
    [
      'link',
      'REAUTHENTICATION_REQUIRED',
      403,
      'apple.reauthRequired',
      'google.backToProfile',
    ],
  ])(
    'C11 %s con %s (%s): %s y el botón %s',
    async (flow, errorCode, status, texto, boton) => {
      const { state } = await sale(flow);
      const caso =
        flow === 'link' ? linkAppleAccountUseCase : appleLoginUseCase;
      caso.execute.mockRejectedValue(
        Object.assign(new Error('x'), { errorCode, status }),
      );

      abrir(`?ticket=t&state=${state}`);

      expect(await screen.findByText(texto)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: boton })).toBeInTheDocument();
    },
  );

  it('C12 la vuelta de una ida de la app, en el navegador: a la app', async () => {
    const state = `login:${'e'.repeat(32)}.app`;
    abrir(`?ticket=t&state=${state}`, '/auth/apple/app-callback');

    const boton = await screen.findByRole('button', {
      name: 'google.backToApp',
    });
    sinPost();
    boton.click();
    expect(saleA).toHaveBeenCalledWith(
      expect.stringMatching(
        /^intent:\/\/[^/]+\/auth\/apple\/app-callback\?ticket=t&state=login%3Ae{32}\.app#Intent;scheme=https;package=com\.comebackgolf\.app;end$/,
      ),
    );
  });

  it('C13 state válido pero sin el nonce guardado', async () => {
    const { state } = await sale();
    sessionStorage.removeItem('apple_oauth_nonce');
    abrir(`?ticket=t&state=${state}`);
    expect(await screen.findByText('apple.missingNonce')).toBeInTheDocument();
    sinPost();
  });

  it('C14 si algo lanza antes de la API, la pantalla de error y no la espera', async () => {
    const { state } = await sale();
    comprobar.lanza = true;
    try {
      abrir(`?ticket=t&state=${state}`);
      expect(await screen.findByText('apple.genericError')).toBeInTheDocument();
      expect(screen.getByText('apple.errorTitle')).toBeInTheDocument();
      sinPost();
    } finally {
      comprobar.lanza = false;
    }
  });
});
