import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';

/**
 * Apple solo da el nombre la primera vez, y a veces ni eso (ADR-016): sin él, al
 * completar el perfil se pide, con las reglas del registro, y es obligatorio.
 *
 *   #   caso                                        | se espera
 *   ----|-------------------------------------------|------------------------------------------
 *   N1  la vuelta dice faltaElNombre                | campos de nombre y apellidos
 *   N2  la cuenta llega con el nombre vacío         | también (al recargar)
 *   N3  cuenta con nombre, sin la marca             | sin esos campos
 *   N4  guardar sin nombre                          | errores de validación, no se guarda
 *   N5  guardar con nombre                          | se guarda con lo demás, recortado
 *   N6  omitir sin nombre                           | no deja; con nombre, lo guarda y entra
 *   N7  un nombre de una letra                      | el error de «demasiado corto»
 *   N8  falta el nombre y la sesión aún no llega    | guardar y omitir desactivados; no se sale
 *   N9  la explicación                              | la de Apple solo si viene de Apple
 *   N10 con la página de la que venía (`from`)      | al guardar, se sigue allí
 */
const actualizarPerfil = vi.fn();
const refetch = vi.fn();
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave, i18n: { language: 'es' } }),
}));
vi.mock('../utils/toast', () => ({
  default: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));
const sesion = vi.hoisted(() => ({ user: null }));
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: sesion.user, refetch }),
}));
vi.mock('../components/ui/CountryAutocomplete', () => ({
  default: () => null,
}));
vi.mock('../services/sesionCompartida', () => ({ anotaLaSesion: vi.fn() }));
vi.mock('../composition', () => ({
  updateUserProfileUseCase: { execute: (...a) => actualizarPerfil(...a) },
  acceptTermsUseCase: { execute: vi.fn() },
  updateManualHandicapUseCase: { execute: vi.fn() },
  fetchCountriesUseCase: { execute: vi.fn().mockResolvedValue([]) },
}));

const { default: CompleteProfile } = await import('./CompleteProfile');

const abrir = (state) =>
  render(
    <MemoryRouter
      initialEntries={[{ pathname: '/auth/complete-profile', state }]}
    >
      <Routes>
        <Route path="/auth/complete-profile" element={<CompleteProfile />} />
        <Route path="/dashboard" element={<p>panel</p>} />
        <Route path="/competitions/:id" element={<p>competición</p>} />
      </Routes>
    </MemoryRouter>,
  );

const escribe = (campo, valor) =>
  fireEvent.change(screen.getByLabelText(`register.${campo}Label`), {
    target: { value: valor },
  });
const guardar = () =>
  fireEvent.click(
    screen.getByRole('button', { name: 'google.completeProfile.saveButton' }),
  );
const omitir = () =>
  fireEvent.click(
    screen.getByRole('button', { name: 'google.completeProfile.skipButton' }),
  );

