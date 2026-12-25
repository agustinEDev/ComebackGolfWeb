import { PAQUETE_DE_LA_APP } from './appDeLasTiendas';
import { esAndroid } from './tiendaDeApple';

/**
 * La ficha de la app en Google Play, publicada el 24 dic 2026. Sin país ni
 * idioma en la dirección: Google abre la ficha en los de quien la pulsa.
 */
export const URL_DE_GOOGLE_PLAY = `https://play.google.com/store/apps/details?id=${PAQUETE_DE_LA_APP}`;

/** Si este navegador es Android. */
export const enAndroidAhora = () =>
  esAndroid(
    globalThis.navigator?.userAgent,
    globalThis.navigator?.userAgentData?.platform,
  );

/**
 * Si se ofrece Google Play como LA tienda de este dispositivo: en Android. Es
 * lo que miran el aviso de abajo y las páginas de un enlace (`/c/`, `/i/`). Sin
 * ficha no se ofrece (solo en las pruebas: la app está publicada).
 * @param {string|null} [url]
 * @param {boolean} [enAndroid]
 * @returns {boolean}
 */
export const seOfreceGooglePlay = (
  url = URL_DE_GOOGLE_PLAY,
  enAndroid = enAndroidAhora(),
) => Boolean(url && enAndroid);

/**
 * Si se enseña Google Play en la portada: en Android y en el ordenador (quien
 * tiene un Android la descubre ahí), como la App Store en el suyo. En iPhone y
 * iPad no, que no pueden instalarla; dentro de la app de la tienda tampoco,
 * que ya la tiene.
 * @param {boolean} enLaApp
 * @param {boolean} enIOS
 * @returns {boolean}
 */
export const seEnsenaGooglePlay = (enLaApp, enIOS) => !enLaApp && !enIOS;

/**
 * La insignia oficial de Google en el idioma de la web (la española o, como el
 * resto de la web con un idioma sin traducción, la inglesa). Una sola tinta:
 * Google da la misma, negra con su borde, para fondos claros y oscuros.
 *
 * @param {string} idioma
 */
export function insigniaDeGooglePlay(idioma) {
  const sufijo = idioma?.startsWith('es') ? 'es' : 'en';
  return `/images/tiendas/google-play-${sufijo}.png`;
}
