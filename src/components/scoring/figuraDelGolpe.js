/**
 * Qué figura le toca a un golpe según el par del hoyo. Un solo sitio para la
 * figura que se dibuja (`GolfFigure`) y para la leyenda de la tarjeta, que solo
 * enseña las que aparecen en ella.
 */
export const Figura = Object.freeze({
  EAGLE: 'eagle',
  BIRDIE: 'birdie',
  PAR: 'par',
  BOGEY: 'bogey',
  DOBLE_BOGEY: 'doubleBogey',
});

/**
 * @param {number | null | undefined} golpes
 * @param {number | null | undefined} par
 * @returns {string | null} la figura, o `null` sin golpe o sin par
 */
export const figuraDelGolpe = (golpes, par) => {
  if (golpes == null || par == null) return null;
  const diferencia = golpes - par;
  if (diferencia <= -2) return Figura.EAGLE;
  if (diferencia === -1) return Figura.BIRDIE;
  if (diferencia === 0) return Figura.PAR;
  if (diferencia === 1) return Figura.BOGEY;
  return Figura.DOBLE_BOGEY;
};
