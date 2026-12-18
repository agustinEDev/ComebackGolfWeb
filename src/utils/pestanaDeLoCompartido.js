/**
 * La pestaña con que «Ver en Comeback Golf» (`/c/`) abre la pantalla de lo compartido:
 * la clasificación o la tarjeta de una partida rápida. La API da la pantalla
 * (`rutaParaAbrir`), y la pestaña va en el `state` de la navegación; cada pantalla la
 * acepta solo si es suya. En lo demás (estadísticas, torneos), ninguna: la pantalla
 * abre como siempre.
 */

const DE_LA_RAPIDA = Object.freeze({
  STANDINGS: 'classification',
  SCORECARD: 'scorecard',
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
  const pestana = state?.pestana;
  return typeof pestana === 'string' && pestanas.includes(pestana)
    ? pestana
    : null;
};
