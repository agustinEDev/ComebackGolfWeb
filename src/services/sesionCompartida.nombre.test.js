import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * El nombre recién guardado, en la sesión en memoria (ADR-016): si recargarla
 * falla, la guardia de la cuenta sin nombre no debe devolver a completarlo.
 *
 *   #   caso                                  | se espera
 *   ----|---------------------------------------|----------------------------------------------
 *   M1  hay sesión                            | first_name y last_name nuevos; lo demás igual
 *                                             | (display_name incluido: no se inventa)
 *   M2  la copia del dispositivo              | no se escribe
 *   M3  las marcas (revocado, aviso de cierre)| no se tocan
 *   M4  sin sesión                            | no hace nada
 *   M5  quien escucha                         | se entera
 */
const RECUERDO = 'comebackgolf-sesion-conocida';
vi.mock('../infrastructure/http/tokenRefreshInterceptor', () => ({
  fetchWithTokenRefresh: () =>
    Promise.resolve({
      ok: true,
      status: 200,
      json: async () => ({
        id: 'u-1',
        first_name: '',
        last_name: '',
        display_name: 'Jugador',
        alias: null,
      }),
    }),
}));
const limpiaLaMarca = vi.hoisted(() => vi.fn());
vi.mock('../infrastructure/http/deviceRevocationLogout', () => ({
  isDeviceRevoked: () => false,
  handleDeviceRevocationLogout: vi.fn(),
  clearDeviceRevocationFlag: limpiaLaMarca,
}));

const {
  consultaLaSesion,
  loQueHaySobreLaSesion,
  suscribeALaSesion,
  reiniciaLaSesionCompartida,
  corrigeElNombreEnLaSesion,
} = await import('./sesionCompartida');

describe('corrigeElNombreEnLaSesion', () => {
  beforeEach(() => {
    reiniciaLaSesionCompartida();
    localStorage.removeItem(RECUERDO);
    vi.clearAllMocks();
  });

  it('M1-M3 cambia solo el nombre, en memoria', async () => {
    await consultaLaSesion();
    localStorage.removeItem(RECUERDO);
    limpiaLaMarca.mockClear();

    corrigeElNombreEnLaSesion({ firstName: 'Ana', lastName: 'Pérez' });

    expect(loQueHaySobreLaSesion().user).toEqual({
      id: 'u-1',
      first_name: 'Ana',
      last_name: 'Pérez',
      display_name: 'Jugador',
      alias: null,
    });
    expect(localStorage.getItem(RECUERDO)).toBeNull();
    expect(limpiaLaMarca).not.toHaveBeenCalled();
  });

  it('M4 sin sesión no hace nada', () => {
    corrigeElNombreEnLaSesion({ firstName: 'Ana', lastName: 'Pérez' });
    expect(loQueHaySobreLaSesion().user ?? null).toBeNull();
  });

  it('M5 avisa a quien escucha', async () => {
    await consultaLaSesion();
    const oyente = vi.fn();
    const deja = suscribeALaSesion(oyente);
    corrigeElNombreEnLaSesion({ firstName: 'Ana', lastName: 'Pérez' });
    expect(oyente).toHaveBeenCalled();
    deja();
  });
});
