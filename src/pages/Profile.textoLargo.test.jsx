import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

/**
 * Lo largo no se sale de las tarjetas del perfil (2 dic 2026, un móvil real de
 * 412 px con la letra de Android al 145 %). jsdom no mide anchos: se vigila el
 * contrato de clases; que de verdad quepa se mira en el móvil.
 *
 *   #    qué                              | cómo
 *   -----|----------------------------------|---------------------------------
 *   LG1  un nombre de una sola palabra    | el título se parte si no cabe
 *        | («Emmadominguez»)               | (`break-words`); `anywhere` NO:
 *        |                                 | partía palabras normales
 *   LG1b el tamaño del nombre             | 24 px en el móvil y 30 desde sm: con
 *        |                                 | la letra grande, «Domínguez» entero
 *        |                                 | cabía mal a 30 px y se partía en
 *        |                                 | «Domíngue|z» (Android, 2 dic 2026)
 *   LG2  el correo                        | partible y sin empujar al icono
 *   LG3  las dos tarjetas de cifras       | `min-w-0` y `break-words`, sin
 *        | («Actualizado: 2 de diciembre») | `anywhere` («Sin hándi|cap»); menos
 *        |                                 | margen en el móvil, sin ancho ni
 *        |                                 | alto fijos
 *   LG3b la rejilla de las dos            | `auto-fit` con mínimo de 7.5rem: a
 *        |                                 | la letra normal, dos columnas; con
 *        |                                 | la grande, una (Kind, 2 dic 2026)
 *   LG4  las filas con icono              | el icono no se encoge; el texto,
 *        |                                 | `min-w-0`, se parte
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
vi.mock('../hooks/useLogout', () => ({
  useLogout: () => ({ logout: vi.fn() }),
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

const base = {
  id: 'u1',
  first_name: 'Emmadominguez',
  last_name: 'Estevezdominguezdelallave',
  email: 'una.direccion.muy.larga.sin.espacios@example-dominio-largo.com',
  created_at: '2026-01-15T10:00:00',
  updated_at: '2026-12-02T10:00:00',
  handicap: 18.2,
  handicap_updated_at: '2026-12-02T10:00:00',
};

const clases = (el) => el.className.split(' ');

describe('Profile · lo largo no se sale', () => {
  it('LG1: el nombre se parte', async () => {
    usuario = base;
    pintar();

    const nombre = await screen.findByTestId('profile-name');
    expect(clases(nombre)).toEqual(
      expect.arrayContaining(['min-w-0', 'break-words']),
    );
    expect(nombre.className).not.toMatch(/anywhere|break-all/);
    expect(clases(nombre)).not.toContain('truncate');
  });

  it('LG1b: el nombre, más pequeño en el móvil para que no parta los apellidos', async () => {
    usuario = base;
    pintar();

    const nombre = await screen.findByTestId('profile-name');
    expect(clases(nombre)).toEqual(
      expect.arrayContaining(['text-2xl', 'sm:text-3xl']),
    );
    expect(clases(nombre)).not.toContain('text-3xl');
  });

  it('LG2: el correo, partible y con el icono entero', async () => {
    usuario = base;
    pintar();

    const correo = await screen.findByTestId('profile-email');
    expect(clases(correo)).toEqual(
      expect.arrayContaining(['min-w-0', 'break-all']),
    );
    expect(
      correo.parentElement.querySelector('svg').getAttribute('class'),
    ).toMatch(/\bshrink-0\b/);
  });

  it('LG3: las tarjetas de cifras dejan partir lo de dentro', async () => {
    usuario = base;
    pintar();

    const tarjetas = await screen.findAllByTestId('tarjeta-de-cifra');
    expect(tarjetas).toHaveLength(2);
    for (const tarjeta of tarjetas) {
      expect(clases(tarjeta)).toEqual(
        expect.arrayContaining(['min-w-0', 'break-words', 'p-3', 'sm:p-4']),
      );
      expect(tarjeta.className).not.toMatch(/anywhere|break-all/);
      expect(tarjeta.className).not.toMatch(/(^|\s)(w|h)-(\d|\[)/);
      expect(tarjeta.querySelector('svg').getAttribute('class')).toMatch(
        /\bshrink-0\b/,
      );
    }
  });

  it('LG3b: la rejilla se apila sola con la letra grande', async () => {
    usuario = base;
    pintar();

    const rejilla = await screen.findByTestId('cifras-del-perfil');
    expect(clases(rejilla)).toContain(
      'grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))]',
    );
    expect(clases(rejilla)).not.toContain('grid-cols-2');
  });

  it('LG4: en las filas con icono, el texto se parte y el icono no se encoge', async () => {
    usuario = { ...base, gender: 'FEMALE' };
    pintar();

    const fila = (await screen.findByText(/^lastUpdated/)).parentElement;
    expect(fila.querySelector('svg').getAttribute('class')).toMatch(
      /\bshrink-0\b/,
    );
    expect(clases(screen.getByText(/^lastUpdated/))).toEqual(
      expect.arrayContaining(['min-w-0', 'break-words']),
    );
    expect(clases(screen.getByText(/^memberSince/))).toEqual(
      expect.arrayContaining(['min-w-0', 'break-words']),
    );
    expect(clases(screen.getByTestId('profile-gender'))).toEqual(
      expect.arrayContaining(['min-w-0', 'break-words']),
    );
  });
});
