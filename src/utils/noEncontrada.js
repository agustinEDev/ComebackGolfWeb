/**
 * Si un error de la API es un 404: lo que no existe, o (un torneo privado en
 * el que no se está, API 12 dic 2026) lo que ya no se puede ver.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
export const esNoEncontrada = (error) =>
  (error?.status ?? error?.response?.status) === 404;
