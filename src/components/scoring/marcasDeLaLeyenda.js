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
