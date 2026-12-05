import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router';
import { violacionesDeAccesibilidad } from '../../pruebas/violacionesDeAccesibilidad';

/**
 * «Eliminar mi cuenta» (1 dic 2026): la página pública que pide Google Play y
 * donde quien tiene sesión confirma.
 *
 *   #   | situación                              | qué se ve / qué pasa
 *   ----|----------------------------------------|---------------------------------------------
 *   S1  | sin sesión                             | lo que pasa, «Entrar para eliminar tu cuenta»
 *       |                                        | (a /login, volviendo aquí) y el correo de ayuda;
 *       |                                        | sin formulario, cabecera pública
 *   S2  | mientras se sabe si hay sesión         | ni formulario ni «Entrar»
 *   P1  | con contraseña                         | su campo; «Eliminar» apagado hasta escribirla;
 *       |                                        | cabecera con sesión
 *   P2  | contraseña buena, «deleted»            | «Tu cuenta se ha eliminado»; el dispositivo se
 *       |                                        | limpia YA sin salir; «Ir al inicio» recarga
 *   P3  | la API dice otra cosa que «deleted»    | el repositorio lo rechaza: el aviso de siempre,
 *       |                                        | nada se limpia y no se dice «eliminada»
 *   P4  | contraseña mal (401)                   | el aviso bajo el campo; nada se limpia
 *   P5  | administrador (403)                    | su aviso
 *   P6  | demasiados intentos (429)              | su aviso
 *   C1  | sin contraseña (solo Google)           | «Enviarme un código», sin campo de contraseña
 *   C2  | pide el código                         | campo numérico de un solo uso; reenviar a los 60 s
 *   C3  | código incompleto                      | su aviso, sin preguntar
 *   C4  | código mal (400)                       | su aviso
 *   C5  | código bueno                           | se elimina con `{code}`
 *   C6  | pedir el código: 429                   | su aviso, sin campo
 *   C7  | pedir el código: la cuenta tiene clave | pasa a la contraseña con su aviso
 *   C8  | la copia sin conexión (sin el dato),   | contraseña mientras no se sabe; código en
 *       | y luego la sesión confirmada           | cuanto llega `has_password: false`
 *   B1  | 409 ACCOUNT_IN_ACTIVE_COMPETITION      | aviso (título y frase), sin la línea de error;
 *       | con una competición y una partida      | competición → /competitions/{id} con su nombre
 *       |                                        | y su papel; partida → /quick-matches/{id}/scoring,
 *       |                                        | «Partida rápida del {día en el idioma}» y su papel
 *   B2  | tipo y papel que no se conocen         | se listan igual, sin enlace y con el genérico
 *   B3  | 409 sin lista                          | el aviso sale igual, sin lista
 *   B4  | se vuelve a intentar                   | el aviso desaparece; el formulario sigue
 *       |                                        | sirviendo y nada se limpia mientras
 *   X1  | accesibilidad                          | axe sin nada, en cada estado (también el aviso)
 */

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, opciones) => {
      const valor = opciones?.segundos ?? opciones?.name ?? opciones?.date;
      return valor !== undefined ? `${clave}:${valor}` : clave;
    },
    i18n: { language: 'es' },
  }),
}));

let mockSesion;
vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => mockSesion,
}));

const olvidaLoDeLaCuenta = vi.hoisted(() => vi.fn());
vi.mock('../../utils/loDeLaCuentaEnEsteMovil', () => ({
  olvidaLoDeLaCuentaEnEsteMovil: (...a) => olvidaLoDeLaCuenta(...a),
}));

vi.mock('../../components/layout/Header', () => ({
  default: () => <header data-testid="cabecera-publica" />,
}));
vi.mock('../../components/layout/HeaderAuth', () => ({
  default: () => <header data-testid="cabecera-con-sesion" />,
}));
vi.mock('../../components/layout/Footer', () => ({ default: () => null }));

const mockLogout = vi.fn();
vi.mock('../../hooks/useLogout', () => ({
  useLogout: () => ({ logout: mockLogout }),
}));

