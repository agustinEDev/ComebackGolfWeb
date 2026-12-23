/**
 * Una ficha de la RFEG que puede ser la del jugador (23 dic 2026): se le enseña
 * para que diga si es la suya. La licencia es lo que la identifica.
 *
 * @typedef {Object} FichaFederativa
 * @property {string} licence - Licencia federativa
 * @property {string} fullName - El nombre tal y como lo guarda la federación
 * @property {string|null} club
 * @property {string|null} federation - Federación territorial
 * @property {number|null} handicap - null si la federación no da uno legible
 */

/**
 * @param {unknown} dato - Una ficha tal y como llega de la API
 * @returns {FichaFederativa|null} null si no trae licencia: no se podría confirmar
 */
export const fichaFederativa = (dato) => {
  if (!dato || typeof dato !== 'object') return null;
  const { licence, full_name, club, federation, handicap } =
    /** @type {Record<string, unknown>} */ (dato);
  if (typeof licence !== 'string' || licence === '') return null;
  return {
    licence,
    fullName: typeof full_name === 'string' ? full_name : '',
    club: typeof club === 'string' && club !== '' ? club : null,
    federation:
      typeof federation === 'string' && federation !== '' ? federation : null,
    handicap: typeof handicap === 'number' ? handicap : null,
  };
};
