import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * El refresco del hándicap y el aviso «Confirma tu ficha federativa» (23 dic
 * 2026). La fila de «Requiere tu atención» sale del usuario de la sesión: si el
 * refresco dice que el aviso ha cambiado, la sesión se relee.
 *
 *   caso                                              | sesión releída
 *   --------------------------------------------------|----------------
 *   V1 no estaba pendiente y ahora sí                 | una vez
 *   V2 estaba pendiente y ya no                       | una vez
 *   V3 igual que antes (los dos valores)              | no
 *   V4 una API que no lo dice                         | no
 *   V5 no se sabe cómo estaba (sin pasar el de antes) | no
 *   V6 cambian a la vez el aviso y el hándicap        | una sola vez
 *   V7 sin cambio en el aviso, cambia el hándicap     | una vez, como siempre
 *   V8 al abrir, con hándicap y aviso nuevo           | una vez, y sin pedir el modal
 *   V9 de otra cuenta (se cerró sesión entretanto)    | no
 */

const refresco = vi.fn();
vi.mock('../composition', () => ({
  refreshOwnHandicapUseCase: { execute: (...args) => refresco(...args) },
}));

const consulta = vi.fn();
vi.mock('./sesionCompartida', () => ({
  consultaLaSesion: (...args) => consulta(...args),
}));

const guardado = {};
vi.stubGlobal('localStorage', {
  getItem: (clave) => guardado[clave] ?? null,
  setItem: (clave, valor) => {
    guardado[clave] = String(valor);
  },
  removeItem: (clave) => {
    delete guardado[clave];
  },
  clear: () => {
    for (const clave of Object.keys(guardado)) delete guardado[clave];
  },
});

const {
  lanzaElRefrescoAlAbrir,
  lanzaElRefrescoDeHandicap,
  recogeElHandicapPorPedir,
  reiniciaElRefrescoDeHandicap,
  EVENTO_HANDICAP_POR_PEDIR,
} = await import('./refrescoDeHandicap');
const { olvidaElRefrescoDeHandicap } =
  await import('./refrescoDeHandicapApuntes');

describe('lanzaElRefrescoDeHandicap · el aviso de la ficha', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    reiniciaElRefrescoDeHandicap();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-23T10:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([
    ['V1', false, true],
    ['V2', true, false],
  ])(
    '%s: el aviso cambia (%s → %s): se relee la sesión, una vez',
    async (_caso, antes, ahora) => {
      refresco.mockResolvedValue({
        needsHandicap: ahora,
        handicap: 18,
        rfegRecordPending: ahora,
      });

      await lanzaElRefrescoDeHandicap({
        handicapDeAntes: 18,
        avisoDeAntes: antes,
      });

      expect(consulta).toHaveBeenCalledTimes(1);
      expect(consulta).toHaveBeenCalledWith({ forzar: true });
    },
  );

  it.each([
    ['V3', true, true],
    ['V3b', false, false],
    ['V4', false, null],
    ['V4b', true, undefined],
    ['V5', null, true],
    ['V5b', undefined, true],
  ])(
    '%s: sin cambio que se sepa (%s → %s), la sesión no se relee',
    async (_caso, antes, ahora) => {
      refresco.mockResolvedValue({
        needsHandicap: false,
        handicap: 18,
        rfegRecordPending: ahora,
      });

      await lanzaElRefrescoDeHandicap({
        handicapDeAntes: 18,
        avisoDeAntes: antes,
      });

      expect(consulta).not.toHaveBeenCalled();
    },
  );

  it('V6: cambian el aviso y el hándicap: una sola lectura de la sesión', async () => {
    refresco.mockResolvedValue({
      needsHandicap: false,
      handicap: 12.4,
      rfegRecordPending: false,
    });

    await lanzaElRefrescoDeHandicap({
      handicapDeAntes: 18,
      avisoDeAntes: true,
    });

    expect(consulta).toHaveBeenCalledTimes(1);
  });

  it('V7: sin cambio en el aviso, el hándicap nuevo relee la sesión como siempre', async () => {
    refresco.mockResolvedValue({
      needsHandicap: false,
      handicap: 12.4,
      rfegRecordPending: false,
    });

    await lanzaElRefrescoDeHandicap({
      handicapDeAntes: 18,
      avisoDeAntes: false,
    });

    expect(consulta).toHaveBeenCalledTimes(1);
  });

  it('V8: al abrir con hándicap guardado, el aviso nuevo se ve sin pedir el modal', async () => {
    refresco.mockResolvedValue({
      needsHandicap: true,
      handicap: 18,
      rfegRecordPending: true,
    });
    const pedir = vi.fn();
    window.addEventListener(EVENTO_HANDICAP_POR_PEDIR, pedir);

    await lanzaElRefrescoAlAbrir({ handicapDeAntes: 18, avisoDeAntes: false });

    window.removeEventListener(EVENTO_HANDICAP_POR_PEDIR, pedir);
    expect(consulta).toHaveBeenCalledTimes(1);
    expect(pedir).not.toHaveBeenCalled();
    expect(recogeElHandicapPorPedir()).toBeUndefined();
  });

  it('V9: si se cerró sesión entretanto, la respuesta es de otra cuenta: nada', async () => {
    let suelta;
    refresco.mockReturnValue(
      new Promise((resolve) => {
        suelta = resolve;
      }),
    );
    const enVuelo = lanzaElRefrescoDeHandicap({
      handicapDeAntes: 18,
      avisoDeAntes: false,
    });

    olvidaElRefrescoDeHandicap();
    suelta({ needsHandicap: true, handicap: 18, rfegRecordPending: true });
    await enVuelo;

    expect(consulta).not.toHaveBeenCalled();
  });
});
