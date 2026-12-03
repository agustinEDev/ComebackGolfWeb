import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';

/**
 * Con un intento de Apple en marcha (la hoja nativa de iOS) no se entra a la vez
 * por otro lado: el registro y la portada de las apps, como el formulario de
 * entrar (revisión de la PR #131, L3).
 *
 *   #   pantalla   | Apple en marcha                     | se espera
 *   ----|----------|-------------------------------------|----------------------------------
 *   R1  registro   | no                                  | «Crear cuenta» y Google activos
 *   R2  registro   | sí                                  | los dos desactivados; enviar no registra
 *   R2b registro   | no, mismo formulario lleno          | registra (el formulario vale)
 *   R3  registro   | acaba                               | vuelven a servir
 *   P1  portada    | sí                                  | Google desactivado; los enlaces no llevan
 *                 |                                     | y se ven desactivados
 *   P2  portada    | acaba                               | los enlaces llevan otra vez
 */
const registrar = vi.fn();
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave) => clave,
    i18n: { language: 'es' },
    ready: true,
  }),
}));
vi.mock('../utils/toast', () => ({
  default: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));
vi.mock('../hooks/useRedirectIfAuthenticated', () => ({
  useRedirectIfAuthenticated: () => false,
}));
vi.mock('../hooks/useStandalone', () => ({
  useStandalone: () => true,
  detectStandalone: () => true,
}));
vi.mock('../composition', () => ({
  registerUseCase: { execute: (...a) => registrar(...a) },
  fetchCountriesUseCase: { execute: vi.fn().mockResolvedValue([]) },
}));
vi.mock('../components/ui/GoogleSignInButton', () => ({
  default: ({ disabled }) => (
    <button type="button" disabled={disabled}>
      google
    </button>
  ),
}));
vi.mock('../components/ui/AppleSignInButton', () => ({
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

const { default: Register } = await import('./Register');
const { default: AppStart } = await import('./AppStart');

const empieza = () =>
  fireEvent.click(screen.getByRole('button', { name: 'apple empieza' }));
const acaba = () =>
  fireEvent.click(screen.getByRole('button', { name: 'apple acaba' }));
const google = () => screen.getByRole('button', { name: 'google' });

describe('registro con Apple en marcha', () => {
  beforeEach(() => vi.clearAllMocks());

  const abrir = () =>
    render(
      <MemoryRouter>
        <Register />
      </MemoryRouter>,
    );
  const crear = () =>
    screen.getByRole('button', { name: 'register.createAccountButton' });

  it('R1 sin Apple en marcha, todo sirve', () => {
    abrir();
    expect(crear()).toBeEnabled();
    expect(google()).toBeEnabled();
  });

  // Un formulario que SÍ se enviaría: sin Apple en marcha, registra (R2b)
  const rellena = (container) => {
    const campo = (nombre) => container.querySelector(`[name="${nombre}"]`);
    for (const [nombre, valor] of [
      ['firstName', 'Ana'],
      ['lastName', 'Prueba'],
      ['email', 'ana@example.com'],
      ['password', 'Valida-Prueba123!'],
      ['confirmPassword', 'Valida-Prueba123!'],
    ])
      fireEvent.change(campo(nombre), {
        target: { name: nombre, value: valor },
      });
    fireEvent.click(
      screen.getByRole('checkbox', { name: /register\.acceptTerms/ }),
    );
    return () => fireEvent.submit(campo('password').closest('form'));
  };

  it('R2 con Apple en marcha, ni el formulario ni Google', async () => {
    const { container } = abrir();
    const envia = rellena(container);
    empieza();
    expect(crear()).toBeDisabled();
    expect(google()).toBeDisabled();
    envia();
    await new Promise((r) => setTimeout(r, 0));
    expect(registrar).not.toHaveBeenCalled();
  });

  it('R2b el mismo formulario, sin Apple en marcha, sí registra', async () => {
    registrar.mockResolvedValue({});
    const { container } = abrir();
    rellena(container)();
    await waitFor(() => expect(registrar).toHaveBeenCalled());
  });

  it('R3 al acabar, vuelven a servir', () => {
    abrir();
    empieza();
    acaba();
    expect(crear()).toBeEnabled();
    expect(google()).toBeEnabled();
  });
});

describe('portada de las apps con Apple en marcha', () => {
  const abrir = () =>
    render(
      <MemoryRouter initialEntries={['/start']}>
        <Routes>
          <Route path="/start" element={<AppStart />} />
          <Route path="/login" element={<p>FORMULARIO</p>} />
        </Routes>
      </MemoryRouter>,
    );

  it('P1 ni Google ni los enlaces de entrar', () => {
    abrir();
    empieza();
    expect(google()).toBeDisabled();
    const correo = screen.getByRole('link', {
      name: 'appStart.signInWithEmail',
    });
    expect(correo).toHaveAttribute('aria-disabled', 'true');
    // Y se ven desactivados, los dos
    expect(correo.className).toContain('opacity-50');
    expect(
      screen.getByRole('link', { name: 'appStart.createAccount' }).className,
    ).toContain('opacity-50');
    fireEvent.click(correo);
    expect(screen.queryByText('FORMULARIO')).not.toBeInTheDocument();
  });

  it('P2 al acabar, los enlaces llevan otra vez', () => {
    abrir();
    empieza();
    acaba();
    expect(google()).toBeEnabled();
    expect(
      screen.getByRole('link', { name: 'appStart.signInWithEmail' }).className,
    ).not.toContain('opacity-50');
    fireEvent.click(
      screen.getByRole('link', { name: 'appStart.signInWithEmail' }),
    );
    expect(screen.getByText('FORMULARIO')).toBeInTheDocument();
  });
});
