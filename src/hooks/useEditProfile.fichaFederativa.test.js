/**
 * «Actualizar desde RFEG» cuando la RFEG no le encuentra (23 dic 2026).
 *
 *   G1 404 sin ficha confirmada   | devuelve true (se abren las fichas), relee el usuario, sin error
 *   G2 404 con ficha confirmada   | es su ficha la que no aparece: el error de siempre, false
 *   G3 otro fallo                 | el error de siempre, false
 *   G4 la encuentra               | como siempre, false
 *   G5 404 y releer falla         | sigue devolviendo true: las fichas se abren igual
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useEditProfile } from './useEditProfile';
import customToast from '../utils/toast';
import * as composition from '../composition';
import * as useAuthHook from './useAuth';

// Mock react-i18next
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => key,
    i18n: { language: 'en' },
  }),
}));

// Mock dependencies
vi.mock('../composition', () => ({
  updateRfegHandicapUseCase: {
    execute: vi.fn(),
  },
  fetchCountriesUseCase: {
    execute: vi.fn(),
  },
}));

vi.mock('./useAuth', () => ({
  useAuth: vi.fn(),
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
    custom: vi.fn(),
    dismiss: vi.fn(),
  },
}));

vi.mock('../utils/toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    dismiss: vi.fn(),
  },
}));

const fallo = (status, deLaApi = true) =>
  Object.assign(new Error('HTTP'), { status, deLaApi });

describe('useEditProfile · la RFEG no le encuentra', () => {
  const mockUser = {
    id: 'user-123',
    first_name: 'Lucas',
    last_name: 'Prado-Torres Calvo',
    email: 'lucas@example.com',
    handicap: 10,
    country_code: 'ES',
  };
  let refetch;
  const monta = async (user = mockUser) => {
    useAuthHook.useAuth.mockReturnValue({ user, refetch });
    const { result } = renderHook(() => useEditProfile());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    return result;
  };
  const actualiza = async (result) => {
    let devuelto;
    await act(async () => {
      devuelto = await result.current.handleUpdateHandicapRFEG();
    });
    return devuelto;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    refetch = vi.fn().mockResolvedValue(undefined);
    composition.fetchCountriesUseCase.execute.mockResolvedValue([
      { code: 'ES', name: 'Spain' },
    ]);
  });

  it('G1: 404 sin ficha: pide abrir las fichas, relee el usuario y no enseña error', async () => {
    composition.updateRfegHandicapUseCase.execute.mockRejectedValue(fallo(404));
    const result = await monta();

    expect(await actualiza(result)).toBe(true);

    expect(refetch).toHaveBeenCalledTimes(1);
    expect(customToast.error).not.toHaveBeenCalled();
    expect(customToast.success).not.toHaveBeenCalled();
    expect(result.current.isUpdatingRFEG).toBe(false);
  });

  it('G2: 404 con ficha confirmada: el error de siempre, sin abrir las fichas', async () => {
    composition.updateRfegHandicapUseCase.execute.mockRejectedValue(fallo(404));
    const result = await monta({ ...mockUser, rfeg_licence: 'GC01234567' });

    expect(await actualiza(result)).toBe(false);

    expect(customToast.error).toHaveBeenCalledTimes(1);
    expect(refetch).not.toHaveBeenCalled();
  });

  it.each([[503], [429], [500], [undefined]])(
    'G3: otro fallo (%s): el error de siempre, sin abrir las fichas',
    async (status) => {
      composition.updateRfegHandicapUseCase.execute.mockRejectedValue(
        fallo(status),
      );
      const result = await monta();

      expect(await actualiza(result)).toBe(false);

      expect(customToast.error).toHaveBeenCalledTimes(1);
      expect(refetch).not.toHaveBeenCalled();
      expect(result.current.isUpdatingRFEG).toBe(false);
    },
  );

  it.each([[false], [undefined]])(
    'G3b: un 404 que no contesta nuestra API (%s) es un fallo: error, sin abrir las fichas',
    async (deLaApi) => {
      composition.updateRfegHandicapUseCase.execute.mockRejectedValue(
        Object.assign(new Error('HTTP'), { status: 404, deLaApi }),
      );
      const result = await monta();

      expect(await actualiza(result)).toBe(false);

      expect(customToast.error).toHaveBeenCalledTimes(1);
      expect(refetch).not.toHaveBeenCalled();
    },
  );

  it('G4: si la encuentra, como siempre', async () => {
    composition.updateRfegHandicapUseCase.execute.mockResolvedValue({});
    const result = await monta();

    expect(await actualiza(result)).toBe(false);

    expect(composition.updateRfegHandicapUseCase.execute).toHaveBeenCalledWith({
      userId: 'user-123',
    });
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(customToast.success).toHaveBeenCalledWith(
      'toasts.handicapUpdatedRFEG',
    );
  });

  it('G5: 404 y releer el usuario falla: las fichas se abren igual', async () => {
    composition.updateRfegHandicapUseCase.execute.mockRejectedValue(fallo(404));
    refetch.mockRejectedValue(new Error('sin red'));
    const result = await monta();

    expect(await actualiza(result)).toBe(true);

    expect(customToast.error).not.toHaveBeenCalled();
    expect(result.current.isUpdatingRFEG).toBe(false);
  });
});
