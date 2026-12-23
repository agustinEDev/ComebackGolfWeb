/**
 * Lo que tiene a medio escribir en el perfil y las relecturas de la sesión
 * (23 dic 2026, CodeRabbit). Con el perfil por bloques se escribe en uno y se
 * actúa en otro: una relectura que no viene de guardar no se lo lleva.
 *
 *   B1 relectura ajena, campo tocado            | el campo se queda como lo escribió
 *   B2 relectura ajena, campo sin tocar         | recibe lo del servidor
 *   B3 la RFEG no le encuentra (404)            | relee sin llevarse lo escrito
 *   B4 guardar aquí (RFEG encontrada) y releer  | manda el servidor entero, como siempre
 *   B5 otra cuenta                              | manda el servidor entero
 *   B6 se pierde la sesión y vuelve             | manda el servidor entero
 *   B7 la contraseña a medio escribir           | también se queda
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useState } from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useEditProfile } from './useEditProfile';
import * as composition from '../composition';
import * as useAuthHook from './useAuth';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key) => key, i18n: { language: 'en' } }),
}));
vi.mock('../composition', () => ({
  updateRfegHandicapUseCase: { execute: vi.fn() },
  fetchCountriesUseCase: { execute: vi.fn() },
}));
vi.mock('./useAuth', () => ({ useAuth: vi.fn() }));
vi.mock('../utils/toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    dismiss: vi.fn(),
  },
}));
vi.mock('../utils/registraElFallo', () => ({ registraElFallo: vi.fn() }));

const USUARIO = {
  id: 'user-123',
  first_name: 'Lucas',
  last_name: 'Prado-Torres Calvo',
  email: 'lucas@example.com',
  handicap: 10,
  country_code: 'ES',
};

describe('useEditProfile · lo escrito y las relecturas', () => {
  let refetch;
  let inicial;
  let ponLaSesion;
  // La sesión de verdad llega por un estado de React (la suscripción de
  // `useAuth`): leerla de una variable suelta dejaba el efecto sin ejecutar
  // cuando el cambio coincidía con un render que React descarta
  const publica = (user, sinConfirmar = false) =>
    ponLaSesion({ user, refetch, sinConfirmar });
  const monta = async () => {
    useAuthHook.useAuth.mockImplementation(() => {
      const [sesion, pon] = useState(inicial);
      ponLaSesion = pon;
      return sesion;
    });
    const montado = renderHook(() => useEditProfile());
    await waitFor(() => expect(montado.result.current.isLoading).toBe(false));
    return montado;
  };
  const escribe = (result, name, value) =>
    act(() => result.current.handleInputChange({ target: { name, value } }));
  /** Llega otro usuario de la sesión sin que esta pantalla haya guardado nada. */
  const relecturaAjena = (user) => act(() => publica(user));

  beforeEach(() => {
    vi.clearAllMocks();
    refetch = vi.fn().mockResolvedValue(undefined);
    composition.fetchCountriesUseCase.execute.mockResolvedValue([]);
    inicial = { user: { ...USUARIO }, refetch, sinConfirmar: false };
  });

  it('B1 + B2: lo tocado se queda y lo demás recibe lo del servidor', async () => {
    const { result } = await monta();
    escribe(result, 'firstName', 'Lucas Mateo');

    relecturaAjena({
      ...USUARIO,
      first_name: 'OTRO',
      handicap: 12.4,
      rfeg_record_pending: true,
    });

    expect(result.current.formData.firstName).toBe('Lucas Mateo');
    expect(result.current.formData.handicap).toBe('12.4');
    expect(result.current.formData.lastName).toBe('Prado-Torres Calvo');
    expect(result.current.user.rfeg_record_pending).toBe(true);
  });

  it('B1b: sigue quedándose tras varias relecturas seguidas', async () => {
    const { result } = await monta();
    escribe(result, 'firstName', 'Lucas Mateo');

    relecturaAjena({ ...USUARIO, handicap: 11 });
    relecturaAjena({ ...USUARIO, handicap: 12 });

    expect(result.current.formData.firstName).toBe('Lucas Mateo');
    expect(result.current.formData.handicap).toBe('12');
  });

  it('B7: una contraseña a medio escribir también se queda', async () => {
    const { result } = await monta();
    escribe(result, 'newPassword', 'a-medias');

    relecturaAjena({ ...USUARIO, handicap: 12.4 });

    expect(result.current.formData.newPassword).toBe('a-medias');
  });

  it('B3: cuando la RFEG no le encuentra se relee sin llevarse lo escrito', async () => {
    composition.updateRfegHandicapUseCase.execute.mockRejectedValue(
      Object.assign(new Error('HTTP'), { status: 404, deLaApi: true }),
    );
    const { result } = await monta();
    escribe(result, 'firstName', 'Lucas Mateo');
    refetch.mockImplementation(async () => {
      publica({ ...USUARIO, rfeg_record_pending: true });
    });

    await act(async () => {
      await result.current.handleUpdateHandicapRFEG();
    });

    expect(refetch).toHaveBeenCalledTimes(1);
    expect(result.current.user.rfeg_record_pending).toBe(true);
    expect(result.current.formData.firstName).toBe('Lucas Mateo');
  });

  it('B4: tras guardar aquí, el formulario enseña lo que quedó en el servidor', async () => {
    composition.updateRfegHandicapUseCase.execute.mockResolvedValue({});
    const { result } = await monta();
    escribe(result, 'handicap', '99');
    refetch.mockImplementation(async () => {
      publica({ ...USUARIO, handicap: 12.4 });
    });

    await act(async () => {
      await result.current.handleUpdateHandicapRFEG();
    });

    expect(result.current.formData.handicap).toBe('12.4');
  });

  it('B4b: y solo esa vez: la relectura ajena siguiente vuelve a respetar lo escrito', async () => {
    composition.updateRfegHandicapUseCase.execute.mockResolvedValue({});
    const { result } = await monta();
    refetch.mockImplementation(async () => {
      publica({ ...USUARIO, handicap: 12.4 });
    });
    await act(async () => {
      await result.current.handleUpdateHandicapRFEG();
    });
    escribe(result, 'firstName', 'Lucas Mateo');

    relecturaAjena({ ...USUARIO, handicap: 13 });

    expect(result.current.formData.firstName).toBe('Lucas Mateo');
    expect(result.current.formData.handicap).toBe('13');
  });

  it('B5: con otra cuenta manda el servidor entero', async () => {
    const { result } = await monta();
    escribe(result, 'firstName', 'Lucas Mateo');

    relecturaAjena({ ...USUARIO, id: 'otra', first_name: 'Vera' });

    expect(result.current.formData.firstName).toBe('Vera');
  });

  it('B6: si la sesión se pierde y vuelve, manda el servidor entero', async () => {
    const { result } = await monta();
    escribe(result, 'firstName', 'Lucas Mateo');

    act(() => publica({ ...USUARIO }, true));
    relecturaAjena({ ...USUARIO });

    expect(result.current.formData.firstName).toBe('Lucas');
  });

  it('B8: el hook ofrece la relectura que no se lleva lo escrito', async () => {
    const { result } = await monta();
    escribe(result, 'firstName', 'Lucas Mateo');
    refetch.mockImplementation(async () => {
      publica({ ...USUARIO, rfeg_licence: 'GC01234567' });
    });

    await act(async () => {
      await result.current.releeLaSesion();
    });

    expect(result.current.user.rfeg_licence).toBe('GC01234567');
    expect(result.current.formData.firstName).toBe('Lucas Mateo');
  });
});
