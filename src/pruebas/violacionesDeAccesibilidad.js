import axe from 'axe-core';

/**
 * Lo que axe encuentra mal en lo pintado, en una línea por regla: así un fallo
 * dice qué regla y en qué elementos, sin abrir el informe entero.
 *
 * Fuera dos reglas que en jsdom no se pueden medir o no aplican:
 * - `color-contrast`: jsdom no calcula colores ni capas; el contraste se mira
 *   en el navegador (auditoría, axe en PRO a 360 px y en los dos temas).
 * - `region`: los tests montan la pantalla sin la cabecera ni el pie de verdad,
 *   así que el contenido queda fuera de los puntos de referencia de la página.
 *
 * @param {Element} [contenedor] Dónde mirar; por defecto, todo el documento
 * @returns {Promise<string[]>} una línea por regla incumplida; vacío si nada
 */
export const violacionesDeAccesibilidad = async (
  contenedor = document.body,
) => {
  const { violations } = await axe.run(contenedor, {
    resultTypes: ['violations'],
    rules: {
      'color-contrast': { enabled: false },
      region: { enabled: false },
    },
  });
  return violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
  );
};
