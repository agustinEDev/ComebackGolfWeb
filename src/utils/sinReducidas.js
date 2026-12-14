/**
 * La lista de competiciones sin las tarjetas reducidas (API, 12 dic 2026): un
 * privado en el que solo se tiene una solicitud no es aún «mío» (ni cuenta
 * como torneo, ni hace a nadie organizador).
 *
 * @param {Array<{limited?: boolean}>|null|undefined} lista
 * @returns {Array}
 */
export const sinReducidas = (lista) =>
  (Array.isArray(lista) ? lista : []).filter((c) => c?.limited !== true);
