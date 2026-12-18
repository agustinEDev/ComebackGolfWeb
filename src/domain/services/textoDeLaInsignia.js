/**
 * El número del botón de Actividad. Aparte de `lineaDeActividad`: lo pintan la
 * barra de abajo y la cabecera, que van en el arranque, y con él venía la línea
 * entera, que solo usa la pantalla de Actividad (presupuesto del arranque, #374).
 */

// El backend cuenta con tope de 99, que va tal cual al icono de la
// aplicación; el botón no pinta más de una cifra
const TOPE_DE_LA_INSIGNIA = 9;

/**
 * El texto del número del botón de Actividad: nada a 0, «1»…«9» y «9+».
 *
 * @param {number} n
 * @returns {string}
 */
export const textoDeLaInsignia = (n) => {
  if (!Number.isFinite(n) || n <= 0) return '';
  return n > TOPE_DE_LA_INSIGNIA ? `${TOPE_DE_LA_INSIGNIA}+` : String(n);
};
