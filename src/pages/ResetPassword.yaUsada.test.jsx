import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, waitFor, screen } from '@testing-library/react';
import { BrowserRouter, Routes, Route } from 'react-router';

/**
 * Restablecer con una contraseña ya usada (ADR-057 del backend, v2.83.0): antes el
 * backend no lo miraba al restablecer, y la pantalla no tenía frase para su código.
 *
 *   caso | el backend responde                    | la pantalla
 *   -----|----------------------------------------|-------------------------------------------
 *   Y1   | 400 PASSWORD_REUSED                    | «no puedes reutilizar…», en el idioma de la app
 *   Y2   | 400 RESET_TOKEN_INVALID (tercer intento)| enlace no válido: pedir uno nuevo
 */
const restablecer = vi.fn();
const toastError = vi.fn();
// `t` estable, como la de verdad: una nueva en cada render volvía a lanzar la
// validación del token (depende de `t`) y deshacía el paso a «enlace inválido»
const { tEstable } = vi.hoisted(() => ({ tEstable: (clave) => clave }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: tEstable, i18n: { language: 'es' } }),
}));
vi.mock('../utils/toast', () => ({
  default: {
    error: (...a) => toastError(...a),
    success: vi.fn(),
    info: vi.fn(),
  },
}));
vi.mock('../composition', () => ({
  validateResetTokenUseCase: {
    execute: vi.fn().mockResolvedValue({ valid: true }),
  },
  resetPasswordUseCase: { execute: (...a) => restablecer(...a) },
}));

const { default: ResetPassword } = await import('./ResetPassword');

const enviarContrasena = async () => {
  window.history.replaceState(null, '', `/reset-password/${'c'.repeat(48)}`);
  render(
    <BrowserRouter>
      <Routes>
        <Route path="/reset-password/:token" element={<ResetPassword />} />
      </Routes>
    </BrowserRouter>,
  );
  await vi.waitFor(() =>
    expect(document.querySelectorAll('input[type="password"]').length).toBe(2),
  );
  const [nueva, repetida] = document.querySelectorAll('input[type="password"]');
  fireEvent.change(nueva, {
    target: { name: nueva.name, value: 'Contrasena-Segura-123!' },
  });
  fireEvent.change(repetida, {
    target: { name: repetida.name, value: 'Contrasena-Segura-123!' },
  });
  fireEvent.submit(nueva.closest('form'));
};

describe('ResetPassword · contraseña ya usada', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('Y1: una de las últimas se dice con su frase, no con el texto del backend', async () => {
    restablecer.mockRejectedValue(
      Object.assign(new Error('Cannot reuse any of your last 5 passwords.'), {
        status: 400,
        errorCode: 'PASSWORD_REUSED',
      }),
    );

    await enviarContrasena();

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        'validation.passwordReused',
        expect.anything(),
      ),
    );
  });

  it('Y2: al tercer intento el enlace ya no vale y lo dice', async () => {
    restablecer.mockRejectedValue(
      Object.assign(new Error('Token de reseteo inválido o expirado'), {
        status: 400,
        errorCode: 'RESET_TOKEN_INVALID',
      }),
    );

    await enviarContrasena();

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        'resetPassword.tokenInvalidMessage',
        expect.anything(),
      ),
    );
    expect(
      await screen.findByText('resetPassword.requestNewLink'),
    ).toBeTruthy();
  });
});
