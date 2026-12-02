import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * La sonda de las páginas públicas y una respuesta que llega tarde (CodeRabbit,
 * PR #121): mientras pregunta, la sesión puede cerrarse o cambiar de cuenta, y
 * anotar entonces lo que contestó devolvería la cuenta de antes.
 *
 *   #   mientras pregunta              | contesta  | devuelve    | anota
 *   ----|--------------------------------|-----------|-------------|---------------
 *   E1  nada                           | ok        | confirmada  | sí, su usuario
 *   E2  se cierra la sesión            | ok        | no-sabida   | no (sigue sin
 *       |                              |           |             | sesión)
 *   E3  se entra con otra cuenta       | ok        | no-sabida   | no (sigue la
 *       |                              |           |             | otra cuenta)
 *   E4  nada                           | revocada  | revocada    | no
 *   E5  se entra con otra cuenta       | revocada  | no-sabida   | no: el revocado
 *       |                              |           |             | era el de antes
 *   E6  nada                           | rechazada | muerta      | no
 *   E7  la reserva misma (`reservaLaAnotacion`): vigente anota; tras cerrar
 *       la sesión o anotar otra, no escribe y lo dice
 */
const sonda = vi.hoisted(() => ({ responder: null }));
vi.mock('./sondaDeSesion', () => ({
  preguntaLaSesionSinInterceptor: () =>
    new Promise((resolver) => {
      sonda.responder = resolver;
    }),
}));

const { anotaLaSesion, loQueHaySobreLaSesion, olvidaLaSesion } =
  await import('./sesionCompartida');
const { reiniciaLaSesionCompartida, reservaLaAnotacion } =
  await import('./sesionCompartida');
const { estadoDeLaSesion, ESTADO_DE_LA_SESION } =
  await import('./sesionEnPaginaPublica');

const VIEJA = { id: 'u-vieja', first_name: 'Ana' };
const OTRA = { id: 'u-otra', first_name: 'Bea' };

const pregunta = () => {
  const promesa = estadoDeLaSesion();
  return {
    promesa,
    contesta: (resultado) => sonda.responder(resultado),
  };
};

describe('estadoDeLaSesion: una respuesta tardía no manda', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    });
    reiniciaLaSesionCompartida();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    reiniciaLaSesionCompartida();
  });

  it('E1: sin cambios, la anota y dice que hay sesión', async () => {
    const { promesa, contesta } = pregunta();
    contesta({ estado: 'ok', usuario: VIEJA });

    expect(await promesa).toBe(ESTADO_DE_LA_SESION.CONFIRMADA);
    expect(loQueHaySobreLaSesion().user).toEqual(VIEJA);
  });

  it('E2: si se cierra la sesión mientras pregunta, no la resucita', async () => {
    const { promesa, contesta } = pregunta();
    olvidaLaSesion();
    contesta({ estado: 'ok', usuario: VIEJA });

    expect(await promesa).toBe(ESTADO_DE_LA_SESION.NO_SABIDA);
    expect(loQueHaySobreLaSesion().user).toBeNull();
  });

  it('E3: si se entra con otra cuenta mientras pregunta, no la pisa', async () => {
    const { promesa, contesta } = pregunta();
    anotaLaSesion(OTRA);
    contesta({ estado: 'ok', usuario: VIEJA });

    expect(await promesa).toBe(ESTADO_DE_LA_SESION.NO_SABIDA);
    expect(loQueHaySobreLaSesion().user).toEqual(OTRA);
  });

  it('E4: revocado, sin cambios: lo dice y no anota', async () => {
    const { promesa, contesta } = pregunta();
    contesta({ estado: 'revocada' });

    expect(await promesa).toBe(ESTADO_DE_LA_SESION.REVOCADA);
    expect(loQueHaySobreLaSesion().user).toBeNull();
  });

  it('E5: un «revocado» que llega tras entrar con otra cuenta no vale', async () => {
    const { promesa, contesta } = pregunta();
    anotaLaSesion(OTRA);
    contesta({ estado: 'revocada' });

    expect(await promesa).toBe(ESTADO_DE_LA_SESION.NO_SABIDA);
    expect(loQueHaySobreLaSesion().user).toEqual(OTRA);
  });

  it('E6: rechazada, sin cambios: muerta y no anota', async () => {
    const { promesa, contesta } = pregunta();
    contesta({ estado: 'rechazada' });

    expect(await promesa).toBe(ESTADO_DE_LA_SESION.MUERTA);
    expect(loQueHaySobreLaSesion().user).toBeNull();
  });

  it('E7: la reserva solo escribe mientras sigue vigente', () => {
    const vigente = reservaLaAnotacion();
    expect(vigente.sigueVigente()).toBe(true);
    expect(vigente.anota(VIEJA)).toBe(true);
    expect(loQueHaySobreLaSesion().user).toEqual(VIEJA);

    // Anotar ya cambia la sesión: una reserva de antes deja de valer
    const deAntes = reservaLaAnotacion();
    olvidaLaSesion();
    expect(deAntes.sigueVigente()).toBe(false);
    expect(deAntes.anota(OTRA)).toBe(false);
    expect(loQueHaySobreLaSesion().user).toBeNull();
  });
});