vi.mock('../../utils/standalone', async (original) => ({
  ...(await original()),
  inicioSinSesion: () => '/start',
}));

const mockPedirCodigo = vi.fn();
const mockEliminar = vi.fn();
vi.mock('../../composition', () => ({
  requestAccountDeletionCodeUseCase: {
    execute: (...a) => mockPedirCodigo(...a),
  },
  deleteOwnAccountUseCase: { execute: (...a) => mockEliminar(...a) },
}));

const { default: DeleteAccount } = await import('./DeleteAccount');

const conContrasena = { id: 'u1', has_password: true, email: 'a@b.es' };
const soloGoogle = { id: 'u1', has_password: false, email: 'a@b.es' };

const fallo = (status, errorCode = null) =>
  Object.assign(new Error('x'), { status, errorCode });

// El 409 de la API cuando la cuenta está en algo que no ha terminado: `data` es el cuerpo
const enJuego = (blocking) =>
  Object.assign(new Error('x'), {
    status: 409,
    errorCode: 'ACCOUNT_IN_ACTIVE_COMPETITION',
    data: {
      detail: 'x',
      error_code: 'ACCOUNT_IN_ACTIVE_COMPETITION',
      ...(blocking === undefined ? {} : { blocking }),
    },
  });
const BLOQUEOS = [
  { type: 'competition', id: 'c1', name: 'Copa de Otoño', role: 'organizer' },
  // La API manda el instante de la partida, con su huso (2 dic 2026)
  {
    type: 'quick_match',
    id: 'q1',
    name: '2026-12-01T18:30:00+01:00',
    role: 'player',
  },
];

let mockEstadoDelLogin;
const Login = () => {
  mockEstadoDelLogin = useLocation().state;
  return <p>pantalla de entrar</p>;
};

const pinta = () =>
  render(
    <MemoryRouter initialEntries={['/delete-account']}>
      <Routes>
        <Route path="/delete-account" element={<DeleteAccount />} />
        <Route path="/login" element={<Login />} />
      </Routes>
    </MemoryRouter>,
  );

const escribeLaContrasena = (valor = 'Secreta1!') =>
  fireEvent.change(screen.getByLabelText('deleteAccount.passwordLabel'), {
    target: { value: valor },
  });
const pulsaEliminar = async () => {
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'deleteAccount.submit' }),
    );
  });
};
const pideElCodigo = async () => {
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: 'deleteAccount.sendCode' }),
    );
  });
};

beforeEach(() => {
  mockSesion = { user: null, loading: false };
  mockLogout.mockReset().mockResolvedValue(undefined);
  mockPedirCodigo.mockReset().mockResolvedValue(undefined);
  mockEliminar.mockReset();
  mockEstadoDelLogin = undefined;
  vi.stubGlobal('location', {
    ...globalThis.location,
    href: '/delete-account',
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Eliminar mi cuenta · sin sesión', () => {
  it('S1: explica qué pasa y lleva a entrar, volviendo aquí', () => {
    pinta();

    expect(screen.getByTestId('cabecera-publica')).toBeInTheDocument();
    for (const clave of [
      'deleteAccount.whatHappens.now',
      'deleteAccount.whatHappens.kept',
      'deleteAccount.whatHappens.blocked',
      'deleteAccount.whatHappens.terms',
      'deleteAccount.cantSignIn',
      'deleteAccount.keepAccount.title',
    ])
      expect(screen.getByText(clave)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'deleteAccount.privacyLink' }),
    ).toHaveAttribute('href', '/privacy');
    expect(
      screen.queryByLabelText('deleteAccount.passwordLabel'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'deleteAccount.submit' }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'deleteAccount.signIn' }));

    expect(screen.getByText('pantalla de entrar')).toBeInTheDocument();
    expect(mockEstadoDelLogin.from.pathname).toBe('/delete-account');
  });

  it('S2: mientras se sabe si hay sesión, ni formulario ni «Entrar»', () => {
    mockSesion = { user: null, loading: true };
    pinta();

    expect(
      screen.queryByRole('link', { name: 'deleteAccount.signIn' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'deleteAccount.submit' }),
    ).not.toBeInTheDocument();
  });
});

