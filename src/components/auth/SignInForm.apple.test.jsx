import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

/**
 * Con un intento de Apple en marcha (la hoja nativa de iOS) no se entra a la vez
 * por el formulario de correo (CodeRabbit, PR #131).
 *
 *   #   caso                                       | se espera
 *   ----|------------------------------------------|----------------------------------------
 *   S1  sin Apple en marcha                        | «Iniciar sesión» activo
 *   S2  Apple en marcha                            | «Iniciar sesión» y Google desactivados;
 *                                                  | enviar el formulario no entra
 *   S3  Apple acaba (cancelado)                    | todo vuelve a servir
 */
const ejecutarLogin = vi.fn();
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave, i18n: { language: 'es' } }),
}));
vi.mock('../../composition', () => ({
  loginUseCase: { execute: (...a) => ejecutarLogin(...a) },
}));
vi.mock('../../hooks/useAuthContext', () => ({
  useAuthContext: () => ({ setUser: vi.fn(), updateCsrfToken: vi.fn() }),
}));
vi.mock('../../utils/toast', () => ({
  default: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));
vi.mock('../ui/GoogleSignInButton', () => ({
  default: ({ disabled }) => (
    <button type="button" disabled={disabled}>
      google
    </button>
  ),
}));
vi.mock('../ui/AppleSignInButton', () => ({
  default: ({ onEnCurso }) => (
    <>
      <button type="button" onClick={() => onEnCurso(true)}>
        apple empieza
      </button>
      <button type="button" onClick={() => onEnCurso(false)}>
        apple acaba
      </button>
    </>
  ),
}));

const SignInForm = (await import('./SignInForm')).default;

const pintar = () =>
  render(
    <MemoryRouter>
      <SignInForm />
    </MemoryRouter>,
  );
const entrar = () => screen.getByRole('button', { name: 'login.signInButton' });
const rellenaYEnvia = () => {
  fireEvent.change(screen.getByLabelText('login.emailLabel'), {
    target: { value: 'ana@example.com' },
  });
  fireEvent.change(screen.getByPlaceholderText('login.passwordPlaceholder'), {
    target: { value: 'Clave-Buena-12' },
  });
  fireEvent.submit(entrar().closest('form'));
};

describe('SignInForm · con Apple en marcha', () => {
  afterEach(() => vi.clearAllMocks());

  it('S1 sin Apple en marcha se puede entrar', () => {
    pintar();
    expect(entrar()).toBeEnabled();
  });

  it('S2 con Apple en marcha no se entra por el formulario', () => {
    pintar();
    fireEvent.click(screen.getByRole('button', { name: 'apple empieza' }));
    expect(entrar()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'google' })).toBeDisabled();
    rellenaYEnvia();
    expect(ejecutarLogin).not.toHaveBeenCalled();
  });

  it('S3 al acabar Apple vuelve a servir', () => {
    pintar();
    fireEvent.click(screen.getByRole('button', { name: 'apple empieza' }));
    fireEvent.click(screen.getByRole('button', { name: 'apple acaba' }));
    expect(entrar()).toBeEnabled();
    expect(screen.getByRole('button', { name: 'google' })).toBeEnabled();
  });
});