describe('CompleteProfile · el nombre que no dio Apple (ADR-016)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Términos ya aceptados: aquí solo cuenta el nombre
    sesion.user = { id: 'u-1', terms_accepted: true };
    refetch.mockResolvedValue(undefined);
    actualizarPerfil.mockResolvedValue({});
  });

  it('N1 la vuelta de Apple dice que falta: se pide', () => {
    abrir({ faltaElNombre: true });
    expect(
      screen.getByText('google.completeProfile.nameTitle'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('register.firstNameLabel')).toHaveAttribute(
      'autocomplete',
      'given-name',
    );
    expect(screen.getByLabelText('register.lastNameLabel')).toHaveAttribute(
      'autocomplete',
      'family-name',
    );
  });

  it('N2 la cuenta llega sin nombre (al recargar): se pide', () => {
    sesion.user = {
      id: 'u-1',
      terms_accepted: true,
      first_name: 'Ana',
      last_name: '  ',
    };
    abrir();
    expect(screen.getByLabelText('register.lastNameLabel')).toBeInTheDocument();
  });

  it('N3 con nombre y sin la marca: no se pide', () => {
    sesion.user = {
      id: 'u-1',
      terms_accepted: true,
      first_name: 'Ana',
      last_name: 'Pérez',
    };
    abrir();
    expect(
      screen.queryByLabelText('register.firstNameLabel'),
    ).not.toBeInTheDocument();
  });

  it('N4 guardar sin nombre: errores y no se guarda', async () => {
    abrir({ faltaElNombre: true });
    guardar();
    expect(
      await screen.findByText('validation.firstNameRequired'),
    ).toBeInTheDocument();
    expect(screen.getByText('validation.lastNameRequired')).toBeInTheDocument();
    expect(screen.getByLabelText('register.firstNameLabel')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(actualizarPerfil).not.toHaveBeenCalled();
  });

  it('N5 guardar con nombre: va con lo demás, recortado', async () => {
    abrir({ faltaElNombre: true });
    escribe('firstName', '  Ana ');
    escribe('lastName', 'Pérez');
    guardar();
    expect(await screen.findByText('panel')).toBeInTheDocument();
    expect(actualizarPerfil).toHaveBeenCalledWith('u-1', {
      firstName: 'Ana',
      lastName: 'Pérez',
    });
  });

  it('N6 omitir sin nombre no deja; con nombre, lo guarda y entra', async () => {
    abrir({ faltaElNombre: true });
    omitir();
    expect(
      await screen.findByText('validation.firstNameRequired'),
    ).toBeInTheDocument();
    expect(screen.queryByText('panel')).not.toBeInTheDocument();

    escribe('firstName', 'Ana');
    escribe('lastName', 'Pérez');
    omitir();
    expect(await screen.findByText('panel')).toBeInTheDocument();
    expect(actualizarPerfil).toHaveBeenCalledWith('u-1', {
      firstName: 'Ana',
      lastName: 'Pérez',
    });
    expect(refetch).toHaveBeenCalled();
  });

  it('N7 un nombre de una letra: demasiado corto', async () => {
    abrir({ faltaElNombre: true });
    escribe('firstName', 'A');
    escribe('lastName', 'Pérez');
    guardar();
    await waitFor(() =>
      expect(
        screen.getByText('validation.firstNameTooShort'),
      ).toBeInTheDocument(),
    );
    expect(actualizarPerfil).not.toHaveBeenCalled();
  });

  it('N8 sin la sesión todavía no se puede ni guardar ni omitir', () => {
    sesion.user = null;
    abrir({ faltaElNombre: true });
    escribe('firstName', 'Ana');
    escribe('lastName', 'Pérez');
    const botonGuardar = screen.getByRole('button', {
      name: 'google.completeProfile.saveButton',
    });
    const botonOmitir = screen.getByRole('button', {
      name: 'google.completeProfile.skipButton',
    });
    expect(botonGuardar).toBeDisabled();
    expect(botonOmitir).toBeDisabled();
    // Ni enviando el formulario a mano
    fireEvent.submit(botonGuardar.closest('form'));
    fireEvent.click(botonOmitir);
    expect(screen.queryByText('panel')).not.toBeInTheDocument();
    expect(actualizarPerfil).not.toHaveBeenCalled();
  });

  it.each([
    [{ faltaElNombre: true }, 'google.completeProfile.nameHint'],
    [undefined, 'google.completeProfile.nameHintNeutral'],
  ])('N9 con el estado %o, la explicación %s', (state, texto) => {
    sesion.user = {
      id: 'u-1',
      terms_accepted: true,
      first_name: '',
      last_name: '',
    };
    abrir(state);
    expect(screen.getByText(texto)).toBeInTheDocument();
  });

  it('N10 al guardar, sigue a la página de la que venía', async () => {
    sesion.user = {
      id: 'u-1',
      terms_accepted: true,
      first_name: '',
      last_name: '',
    };
    abrir({ from: { pathname: '/competitions/7', search: '' } });
    escribe('firstName', 'Ana');
    escribe('lastName', 'Pérez');
    guardar();
    expect(await screen.findByText('competición')).toBeInTheDocument();
  });
});
