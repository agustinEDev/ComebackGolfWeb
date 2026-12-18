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

// La clasificación de un torneo: `/competitions/<id>/leaderboard`, nada más
const CLASIFICACION_DE_UN_TORNEO = /^\/competitions\/[^/]+\/leaderboard$/;

/**
 * El `state` con que «Ver en Comeback Golf» abre lo compartido: en una partida rápida,
 * su pestaña; en la clasificación de un torneo, `from: 'detail'`, para que volver lleve
 * a su ficha (sin él, la de una Ryder volvía a la agenda). En lo demás, ninguno.
 *
 * @param {{tipo?: string, alcance?: string, rutaParaAbrir?: string|null}|null|undefined} ficha
 * @returns {{pestana: string}|{from: 'detail'}|undefined}
 */
export const estadoParaAbrirLoCompartido = (ficha) => {
  const pestana = pestanaDeLoCompartido(ficha);
  if (pestana) return { pestana };
  if (CLASIFICACION_DE_UN_TORNEO.test(ficha?.rutaParaAbrir ?? ''))
    return { from: 'detail' };
  return undefined;
};
