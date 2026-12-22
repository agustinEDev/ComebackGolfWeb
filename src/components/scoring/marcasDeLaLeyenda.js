import { Figura, figuraDelGolpe } from './figuraDelGolpe';

/** Lo que una tarjeta puede llevar y su leyenda explica. */
export const Marca = Object.freeze({
  EAGLE: Figura.EAGLE,
  BIRDIE: Figura.BIRDIE,
  BOGEY: Figura.BOGEY,
  DOBLE_BOGEY: Figura.DOBLE_BOGEY,
  GOLPE_RECIBIDO: 'strokeReceived',
  GOLPE_CEDIDO: 'strokeGiven',
  PAREJA: 'countsForPair',
  DESCUADRE: 'mismatch',
  SIN_VALIDAR: 'pending',
});

// El orden en que se leen, siempre el mismo: las figuras de mejor a peor, los
// golpes de hándicap, la pareja y, al final, lo que solo hay en un torneo
export const ORDEN_DE_LAS_MARCAS = [
  Marca.EAGLE,
  Marca.BIRDIE,
  Marca.BOGEY,
  Marca.DOBLE_BOGEY,
  Marca.GOLPE_RECIBIDO,
  Marca.GOLPE_CEDIDO,
  Marca.PAREJA,
  Marca.DESCUADRE,
  Marca.SIN_VALIDAR,
];

/**
 * Las figuras que aparecen en unos golpes, para la leyenda. El par no es una
 * figura que explicar: va el número solo.
 *
 * @param {Array<{ golpes: number | null, par: number | null }>} hoyos
 * @returns {string[]} sin repetir, en el orden de la leyenda
 */
export const marcasDeLasFiguras = (hoyos) => {
  const figuras = new Set(
    hoyos.map((h) => figuraDelGolpe(h.golpes, h.par)).filter(Boolean),
  );
  figuras.delete(Figura.PAR);
  return ORDEN_DE_LAS_MARCAS.filter((marca) => figuras.has(marca));
};

/**
 * Lo que explica la leyenda de una tarjeta, a partir de sus hoyos ya armados:
 * sus figuras, los golpes de hándicap, la bola de la pareja y, en un torneo, lo
 * que no coincide o está sin validar. Un solo sitio para la partida rápida, la
 * partida de un torneo y el partido de la Ryder (revisión del 22 dic 2026).
 *
 * @param {Array<{
 *   golpes?: number | null, par?: number | null, recibidos?: number,
 *   mejorBola?: boolean, descuadre?: boolean, sinValidar?: boolean,
 * }>} hoyos - `golpes` va a `null` donde no se dibuja figura (la raya, el
 *   hoyo sin anotar, el descuadre)
 * @returns {string[]} valores de `Marca`
 */
export const marcasDeLosHoyos = (hoyos) => [
  ...marcasDeLasFiguras(hoyos),
  ...(hoyos.some((h) => (h.recibidos ?? 0) > 0) ? [Marca.GOLPE_RECIBIDO] : []),
  ...(hoyos.some((h) => (h.recibidos ?? 0) < 0) ? [Marca.GOLPE_CEDIDO] : []),
  ...(hoyos.some((h) => h.mejorBola) ? [Marca.PAREJA] : []),
  ...(hoyos.some((h) => h.descuadre) ? [Marca.DESCUADRE] : []),
  ...(hoyos.some((h) => h.sinValidar) ? [Marca.SIN_VALIDAR] : []),
];
