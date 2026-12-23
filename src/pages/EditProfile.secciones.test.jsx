import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

/**
 * Los datos personales, un bloque cada vez (Agustín, 23 dic 2026): los cuatro
 * seguidos eran un scroll muy largo.
 *
 *   S1 los cuatro bloques, con sus nombres            | cuatro pestañas y cuatro paneles
 *   S2 `?seccion=`                                    | arranca en ese; sin él o desconocido, en Datos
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
vi.mock('../components/layout/HeaderAuth', () => ({ default: () => null }));
vi.mock('../components/profile/AvatarPicker', () => ({ default: () => null }));
vi.mock('../components/ui/CountryAutocomplete', () => ({
  default: () => null,
}));
vi.mock('../components/ui/FullScreenLoader', () => ({ default: () => null }));
vi.mock('../hooks/useAvatar', () => ({ useAvatar: () => ({}) }));

let usuario;
vi.mock('../hooks/useEditProfile', () => ({
  useEditProfile: () => ({
    user: usuario,
    sinConfirmar: false,
    formData: {
      firstName: '',
      lastName: '',
      alias: '',
      countryCode: '',
      gender: '',
      currentPassword: '',
      email: '',
      newPassword: '',
      confirmPassword: '',
      handicap: '',
    },
    countries: [],
    handleInputChange: vi.fn(),
  }),
}));

const EditProfile = (await import('./EditProfile')).default;

const pintar = (ruta = '/profile/edit') =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <EditProfile />
    </MemoryRouter>,
  );
const abierta = () =>
  screen
    .getAllByRole('tab')
    .find((pestana) => pestana.getAttribute('aria-selected') === 'true');

describe('EditProfile · un bloque cada vez', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usuario = { id: 'u1', handicap: 14.2, country_code: 'ES' };
  });

  it('S1: cuatro bloques, cada uno con su pestaña y su panel', () => {
    pintar();

    expect(screen.getAllByRole('tab').map((p) => p.textContent)).toEqual([
      'edit.sections.personal',
      'edit.sections.security',
      'edit.sections.handicap',
      'edit.sections.accounts',
    ]);
    const paneles = screen.getAllByRole('tabpanel', { hidden: true });
    expect(paneles).toHaveLength(4);
    expect(paneles[0]).toHaveTextContent('edit.personalInfo.title');
    expect(paneles[1]).toHaveTextContent('edit.security.title');
    expect(paneles[2]).toHaveTextContent('edit.handicap.title');
    expect(paneles[3]).toHaveTextContent('edit.linkedAccounts.title');
  });

  it.each([
    ['/profile/edit', 'edit.sections.personal'],
    ['/profile/edit?seccion=datos', 'edit.sections.personal'],
    ['/profile/edit?seccion=seguridad', 'edit.sections.security'],
    ['/profile/edit?seccion=handicap', 'edit.sections.handicap'],
    ['/profile/edit?seccion=cuentas', 'edit.sections.accounts'],
    ['/profile/edit?seccion=otra', 'edit.sections.personal'],
  ])('S2: %s arranca en %s', (ruta, nombre) => {
    pintar(ruta);

    expect(abierta()).toHaveTextContent(nombre);
  });
});
