import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

// La bienvenida al entrar con Apple lleva el id de la del inicio con
// contraseña, para que quien llega por un enlace de invitación la vea cerrarse
// al entrar (PR #169)
const avisos = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn() }));
vi.mock('../utils/toast', () => ({ default: avisos }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave }),
}));
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }));
vi.mock('./useAuthContext', () => ({
  useAuthContext: () => ({ setUser: vi.fn(), updateCsrfToken: vi.fn() }),
}));

const { useTrasEntrarConApple } = await import('./useTrasEntrarConApple');

describe('useTrasEntrarConApple · la bienvenida con su id', () => {
  beforeEach(() => vi.clearAllMocks());

  it('cuenta que ya existía', () => {
    const { result } = renderHook(() => useTrasEntrarConApple());
    result.current({
      user: { id: 'u-1', firstName: 'Ana' },
      csrfToken: 't',
      isNewUser: false,
      nameMissing: false,
    });
    expect(avisos.success).toHaveBeenCalledWith('login.welcomeMessage', {
      id: 'aviso-bienvenida',
    });
  });

  it('alta nueva', () => {
    const { result } = renderHook(() => useTrasEntrarConApple());
    result.current({
      user: { id: 'u-1', firstName: 'Ana' },
      csrfToken: 't',
      isNewUser: true,
      nameMissing: false,
    });
    expect(avisos.info).toHaveBeenCalledWith('google.welcomeNewUser', {
      id: 'aviso-bienvenida',
    });
  });
});
