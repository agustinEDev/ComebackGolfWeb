/**
 * La pestaña con que «Ver en Comeback Golf» (`/c/`) abre la pantalla de lo compartido:
 * la clasificación o la tarjeta de una partida rápida. La API da la pantalla
 * (`rutaParaAbrir`), y la pestaña va en el `state` de la navegación; cada pantalla la
 * acepta solo si es suya. En lo demás (estadísticas, torneos), ninguna: la pantalla
 * abre como siempre.
 */

import { PESTANAS_DE_LA_VISTA_DE_LA_RAPIDA } from './pestanasDeLaAnotacion';

// Las pestañas de la vista de la rápida, en su orden: la clasificación y la tarjeta
const [CLASIFICACION, TARJETA] = PESTANAS_DE_LA_VISTA_DE_LA_RAPIDA;
const DE_LA_RAPIDA = Object.freeze({
  STANDINGS: CLASIFICACION,
  SCORECARD: TARJETA,
});

/**
 * @param {{tipo?: string, alcance?: string}|null|undefined} ficha
 * @returns {string|null}
 */
export const pestanaDeLoCompartido = (ficha) =>
  ficha?.alcance === 'QUICK_MATCH' && Object.hasOwn(DE_LA_RAPIDA, ficha.tipo)
    ? DE_LA_RAPIDA[ficha.tipo]
    : null;

/**
 * La pestaña que pide la navegación (`state.pestana`), solo si es una de las de la
 * pantalla; si no, null.
 * @param {unknown} state
 * @param {readonly string[]} pestanas
 * @returns {string|null}
 */
export const pestanaPedida = (state, pestanas) => {
  if (typeof state !== 'object' || state === null) return null;
  // `includes` no convierte: solo una de las pestañas (textos) de la pantalla
  const pestana = state.pestana;
  return pestanas.includes(pestana) ? pestana : null;
};
