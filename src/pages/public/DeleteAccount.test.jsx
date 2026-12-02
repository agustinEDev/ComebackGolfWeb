import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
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
 *   P3  | «deactivated»                          | «desactivado» y el plazo de un mes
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
 *   X1  | accesibilidad                          | axe sin nada, en cada estado
 */

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, opciones) =>
      opciones?.segundos !== undefined
        ? `${clave}:${opciones.segundos}`
        : clave,
    i18n: { language: 'es' },
  }),
}));

let mockSesion;
vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => mockSesion,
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
      'deleteAccount.whatHappens.noActivity',
      'deleteAccount.whatHappens.withActivity',
      'deleteAccount.whatHappens.kept',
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

  it('P3: desactivada — y el plazo de un mes', async () => {
    mockEliminar.mockResolvedValue('deactivated');
    pinta();

    escribeLaContrasena();
    await pulsaEliminar();

    expect(
      screen.getByText('deleteAccount.result.deactivated'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('deleteAccount.result.deactivatedDetail'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('deleteAccount.result.deleted'),
    ).not.toBeInTheDocument();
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
    mockEliminar.mockResolvedValue('deactivated');
    pinta();
    await pideElCodigo();

    fireEvent.change(screen.getByLabelText('deleteAccount.codeLabel'), {
      target: { value: '123456' },
    });
    await pulsaEliminar();

    expect(mockEliminar).toHaveBeenCalledWith({ code: '123456' });
    expect(
      screen.getByText('deleteAccount.result.deactivated'),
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

  it('X1: con el resultado', async () => {
    mockSesion = { user: conContrasena, loading: false };
    mockEliminar.mockResolvedValue('deactivated');
    const { container } = pinta();
    escribeLaContrasena();
    await pulsaEliminar();
    expect(await violacionesDeAccesibilidad(container)).toEqual([]);
  });
});
