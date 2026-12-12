// La «y» del final cuando no hay `Intl.ListFormat` o el idioma no se lee
const Y_DEL_IDIOMA = { es: ' y ', en: ' and ' };

/**
 * Nombres unidos como en el idioma: «Juan P. y Luis G.». Solo los que son
 * texto con algo dentro. Si `Intl.ListFormat` no existe o lanza (un idioma mal
 * escrito, «es_ES»), comas y la «y» de su idioma; si no se sabe, solo comas.
 *
 * @param {unknown[]|null|undefined} nombres
 * @param {string} idioma
 * @returns {string}
 */
export const listaEnElIdioma = (nombres, idioma) => {
  const limpios = (nombres ?? []).filter(
    (n) => typeof n === 'string' && n.trim() !== '',
  );
  try {
    return new Intl.ListFormat(idioma, { type: 'conjunction' }).format(limpios);
  } catch {
    const y = Y_DEL_IDIOMA[String(idioma).slice(0, 2)];
    if (!y || limpios.length < 2) return limpios.join(', ');
    return `${limpios.slice(0, -1).join(', ')}${y}${limpios.at(-1)}`;
  }
};
