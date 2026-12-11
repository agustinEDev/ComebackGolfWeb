import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { guardaLaEntradaPorEnlace } from '../utils/entradaPorEnlace';

/**
 * Quien abrió un enlace de invitación sin sesión y se dio de alta con Google o
 * Apple pasa por aquí (cuenta nueva): al terminar, de vuelta al enlace (W7).
 *
 *   #   | qué hay                                     | al omitir / guardar, a
 *   ----|---------------------------------------------|------------------------
 *   P1  | una entrada por enlace pendiente            | /i/<token>
 *   P2  | nada                                        | el panel
 *   P3  | la página de la que venía y la entrada      | la de la que venía
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave, i18n: { language: 'es' } }),
}));
vi.mock('../utils/toast', () => ({
  default: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));
const sesion = vi.hoisted(() => ({
  user: { id: 'u-1', terms_accepted: true, first_name: 'Ana', last_name: 'P' },
}));
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: sesion.user, refetch: vi.fn() }),
}));
vi.mock('../components/ui/CountryAutocomplete', () => ({
  default: () => null,
}));
vi.mock('../services/sesionCompartida', () => ({
  anotaLaSesion: vi.fn(),
  corrigeElNombreEnLaSesion: vi.fn(),
}));
vi.mock('../hooks/useLogout', () => ({
  useLogout: () => ({ logout: vi.fn() }),
}));
vi.mock('../composition', () => ({
  updateUserProfileUseCase: { execute: vi.fn().mockResolvedValue({}) },
  acceptTermsUseCase: { execute: vi.fn() },
  updateManualHandicapUseCase: { execute: vi.fn() },
  fetchCountriesUseCase: { execute: vi.fn().mockResolvedValue([]) },
}));

const { default: CompleteProfile } = await import('./CompleteProfile');

const A = 'AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_';

const abrir = (state) =>
  render(
    <MemoryRouter
      initialEntries={[{ pathname: '/auth/complete-profile', state }]}
    >
      <Routes>
        <Route path="/auth/complete-profile" element={<CompleteProfile />} />
        <Route path="/dashboard" element={<p>panel</p>} />
        <Route path="/i/:token" element={<p>enlace</p>} />
        <Route path="/competitions/:id" element={<p>competición</p>} />
      </Routes>
    </MemoryRouter>,
  );

const omitir = () =>
  fireEvent.click(
    screen.getByRole('button', { name: 'google.completeProfile.skipButton' }),
  );

describe('CompleteProfile · de vuelta al enlace de invitación (W7)', () => {
  beforeEach(() => sessionStorage.clear());

  it('P1 con una entrada por enlace pendiente, al enlace', async () => {
    guardaLaEntradaPorEnlace({ token: A });
    abrir();
    omitir();
    expect(await screen.findByText('enlace')).toBeInTheDocument();
  });

  it('P2 sin nada, al panel', async () => {
    abrir();
    omitir();
    expect(await screen.findByText('panel')).toBeInTheDocument();
  });

  it('P3 la página de la que venía manda', async () => {
    guardaLaEntradaPorEnlace({ token: A });
    abrir({ from: { pathname: '/competitions/7', search: '' } });
    omitir();
    expect(await screen.findByText('competición')).toBeInTheDocument();
  });
});
