import { esUnTokenDeCompartido } from '../domain/value_objects/CompartidoToken';
import { esUnTokenDeEnlace } from '../domain/value_objects/InviteLinkToken';
import { PAQUETE_DE_LA_APP } from './appDeLasTiendas';

/**
 * «Abrir en la app» en las páginas de lo compartido (`/c/`) y de las invitaciones
 * (`/i/`), fuera de la app de las tiendas (app 1.3).
 *
 * En el iPhone, un enlace de www a www se queda en Safari: iOS solo abre la app
 * (Universal Link) desde OTRO dominio. Por eso el botón lleva a la misma página en
 * `app.comebackgolf.com`, que declara las mismas rutas en su AASA; sin la app, ese
 * host manda a la App Store (`cloudflare/open-in-app-worker`).
 *
 * En Android, Chrome tampoco salta a la app dentro del mismo dominio: un `intent:`
 * de esa página de www dirigido SOLO a nuestro paquete (el mismo patrón que la
 * vuelta de Google, `enlaceDeVueltaALaApp`), que si no la abre vuelve a esta
 * página (`S.browser_fallback_url`). Solo se ofrece si Chrome confirma que está
 * instalada (`laAppEstaInstalada`).
 *
 * Siempre el sitio de producción: la app solo conoce ese. Y solo con un token que
 * tenga la forma del de su página: nada que no lo sea acaba en el enlace.
 */

const PARA_ABRIR_EN_EL_IPHONE = 'https://app.comebackgolf.com';
const SITIO = 'www.comebackgolf.com';

const FORMA_SEGUN_EL_TIPO = {
  c: esUnTokenDeCompartido,
  i: esUnTokenDeEnlace,
};

/**
 * @param {'c'|'i'} tipo La página: lo compartido o una invitación
 * @param {unknown} token
 * @param {'ios'|'android'|null} plataforma
 * @returns {string|null}
 */
export const enlaceParaAbrirEnLaApp = (tipo, token, plataforma) => {
  if (!Object.hasOwn(FORMA_SEGUN_EL_TIPO, tipo)) return null;
  if (!FORMA_SEGUN_EL_TIPO[tipo](token)) return null;
  const ruta = `/${tipo}/${token}`;
  if (plataforma === 'ios') return `${PARA_ABRIR_EN_EL_IPHONE}${ruta}`;
  // Si Chrome no puede abrir la app, se queda en esta misma página
  const vuelta = encodeURIComponent(`https://${SITIO}${ruta}`);
  if (plataforma === 'android')
    return `intent://${SITIO}${ruta}#Intent;scheme=https;package=${PAQUETE_DE_LA_APP};S.browser_fallback_url=${vuelta};end`;
  return null;
};

/**
 * Si la app de Android está instalada, según Chrome (`getInstalledRelatedApps`:
 * el `related_applications` del manifiesto, que la app confirma con sus
 * `asset_statements`). Sin la API, o si falla, no.
 *
 * @param {Navigator} [nav]
 * @returns {Promise<boolean>}
 */
export const laAppEstaInstalada = async (nav = globalThis.navigator) => {
  try {
    if (typeof nav?.getInstalledRelatedApps !== 'function') return false;
    const apps = await nav.getInstalledRelatedApps();
    return (
      Array.isArray(apps) &&
      apps.some(
        (app) => app?.platform === 'play' && app?.id === PAQUETE_DE_LA_APP,
      )
    );
  } catch {
    return false;
  }
};
