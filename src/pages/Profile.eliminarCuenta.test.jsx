import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * «Eliminar mi cuenta» desde el perfil (1 dic 2026). El montaje es el de
 * `Profile.salida.test.jsx`.
 *
 *   #   | dónde       | qué
 *   ----|-------------|----------------------------------------------------------
 *   E1  | los dos     | dos enlaces a /delete-account (móvil y escritorio)
 *   E2  | móvil       | una fila en rojo, en su propia tarjeta tras «Cerrar sesión»
 *   E3  | escritorio  | un enlace de texto discreto junto a «Cerrar sesión»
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

const fuente = readFileSync(
  resolve(process.cwd(), 'src/pages/Profile.jsx'),
  'utf8',
);

describe('Profile · eliminar mi cuenta', () => {
  it('E1: lleva a /delete-account desde el móvil y desde el escritorio', async () => {
    usuario = {
      id: 'u1',
      first_name: 'Ana',
      last_name: 'Alba',
      email: 'ana@example.com',
      created_at: '2026-01-15T10:00:00',
      updated_at: '2026-03-02T10:00:00',
    };

    pintar();
    const enlaces = await screen.findAllByRole('link', {
      name: 'actions.deleteAccount',
    });

    expect(enlaces).toHaveLength(2);
    for (const enlace of enlaces)
      expect(enlace).toHaveAttribute('href', '/delete-account');
  });

  it('E2: en el móvil, su propia tarjeta en rojo, después de «Cerrar sesión»', () => {
    // jsdom no aplica `md:hidden`: se mira el fichero
    const salir = fuente.indexOf("label={t('actions.logOut')}");
    const fila = fuente.indexOf("label={t('actions.deleteAccount')}");
    const escritorio = fuente.indexOf('{/* Escritorio');

    expect(salir).toBeGreaterThan(-1);
    expect(fila).toBeGreaterThan(salir);
    expect(fila).toBeLessThan(escritorio);
    const tarjeta = fuente.slice(
      fuente.lastIndexOf('<div className="md:hidden">', fila),
      fila,
    );
    // Otra tarjeta: entre la de salir y esta hay un cierre de bloque
    expect(fuente.slice(salir, fila)).toContain('<div className="md:hidden">');
    expect(tarjeta).toContain('rounded-tarjeta');
    expect(fuente.slice(fila, fila + 200)).toMatch(/to="\/delete-account"/);
    expect(fuente.slice(fila, fila + 200)).toMatch(/tone="danger"/);
  });

  it('E3: en el escritorio, un enlace de texto junto a «Cerrar sesión»', () => {
    const escritorio = fuente.slice(fuente.indexOf('{/* Escritorio'));

    expect(escritorio).toMatch(/<Link\s+to="\/delete-account"/);
  });
});
