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
const apunta = vi.hoisted(() => vi.fn());
vi.mock('../services/refrescoDeHandicap', () => ({
  apuntaElRefrescoAlEntrar: apunta,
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

// Entrar con Apple (vuelta de la web y hoja nativa de la app) también refresca
// el hándicap con la RFEG (21 dic 2026): solo lo hacía el login con correo y
// contraseña. Casos: refresco-hcp/CASOS.md (L4–L5)
describe('useTrasEntrarConApple · el refresco del hándicap al entrar', () => {
  beforeEach(() => vi.clearAllMocks());

  const resultado = (extra = {}) => ({
    user: { id: 'u-1', firstName: 'Ana' },
    csrfToken: 't',
    isNewUser: false,
    nameMissing: false,
    ...extra,
  });

  it.each([
    ['cuenta que ya existía', {}],
    ['alta nueva', { isNewUser: true }],
    ['cuenta sin nombre', { nameMissing: true }],
  ])('L4: %s deja el apunte de entrar', (_, extra) => {
    const { result } = renderHook(() => useTrasEntrarConApple());
    result.current(resultado(extra));
    expect(apunta).toHaveBeenCalledTimes(1);
  });

  it('L5: solo la sesión (la pantalla ya no está), también', () => {
    const { result } = renderHook(() => useTrasEntrarConApple());
    result.current(resultado(), null, { soloLaSesion: true });
    expect(apunta).toHaveBeenCalledTimes(1);
  });
});
