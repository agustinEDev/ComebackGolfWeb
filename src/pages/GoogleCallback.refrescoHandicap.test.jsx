import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';

/**
 * Entrar con Google también refresca el hándicap con la RFEG (21 dic 2026):
 * solo lo hacía el login con correo y contraseña. Aquí se deja el apunte de
 * entrar; lo lanza quien corre con sesión (`useRefrescoDelHandicapAlAbrir`) o
 * el panel. Casos: refresco-hcp/CASOS.md (L1–L3).
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave, i18n: { language: 'es' } }),
}));
vi.mock('../utils/toast', () => ({
  default: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));
vi.mock('../hooks/useAuthContext', () => ({
  useAuthContext: () => ({ setUser: vi.fn(), updateCsrfToken: vi.fn() }),
}));
vi.mock('../composition', () => ({
  googleLoginUseCase: { execute: vi.fn() },
  linkGoogleAccountUseCase: { execute: vi.fn() },
}));
const flujo = vi.hoisted(() => ({ actual: 'login' }));
vi.mock('../utils/googleOAuth', () => ({
  VUELTA_DE_LA_APP: '/auth/google/app-callback',
  verifyOAuthState: () => ({ flow: flujo.actual, valid: true }),
  recogeLaVueltaDeGoogleConSuCuenta: () => null,
  recogeElVerificadorDeGoogle: () => 'v'.repeat(43),
}));
const apunta = vi.hoisted(() => vi.fn());
vi.mock('../services/refrescoDeHandicap', () => ({
  apuntaElRefrescoAlEntrar: apunta,
}));

const { googleLoginUseCase, linkGoogleAccountUseCase } =
  await import('../composition');
const { default: GoogleCallback } = await import('./GoogleCallback');

const pinta = () =>
  render(
    <MemoryRouter initialEntries={['/auth/google/callback?code=abc&state=ok']}>
      <Routes>
        <Route path="/auth/google/callback" element={<GoogleCallback />} />
        <Route path="/dashboard" element={<p>panel</p>} />
        <Route path="/auth/complete-profile" element={<p>perfil</p>} />
        <Route path="/profile/edit" element={<p>editar</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe('GoogleCallback · el refresco del hándicap al entrar', () => {
  afterEach(() => {
    vi.clearAllMocks();
    flujo.actual = 'login';
  });

  it('L1: una cuenta que ya existía deja el apunte de entrar', async () => {
    googleLoginUseCase.execute.mockResolvedValue({
      user: { id: 'u-1', firstName: 'Ana' },
      csrfToken: 't',
      isNewUser: false,
    });

    pinta();

    expect(await screen.findByText('panel')).toBeInTheDocument();
    expect(apunta).toHaveBeenCalledTimes(1);
  });

  it('L2: un alta, también', async () => {
    googleLoginUseCase.execute.mockResolvedValue({
      user: { id: 'u-1', firstName: 'Ana' },
      csrfToken: 't',
      isNewUser: true,
    });

    pinta();

    expect(await screen.findByText('perfil')).toBeInTheDocument();
    expect(apunta).toHaveBeenCalledTimes(1);
  });

  it('L3: vincular Google desde el perfil no es entrar: sin apunte', async () => {
    flujo.actual = 'link';
    linkGoogleAccountUseCase.execute.mockResolvedValue(undefined);

    pinta();

    expect(await screen.findByText('editar')).toBeInTheDocument();
    expect(apunta).not.toHaveBeenCalled();
  });
});
