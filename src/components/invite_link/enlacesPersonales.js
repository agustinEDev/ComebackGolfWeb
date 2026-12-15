import { getMyInviteLinkUseCase } from '../../composition/enlacesDeInvitacion';

// Cuántos se piden a la vez: una lista larga de invitaciones no lanza decenas
const A_LA_VEZ = 3;

const porDestino = new Map();
const enEspera = [];
let enVuelo = 0;

const siguiente = () => {
  enVuelo -= 1;
  enEspera.shift()?.();
};

const enTurno = (pide) =>
  new Promise((resolve, reject) => {
    const corre = () => {
      enVuelo += 1;
      pide().then(resolve, reject).finally(siguiente);
    };
    if (enVuelo < A_LA_VEZ) corre();
    else enEspera.push(corre);
  });

const clave = (targetKind, targetId, personalFor) =>
  `${targetKind}|${targetId}|${personalFor}`;

/**
 * El enlace personal de un hueco o una invitación (ADR-067), guardado en
 * memoria por destino durante la sesión: volver a una pantalla no lo vuelve a
 * pedir, y una lista larga los pide de tres en tres. Uno que falla se olvida,
 * para volver a pedirlo.
 *
 * @returns {Promise<{id: string, url: string, usedAt: string|null}>}
 */
export const enlacePersonal = (targetKind, targetId, personalFor) => {
  const k = clave(targetKind, targetId, personalFor);
  if (!porDestino.has(k)) {
    const promesa = enTurno(() =>
      getMyInviteLinkUseCase.execute(targetKind, targetId, personalFor),
    );
    porDestino.set(k, promesa);
    promesa.catch(() => {
      if (porDestino.get(k) === promesa) porDestino.delete(k);
    });
  }
  return porDestino.get(k);
};

/** Para los tests: empezar sin nada guardado. */
export const olvidaLosEnlaces = () => porDestino.clear();
