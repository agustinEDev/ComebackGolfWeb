import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => key,
    i18n: { language: 'es', changeLanguage: vi.fn() },
  }),
}));

vi.mock('../ui/LanguageSwitcher', () => ({
  default: ({ compacto }) => (
    <div
      data-testid={
        compacto ? 'language-switcher-compacto' : 'language-switcher'
      }
    />
  ),
}));

vi.mock('../../composition', () => ({
  logoutUseCase: { execute: vi.fn() },
}));

vi.mock('../../utils/broadcastAuth', () => ({
  broadcastLogout: vi.fn(),
}));

let novedades = 0;
vi.mock('../../hooks/useNovedadesDeActividad', () => ({
  useNovedadesDeActividad: () => novedades,
  olvidaLasNovedades: () => {},
}));

const clearAuth = vi.fn();
vi.mock('../../hooks/useAuthContext', () => ({
  useAuthContext: () => ({ clearAuth }),
}));

const user = { first_name: 'Ana', last_name: 'Soto', is_admin: false };

const logout = vi.fn();
vi.mock('../../hooks/useLogout', () => ({ useLogout: () => ({ logout }) }));
const estado = vi.hoisted(() => ({ inicio: '/' }));
vi.mock('../../utils/standalone', async (original) => ({
  ...(await original()),
  inicioSinSesion: () => estado.inicio,
}));

const { default: HeaderAuth } = await import('./HeaderAuth');

const renderHeader = (path, props = {}) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <HeaderAuth user={user} {...props} />
    </MemoryRouter>,
  );

/**
 * A dónde lleva «Cerrar sesión» desde el menú de la cabecera: a la puerta de
 * entrada del sitio en que se está (`inicioSinSesion`). Dentro de las apps, a la
 * portada de las apps y no a la web (Agustín, 1 dic 2026).
 */
describe('HeaderAuth · a dónde se sale', () => {
  const sale = () => {
    const botones = screen.getAllByRole('button');
    fireEvent.click(botones[botones.length - 1]);
    fireEvent.click(screen.getByText('header.logout'));
  };

  it.each([
    ['en el navegador', '/'],
    ['dentro de las apps', '/start'],
  ])('%s, a %s', (_donde, inicio) => {
    estado.inicio = inicio;
    logout.mockClear();

    renderHeader('/dashboard');
    sale();

    expect(logout).toHaveBeenCalledWith({ recargarEn: inicio });
  });
});