describe('Eliminar mi cuenta · con contraseña', () => {
  beforeEach(() => {
    mockSesion = { user: conContrasena, loading: false };
  });

  it('P1: pide la contraseña, con la cabecera de la sesión', () => {
    pinta();

    expect(screen.getByTestId('cabecera-con-sesion')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'deleteAccount.signIn' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'deleteAccount.sendCode' }),
    ).not.toBeInTheDocument();
    const boton = screen.getByRole('button', { name: 'deleteAccount.submit' });
    expect(boton).toBeDisabled();

    escribeLaContrasena();

    expect(boton).toBeEnabled();
  });

  it('P2: eliminada — lo dice, limpia el dispositivo sin irse, y «Ir al inicio» recarga', async () => {
    mockEliminar.mockResolvedValue('deleted');
    pinta();

    escribeLaContrasena('Secreta1!');
    await pulsaEliminar();

    expect(mockEliminar).toHaveBeenCalledWith({ password: 'Secreta1!' });
    expect(
      screen.getByText('deleteAccount.result.deleted'),
    ).toBeInTheDocument();
    // Limpio YA, por si se cierra la aplicación aquí mismo, y sin salir
    expect(mockLogout).toHaveBeenCalledWith({
      skipBackendCall: true,
      quedarseEnLaPagina: true,
    });
    expect(globalThis.location.href).toBe('/delete-account');
    expect(
      screen.queryByLabelText('deleteAccount.passwordLabel'),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'deleteAccount.goHome' }),
    );

    expect(globalThis.location.href).toBe('/start');
  });

  it('B5: eliminada, se borra lo que este móvil guardaba de esa cuenta (avisos, «Más tarde»)', async () => {
    olvidaLoDeLaCuenta.mockClear();
    mockEliminar.mockResolvedValue('deleted');
    pinta();
    escribeLaContrasena('Secreta1!');
    await pulsaEliminar();
    expect(olvidaLoDeLaCuenta).toHaveBeenCalledWith(mockSesion.user.id);
  });

  it('B5: si no se elimina, no se borra nada', async () => {
    olvidaLoDeLaCuenta.mockClear();
    mockEliminar.mockRejectedValue(new Error('red'));
    pinta();
    escribeLaContrasena('Secreta1!');
    await pulsaEliminar();
    expect(olvidaLoDeLaCuenta).not.toHaveBeenCalled();
  });

  it('P2b: el resultado sigue a la vista cuando la sesión desaparece', async () => {
    mockEliminar.mockResolvedValue('deleted');
    const { rerender } = pinta();
    escribeLaContrasena();
    await pulsaEliminar();

    mockSesion = { user: null, loading: false };
    rerender(
      <MemoryRouter initialEntries={['/delete-account']}>
        <Routes>
          <Route path="/delete-account" element={<DeleteAccount />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      screen.getByText('deleteAccount.result.deleted'),
    ).toBeInTheDocument();
  });

  it('P3: un resultado que no es «deleted» no se da por eliminada', async () => {
    // Lo que lanza el repositorio con un 200 que no dice «deleted»
    mockEliminar.mockRejectedValue(
      new Error('Unexpected account deletion result: deactivated'),
    );
    pinta();

    escribeLaContrasena();
    await pulsaEliminar();

    expect(screen.getByRole('alert')).toHaveTextContent(
      'deleteAccount.errors.generic',
    );
    expect(
      screen.queryByText('deleteAccount.result.deleted'),
    ).not.toBeInTheDocument();
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it.each([
    [
      'P4',
      fallo(401, 'CURRENT_PASSWORD_INCORRECT'),
      'edit.linkedAccounts.wrongPassword',
    ],
    [
      'P5',
      fallo(403, 'ADMIN_CANNOT_DELETE_OWN_ACCOUNT'),
      'deleteAccount.errors.admin',
    ],
    ['P6', fallo(429), 'deleteAccount.errors.tooMany'],
  ])(
    '%s: el aviso bajo el campo, y nada se limpia',
    async (_c, error, clave) => {
      mockEliminar.mockRejectedValue(error);
      pinta();

      escribeLaContrasena();
      await pulsaEliminar();

      expect(screen.getByRole('alert')).toHaveTextContent(clave);
      expect(
        screen.getByLabelText('deleteAccount.passwordLabel'),
      ).toHaveAttribute('aria-invalid', 'true');
      expect(mockLogout).not.toHaveBeenCalled();
    },
  );
});

describe('Eliminar mi cuenta · está en algo que no ha terminado (409)', () => {
  beforeEach(() => {
    mockSesion = { user: conContrasena, loading: false };
  });

  const aviso = () => screen.getByTestId('eliminar-cuenta-bloqueada');

  it('B1: el aviso y la lista, cada una con su enlace y su papel', async () => {
    mockEliminar.mockRejectedValue(enJuego(BLOQUEOS));
    pinta();

    escribeLaContrasena();
    await pulsaEliminar();

    expect(aviso()).toHaveAttribute('role', 'alert');
    expect(aviso()).toHaveTextContent('deleteAccount.blocked.title');
    expect(aviso()).toHaveTextContent('deleteAccount.blocked.text');
    // No es la línea de error de siempre
    expect(
      screen.queryByText(/deleteAccount\.errors\./),
    ).not.toBeInTheDocument();
    expect(
      screen.getByLabelText('deleteAccount.passwordLabel'),
    ).toHaveAttribute('aria-invalid', 'false');

    const competicion = screen.getByRole('link', {
      name: 'common:accountBlocking.item.competition:Copa de Otoño',
    });
    expect(competicion).toHaveAttribute('href', '/competitions/c1');
    expect(competicion.closest('li')).toHaveTextContent(
      'common:accountBlocking.role.organizer',
    );

    const dia = new Date('2026-12-01T18:30:00+01:00').toLocaleDateString('es', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const partida = screen.getByRole('link', {
      name: `common:accountBlocking.item.quickMatch:${dia}`,
    });
    expect(partida).toHaveAttribute('href', '/quick-matches/q1/scoring');
    expect(partida.closest('li')).toHaveTextContent(
      'common:accountBlocking.role.player',
    );
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it('B2: lo que no se conoce se lista igual, sin enlace y con el genérico', async () => {
    mockEliminar.mockRejectedValue(
      enJuego([
        { type: 'torneo_nuevo', id: 'x1', name: 'Liga', role: 'juez' },
        { type: 'competition', id: 'c2', name: 'Copa', role: 'juez' },
        null,
      ]),
    );
    pinta();

    escribeLaContrasena();
    await pulsaEliminar();

    const items = within(aviso()).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent(
      'common:accountBlocking.item.other:Liga',
    );
    expect(within(items[0]).queryByRole('link')).not.toBeInTheDocument();
    expect(items[0]).toHaveTextContent('common:accountBlocking.role.unknown');
    expect(items[1]).toHaveTextContent('common:accountBlocking.role.unknown');
  });

  it('B3: sin lista, el aviso sale igual', async () => {
    mockEliminar.mockRejectedValue(enJuego(undefined));
    pinta();

    escribeLaContrasena();
    await pulsaEliminar();

    expect(aviso()).toHaveTextContent('deleteAccount.blocked.title');
    expect(within(aviso()).queryByRole('list')).not.toBeInTheDocument();
  });

  it('B4: al volver a intentarlo el aviso desaparece y el formulario sigue', async () => {
    mockEliminar
      .mockRejectedValueOnce(enJuego(BLOQUEOS))
      .mockResolvedValueOnce('deleted');
    pinta();

    escribeLaContrasena();
    await pulsaEliminar();
    expect(aviso()).toBeInTheDocument();
    const boton = screen.getByRole('button', { name: 'deleteAccount.submit' });
    expect(boton).toBeEnabled();

    // Mientras se pregunta otra vez, el aviso ya no está
    let responde;
    mockEliminar.mockReset().mockReturnValueOnce(
      new Promise((r) => {
        responde = r;
      }),
    );
    await pulsaEliminar();
    expect(
      screen.queryByTestId('eliminar-cuenta-bloqueada'),
    ).not.toBeInTheDocument();

    await act(async () => {
      responde('deleted');
    });
    expect(
      screen.getByText('deleteAccount.result.deleted'),
    ).toBeInTheDocument();
  });
});

describe('Eliminar mi cuenta · sin contraseña (Google)', () => {
  beforeEach(() => {
    mockSesion = { user: soloGoogle, loading: false };
  });

  it('C1: ofrece el código, sin campo de contraseña', () => {
    pinta();

    expect(
      screen.getByRole('button', { name: 'deleteAccount.sendCode' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText('deleteAccount.passwordLabel'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText('deleteAccount.codeLabel'),
    ).not.toBeInTheDocument();
  });

  it('C2: pide el código; campo numérico de un solo uso; reenviar a los 60 s', async () => {
    vi.useFakeTimers();
    pinta();

    await pideElCodigo();

    expect(mockPedirCodigo).toHaveBeenCalledTimes(1);
    const campo = screen.getByLabelText('deleteAccount.codeLabel');
    expect(campo).toHaveAttribute('inputmode', 'numeric');
    expect(campo).toHaveAttribute('autocomplete', 'one-time-code');
    expect(screen.getByText('deleteAccount.codeSent')).toBeInTheDocument();
    const reenviar = screen.getByRole('button', {
      name: 'deleteAccount.resendCodeIn:60',
    });
    expect(reenviar).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(59_000);
    });
    expect(
      screen.getByRole('button', { name: 'deleteAccount.resendCodeIn:1' }),
    ).toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    const ya = screen.getByRole('button', { name: 'deleteAccount.resendCode' });
    expect(ya).toBeEnabled();

    await act(async () => {
      fireEvent.click(ya);
    });
    expect(mockPedirCodigo).toHaveBeenCalledTimes(2);
    expect(
      screen.getByRole('button', { name: 'deleteAccount.resendCodeIn:60' }),
    ).toBeDisabled();
  });

  it('C3: con el código incompleto no pregunta', async () => {
    pinta();
    await pideElCodigo();

    fireEvent.change(screen.getByLabelText('deleteAccount.codeLabel'), {
      target: { value: '12a4' },
    });
    // Solo números: la letra no entra
    expect(screen.getByLabelText('deleteAccount.codeLabel')).toHaveValue('124');
    await pulsaEliminar();

    expect(mockEliminar).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'deleteAccount.errors.codeIncomplete',
    );
  });

  it('C4: el código mal lo dice bajo el campo', async () => {
    mockEliminar.mockRejectedValue(fallo(400, 'INVALID_DELETION_CODE'));
    pinta();
    await pideElCodigo();

    fireEvent.change(screen.getByLabelText('deleteAccount.codeLabel'), {
      target: { value: '123456' },
    });
    await pulsaEliminar();

    expect(screen.getByRole('alert')).toHaveTextContent(
      'deleteAccount.errors.invalidCode',
    );
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it('C5: con el código bueno, elimina con `{code}`', async () => {
    mockEliminar.mockResolvedValue('deleted');
    pinta();
    await pideElCodigo();

    fireEvent.change(screen.getByLabelText('deleteAccount.codeLabel'), {
      target: { value: '123456' },
    });
    await pulsaEliminar();

    expect(mockEliminar).toHaveBeenCalledWith({ code: '123456' });
    expect(
      screen.getByText('deleteAccount.result.deleted'),
    ).toBeInTheDocument();
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });

  it('C6: pedir el código con demasiados intentos', async () => {
    mockPedirCodigo.mockRejectedValue(fallo(429));
    pinta();

    await pideElCodigo();

    expect(screen.getByRole('alert')).toHaveTextContent(
      'deleteAccount.errors.tooManyCodes',
    );
    expect(
      screen.queryByLabelText('deleteAccount.codeLabel'),
    ).not.toBeInTheDocument();
  });

  it('C7: si la cuenta resulta tener contraseña, la pide', async () => {
    mockPedirCodigo.mockRejectedValue(fallo(400, 'ACCOUNT_HAS_PASSWORD'));
    pinta();

    await pideElCodigo();

    expect(
      screen.getByLabelText('deleteAccount.passwordLabel'),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'deleteAccount.errors.hasPassword',
    );
  });
});

describe('Eliminar mi cuenta · el método no es el de la cuenta (la API lo dice)', () => {
  it('C9: con el código, la API dice que la cuenta tiene contraseña: la pide', async () => {
    mockSesion = { user: soloGoogle, loading: false };
    mockEliminar.mockRejectedValue(fallo(400, 'CONFIRMATION_METHOD_MISMATCH'));
    pinta();
    await pideElCodigo();
    fireEvent.change(screen.getByLabelText('deleteAccount.codeLabel'), {
      target: { value: '123456' },
    });

    await pulsaEliminar();

    expect(
      screen.getByLabelText('deleteAccount.passwordLabel'),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'deleteAccount.errors.hasPassword',
    );
  });

  it('C10: con la contraseña, la API dice que no tiene: pasa a pedir el código', async () => {
    mockSesion = { user: { id: 'u1' }, loading: false };
    mockEliminar.mockRejectedValue(fallo(400, 'CONFIRMATION_METHOD_MISMATCH'));
    pinta();
    escribeLaContrasena();

    await pulsaEliminar();

    expect(
      screen.getByRole('button', { name: 'deleteAccount.sendCode' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'deleteAccount.errors.noPassword',
    );
  });

  it('C11: a un administrador no se le manda el código', async () => {
    mockSesion = { user: soloGoogle, loading: false };
    mockPedirCodigo.mockRejectedValue(
      fallo(403, 'ADMIN_CANNOT_DELETE_OWN_ACCOUNT'),
    );
    pinta();

    await pideElCodigo();

    expect(screen.getByRole('alert')).toHaveTextContent(
      'deleteAccount.errors.admin',
    );
  });
});

describe('Eliminar mi cuenta · la sesión que se confirma después', () => {
  it('C8: sin el dato pide la contraseña; al confirmarse sin contraseña, el código', () => {
    mockSesion = { user: { id: 'u1' }, loading: false };
    const { rerender } = pinta();
    expect(
      screen.getByLabelText('deleteAccount.passwordLabel'),
    ).toBeInTheDocument();

    mockSesion = { user: soloGoogle, loading: false };
    rerender(
      <MemoryRouter initialEntries={['/delete-account']}>
        <Routes>
          <Route path="/delete-account" element={<DeleteAccount />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('button', { name: 'deleteAccount.sendCode' }),
    ).toBeInTheDocument();
  });
});

describe('Eliminar mi cuenta · accesibilidad', () => {
  it('X1: sin sesión', async () => {
    const { container } = pinta();
    expect(await violacionesDeAccesibilidad(container)).toEqual([]);
  });

  it('X1: con contraseña y un error', async () => {
    mockSesion = { user: conContrasena, loading: false };
    mockEliminar.mockRejectedValue(fallo(401));
    const { container } = pinta();
    escribeLaContrasena();
    await pulsaEliminar();
    expect(await violacionesDeAccesibilidad(container)).toEqual([]);
  });

  it('X1: con el código pedido', async () => {
    mockSesion = { user: soloGoogle, loading: false };
    const { container } = pinta();
    await pideElCodigo();
    expect(await violacionesDeAccesibilidad(container)).toEqual([]);
  });

  it('X1: con lo que impide eliminarla', async () => {
    mockSesion = { user: conContrasena, loading: false };
    mockEliminar.mockRejectedValue(enJuego(BLOQUEOS));
    const { container } = pinta();
    escribeLaContrasena();
    await pulsaEliminar();
    expect(screen.getByTestId('eliminar-cuenta-bloqueada')).toBeInTheDocument();
    expect(await violacionesDeAccesibilidad(container)).toEqual([]);
  });

  it('X1: con el resultado', async () => {
    mockSesion = { user: conContrasena, loading: false };
    mockEliminar.mockResolvedValue('deleted');
    const { container } = pinta();
    escribeLaContrasena();
    await pulsaEliminar();
    expect(await violacionesDeAccesibilidad(container)).toEqual([]);
  });
});
