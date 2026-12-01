import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

/**
 * Las fechas del perfil (FE #710), gemelas de las de editarlo: se leían sin
 * huso y en el idioma del navegador, no en el de la aplicación, y «Not set»
 * era a la vez texto y la condición de si había hándicap.
 *
 *   #    caso               | qué pasa
 *   -----|------------------|----------------------------------------------------
 *   PR1  con hándicap       | su fecha y «miembro desde», en el idioma de la app
 *   PR2  sin hándicap       | traducido, sin fecha ni insignia de hándicap
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, v) =>
      v && typeof v === 'object'
        ? `${clave} ${Object.values(v).join(' ')}`
        : clave,
    i18n: { language: 'es' },
  }),
}));
vi.mock('framer-motion', () => ({
  motion: new Proxy(
    {},
    {
      get:
        () =>
        ({ children, ...p }) => <div {...p}>{children}</div>,
    },
  ),
}));
vi.mock('../components/layout/HeaderAuth', () => ({ default: () => null }));
vi.mock('../components/ui/LanguageSwitcher', () => ({ default: () => null }));
vi.mock('../components/ui/Avatar', () => ({ default: () => null }));
vi.mock('../components/ui/FullScreenLoader', () => ({ default: () => null }));
vi.mock('../components/profile/ActivitySharingToggle', () => ({
  default: ({ initialValue }) => (
    <div data-testid="compartir-actividad" data-valor={String(initialValue)} />
  ),
}));
vi.mock('../hooks/useStandalone', () => ({ useStandalone: () => false }));
const logout = vi.fn();
vi.mock('../hooks/useLogout', () => ({
  useLogout: () => ({ logout }),
}));
const estado = vi.hoisted(() => ({ inicio: '/' }));
vi.mock('../utils/standalone', async (original) => ({
  ...(await original()),
  inicioSinSesion: () => estado.inicio,
}));
vi.mock('../components/ui/CountryFlag', () => ({ CountryFlag: () => null }));
vi.mock('../composition', () => ({
  fetchCountriesUseCase: { execute: vi.fn().mockResolvedValue([]) },
  listUserCompetitionsUseCase: { execute: vi.fn().mockResolvedValue([]) },
}));
let usuario;
let sinConfirmar = false;
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: usuario, loading: false, sinConfirmar }),
}));

const Profile = (await import('./Profile')).default;

const pintar = () =>
  render(
    <MemoryRouter>
      <Profile />
    </MemoryRouter>,
  );

/**
 * A dónde lleva «Cerrar sesión» del perfil, que es la única salida en el móvil:
 * a la puerta de entrada del sitio en que se está (`inicioSinSesion`). Dentro de
 * las apps, a la portada de las apps y no a la web (Agustín, 1 dic 2026).
 */
describe('Profile · a dónde se sale', () => {
  it.each([
    ['en el navegador', '/'],
    ['dentro de las apps', '/start'],
  ])('%s, a %s', async (_donde, inicio) => {
    estado.inicio = inicio;
    logout.mockClear();
    usuario = {
      id: 'u1',
      first_name: 'Ana',
      last_name: 'Alba',
      email: 'ana@example.com',
      created_at: '2026-01-15T10:00:00',
      updated_at: '2026-03-02T10:00:00',
    };

    pintar();
    fireEvent.click((await screen.findAllByText('actions.logOut'))[0]);

    expect(logout).toHaveBeenCalledWith({ recargarEn: inicio });
  });
});
