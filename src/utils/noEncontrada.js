/**
 * Si un error de la API es un 404: lo que no existe, o (un torneo privado en
 * el que no se está, API 12 dic 2026) lo que ya no se puede ver. Solo si lo
 * dice la API (`deLaApi`, como el mapper de los enlaces): el 404 de un proxy o
 * un portal cautivo no ha llegado a preguntar.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
export const esNoEncontrada = (error) =>
  error?.deLaApi === true && (error?.status ?? error?.response?.status) === 404;
