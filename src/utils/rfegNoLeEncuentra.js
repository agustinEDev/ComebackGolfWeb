/**
 * Si el fallo de «Actualizar desde RFEG» es que la federación no le encuentra
 * (23 dic 2026): un 404 que contesta NUESTRA API. Un 404 de otro sitio (un
 * proxy, la ruta que no está durante un despliegue) es un fallo de verdad, y
 * abrir «¿Eres tú?» gastaría una consulta a la RFEG para nada.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
export const esQueNoLeEncuentra = (error) =>
  /** @type {{status?: number, deLaApi?: boolean}|null|undefined} */ (error)
    ?.status === 404 &&
  /** @type {{deLaApi?: boolean}} */ (error).deLaApi === true;
