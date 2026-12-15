/**
 * La app en la App Store, para la insignia de la landing.
 *
 * Sin país en la dirección: Apple abre la ficha en la tienda de quien la pulsa.
 */
export const ENLACE_DE_LA_APP_STORE =
  'https://apps.apple.com/app/comeback-golf/id6842559469';

/**
 * Si es Android: por el agente o por `userAgentData` (la «versión de
 * escritorio» quita «Android» del agente, pero no de ahí).
 *
 * @param {string|undefined} agente
 * @param {string|undefined} plataforma
 */
export const esAndroid = (agente, plataforma) =>
  /android/i.test(agente ?? '') || plataforma === 'Android';

/**
 * Si se ofrece la App Store: en iPhone, iPad y el ordenador (quien tiene
 * iPhone la descubre ahí). En Android no, que no puede instalarla, tampoco con
 * la «versión de escritorio», que quita «Android» del agente pero no de
 * `userAgentData`; dentro de la app de la tienda tampoco, que ya la tiene.
 */
export function seOfreceLaAppStore(
  enLaApp,
  agente = navigator.userAgent,
  plataforma = navigator.userAgentData?.platform,
) {
  return !enLaApp && !esAndroid(agente, plataforma);
}

/**
 * La insignia oficial de Apple en el idioma de la web (la española o, como el
 * resto de la web con un idioma sin traducción, la inglesa) y en su tinta: la
 * negra para el tema claro y la blanca para el oscuro.
 *
 * @param {string} idioma
 * @param {'negra'|'blanca'} tinta
 */
export function insigniaDeLaAppStore(idioma, tinta) {
  const sufijo = idioma?.startsWith('es') ? 'es' : 'en';
  return `/images/tiendas/app-store-${tinta}-${sufijo}.svg`;
}
