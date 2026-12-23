import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * La ficha de la RFEG recién cambiada, en la sesión en memoria (23 dic 2026,
 * CodeRabbit): si la relectura de después falla, la pantalla no sigue enseñando
 * lo de antes.
 *
 *   R1 se confirma una ficha          | licencia, aviso apagado y hándicap nuevos; lo demás igual
 *   R2 se quita («No soy yo»)         | licencia a null; el hándicap se queda si no viene número
 *   R3 «no estoy federado»            | aviso apagado
 *   R4 la copia del dispositivo       | no se escribe: la licencia no se guarda en el móvil
 *   R5 sin sesión, o sin respuesta    | no hace nada
 *   R6 la respuesta es de otra cuenta | no hace nada
 *   R7 quien escucha                  | se entera
 */
const RECUERDO = 'comebackgolf-sesion-conocida';
const DEL_SERVIDOR = {
  id: 'u-1',
  first_name: 'Lucas',
  last_name: 'Prado-Torres Calvo',
  handicap: 18.2,
  handicap_updated_at: '2026-12-01T10:00:00Z',
  rfeg_licence: null,
  rfeg_record_pending: true,
};
vi.mock('../infrastructure/http/tokenRefreshInterceptor', () => ({
  fetchWithTokenRefresh: () =>
    Promise.resolve({
      ok: true,
      status: 200,
      json: async () => ({ ...DEL_SERVIDOR }),
    }),
}));
vi.mock('../infrastructure/http/deviceRevocationLogout', () => ({
  isDeviceRevoked: () => false,
  handleDeviceRevocationLogout: vi.fn(),
  clearDeviceRevocationFlag: vi.fn(),
}));

const {
  consultaLaSesion,
  loQueHaySobreLaSesion,
  suscribeALaSesion,
  reiniciaLaSesionCompartida,
  corrigeLaFichaEnLaSesion,
} = await import('./sesionCompartida');

describe('corrigeLaFichaEnLaSesion', () => {
  beforeEach(() => {
    reiniciaLaSesionCompartida();
    localStorage.removeItem(RECUERDO);
  });

  it('R1 + R4: al confirmar, la licencia, el aviso y el hándicap; sin tocar el dispositivo', async () => {
    await consultaLaSesion();
    localStorage.removeItem(RECUERDO);

    corrigeLaFichaEnLaSesion({
      id: 'u-1',
      rfegLicence: 'GC01234567',
      rfegRecordPending: false,
      handicap: 12.4,
      handicapUpdatedAt: '2026-12-23T09:00:00Z',
    });

    expect(loQueHaySobreLaSesion().user).toEqual({
      ...DEL_SERVIDOR,
      rfeg_licence: 'GC01234567',
      rfeg_record_pending: false,
      handicap: 12.4,
      handicap_updated_at: '2026-12-23T09:00:00Z',
    });
    expect(localStorage.getItem(RECUERDO)).toBeNull();
  });

  it('R1b: con hándicap y sin su fecha, la fecha de antes', async () => {
    await consultaLaSesion();

    corrigeLaFichaEnLaSesion({
      id: 'u-1',
      rfegLicence: 'GC01234567',
      handicap: 0,
    });

    expect(loQueHaySobreLaSesion().user).toMatchObject({
      handicap: 0,
      handicap_updated_at: '2026-12-01T10:00:00Z',
    });
  });

  it.each([[null], [undefined], ['12.4']])(
    'R2: al quitarla, la licencia a null; un hándicap %j no pisa el de antes',
    async (handicap) => {
      await consultaLaSesion();
      corrigeLaFichaEnLaSesion({ id: 'u-1', rfegLicence: 'GC01234567' });

      corrigeLaFichaEnLaSesion({
        id: 'u-1',
        rfegLicence: null,
        rfegRecordPending: true,
        handicap,
      });

      expect(loQueHaySobreLaSesion().user).toEqual({
        ...DEL_SERVIDOR,
        rfeg_licence: null,
        rfeg_record_pending: true,
      });
    },
  );

  it.each([[false], [undefined], ['true']])(
    'R3: «no estoy federado» (aviso %j) apaga el aviso',
    async (rfegRecordPending) => {
      await consultaLaSesion();

      corrigeLaFichaEnLaSesion({ id: 'u-1', rfegRecordPending });

      expect(loQueHaySobreLaSesion().user.rfeg_record_pending).toBe(false);
    },
  );

  it('R5: sin sesión no hace nada', () => {
    corrigeLaFichaEnLaSesion({ id: 'u-1', rfegLicence: 'GC01234567' });
    expect(loQueHaySobreLaSesion().user ?? null).toBeNull();
  });

  it.each([[null], [undefined]])(
    'R5b: sin respuesta (%j) no hace nada',
    async (respuesta) => {
      await consultaLaSesion();
      const antes = loQueHaySobreLaSesion().user;

      corrigeLaFichaEnLaSesion(respuesta);

      expect(loQueHaySobreLaSesion().user).toBe(antes);
    },
  );

  it.each([['u-2'], [undefined]])(
    'R6: una respuesta de otra cuenta (%j) no se aplica',
    async (id) => {
      await consultaLaSesion();
      const antes = loQueHaySobreLaSesion().user;

      corrigeLaFichaEnLaSesion({ id, rfegLicence: 'CM07654321' });

      expect(loQueHaySobreLaSesion().user).toBe(antes);
    },
  );

  it('R7: avisa a quien escucha', async () => {
    await consultaLaSesion();
    const oyente = vi.fn();
    const deja = suscribeALaSesion(oyente);

    corrigeLaFichaEnLaSesion({ id: 'u-1', rfegLicence: 'GC01234567' });

    expect(oyente).toHaveBeenCalled();
    deja();
  });
});
