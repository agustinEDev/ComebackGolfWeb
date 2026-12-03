import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router';

/**
 * Apple por la web y el formulario de entrar, con el botón de verdad
 * (/code-review de la PR #131).
 *
 *   #   caso                                          | se espera
 *   ----|---------------------------------------------|-------------------------------------
 *   W1  mientras se prepara la ida a Apple            | «Iniciar sesión» desactivado y enviar
 *                                                     | no entra
 *   W2  se volvió atrás con la página guardada        | el formulario sirve otra vez
 */
const ejecutarLogin = vi.fn();
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave, i18n: { language: 'es' } }),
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
vi.mock('../../composition', () => ({
  loginUseCase: { execute: (...a) => ejecutarLogin(...a) },
}));
vi.mock('../../composition/http', () => ({
  getApiBaseUrl: () => 'https://api.comebackgolf.com',
}));
vi.mock('../../hooks/useAuthContext', () => ({
  useAuthContext: () => ({ setUser: vi.fn(), updateCsrfToken: vi.fn() }),
}));
vi.mock('../../utils/toast', () => ({
  default: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));
vi.mock('../ui/GoogleSignInButton', () => ({
  default: () => <div>google</div>,
}));
const ida = vi.hoisted(() => ({ construye: vi.fn() }));
vi.mock('../../utils/appleSignIn', async (importOriginal) => ({
  ...(await importOriginal()),
  construyeLaIdaAApple: ida.construye,
}));

const SignInForm = (await import('./SignInForm')).default;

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

describe('SignInForm · Apple por la web', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_APPLE_SERVICES_ID', 'com.comebackgolf.signin');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
    globalThis.location.hash = '';
  });

  it('W1 mientras se prepara la ida, no se entra por el formulario', async () => {
    ida.construye.mockReturnValue(new Promise(() => {}));
    render(
      <MemoryRouter>
        <SignInForm />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'apple.signIn' }));
    await waitFor(() => expect(entrar()).toBeDisabled());
    rellenaYEnvia();
    expect(ejecutarLogin).not.toHaveBeenCalled();
  });

  it('W2 al volver atrás con la página guardada, el formulario sirve', async () => {
    ida.construye.mockResolvedValue('#apple');
    render(
      <MemoryRouter>
        <SignInForm />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'apple.signIn' }));
    await waitFor(() => expect(globalThis.location.hash).toBe('#apple'));
    expect(entrar()).toBeDisabled();

    act(() => {
      globalThis.dispatchEvent(
        Object.assign(new window.Event('pageshow'), { persisted: true }),
      );
    });

    expect(entrar()).toBeEnabled();
    expect(screen.getByRole('button', { name: 'apple.signIn' })).toBeEnabled();
  });
});
