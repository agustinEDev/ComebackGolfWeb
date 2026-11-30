import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, waitFor, screen } from '@testing-library/react';
import { BrowserRouter, Routes, Route } from 'react-router';

/**
 * Restablecer con una contraseña ya usada (ADR-057 del backend, v2.83.0): antes el
 * backend no lo miraba al restablecer, y la pantalla no tenía frase para su código.
 * El aviso flotante tapaba el campo de repetir a 360 px: los errores de la
 * contraseña van bajo su campo, y los del enlace a su pantalla, sin aviso encima.
 *
 *   caso | el backend responde              | la pantalla
 *   -----|----------------------------------|------------------------------------------
 *   Y1   | 400 PASSWORD_REUSED              | «no puedes reutilizar…» bajo la nueva, en
 *        |                                  |   el idioma de la app; sin aviso flotante
 *   Y1b  | 400 de la política (muy común)   | igual: bajo la nueva, sin aviso
 *   Y1c  | se vuelve a escribir la nueva    | el error se va
 *   (Y1: el error, enlazado a su campo, y el foco en la nueva: el móvil la trae a la vista)
 *   (Y2, Y3: el título de la pantalla se lleva el foco, que se quedaba en el aire)
 *   Y2   | 400 RESET_LINK_LOCKED (tercero)  | «Enlace bloqueado», el porqué y pedir otro;
 *        |                                  |   sin aviso flotante
 *   Y3   | 400 RESET_TOKEN_INVALID          | enlace no válido, sin aviso flotante encima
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

  const rechaza = (codigo, texto = 'texto del backend en español') =>
    restablecer.mockRejectedValue(
      Object.assign(new Error(texto), { status: 400, errorCode: codigo }),
    );

  const errorBajoLaNueva = async () => {
    const nueva = document.querySelector('input[name="newPassword"]');
    // El error de la nueva, el que su campo nombra (puede haber otras alertas)
    await waitFor(() =>
      expect(nueva.getAttribute('aria-describedby')).toBe('newPassword-error'),
    );
    const alerta = document.getElementById('newPassword-error');
    expect(alerta.getAttribute('role')).toBe('alert');
    expect(nueva.getAttribute('aria-invalid')).toBe('true');
    // Entre la nueva y la de repetir: bajo su campo, no tapando el otro
    expect(
      alerta.compareDocumentPosition(
        document.querySelector('input[name="confirmPassword"]'),
      ) & globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      nueva.compareDocumentPosition(alerta) &
        globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    return alerta;
  };

  it('Y1: una de las últimas se dice bajo la nueva, con su frase y sin aviso', async () => {
    rechaza('PASSWORD_REUSED', 'Cannot reuse any of your last 5 passwords.');

    await enviarContrasena();

    const alerta = await errorBajoLaNueva();
    expect(alerta.textContent).toContain('validation.passwordReused');
    expect(toastError).not.toHaveBeenCalled();
    // Con el foco, el móvil trae el campo (y su error) a la vista
    await waitFor(() =>
      expect(document.activeElement).toBe(
        document.querySelector('input[name="newPassword"]'),
      ),
    );
  });

  it('Y1b: un error de la política también va bajo la nueva, sin aviso', async () => {
    rechaza('PASSWORD_TOO_COMMON');

    await enviarContrasena();

    const alerta = await errorBajoLaNueva();
    expect(alerta.textContent).toContain('validation.passwordCommon');
    expect(toastError).not.toHaveBeenCalled();
  });

  it('Y1c: al volver a escribir la nueva, el error se va', async () => {
    rechaza('PASSWORD_REUSED');
    await enviarContrasena();
    await errorBajoLaNueva();

    const nueva = document.querySelector('input[name="newPassword"]');
    fireEvent.change(nueva, {
      target: { name: nueva.name, value: 'Otra-Contrasena-456!' },
    });

    await waitFor(() =>
      expect(document.getElementById('newPassword-error')).toBeNull(),
    );
    expect(nueva.hasAttribute('aria-invalid')).toBe(false);
  });

  it('Y2: al tercer intento dice que el enlace se bloqueó, por qué y que pida otro', async () => {
    rechaza('RESET_LINK_LOCKED');

    await enviarContrasena();

    expect(
      await screen.findByText('resetPassword.linkLockedTitle'),
    ).toBeTruthy();
    expect(screen.getByText('resetPassword.linkLockedMessage')).toBeTruthy();
    expect(
      screen.getByText('resetPassword.requestNewLink').closest('a'),
    ).toHaveAttribute('href', '/forgot-password');
    expect(screen.queryByText('resetPassword.invalidTokenTitle')).toBeNull();
    expect(toastError).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: 'resetPassword.linkLockedTitle' }),
      ),
    );
  });

  it('Y3: un enlace que ya no vale va a su pantalla, sin aviso flotante encima', async () => {
    rechaza('RESET_TOKEN_INVALID', 'Token de reseteo inválido o expirado');

    await enviarContrasena();

    expect(
      await screen.findByText('resetPassword.invalidTokenTitle'),
    ).toBeTruthy();
    expect(screen.getByText('resetPassword.tokenInvalidMessage')).toBeTruthy();
    expect(screen.getByText('resetPassword.requestNewLink')).toBeTruthy();
    expect(toastError).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', {
          name: 'resetPassword.invalidTokenTitle',
        }),
      ),
    );
  });
});
