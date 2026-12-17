import { esAndroid } from './tiendaDeApple';

/**
 * La ficha de la app en Google Play. Vacía hasta que la app esté publicada
 * (15 dic 2026: aún no): con ella vacía, no se ofrece. Al publicarla, su
 * dirección aquí y nada más.
 */
export const URL_DE_GOOGLE_PLAY = null;

/** Si este navegador es Android. */
export const enAndroidAhora = () =>
  esAndroid(
    globalThis.navigator?.userAgent,
    globalThis.navigator?.userAgentData?.platform,
  );

/**
 * Si se ofrece Google Play: en Android y con la app publicada.
 * @param {string|null} [url]
 * @param {boolean} [enAndroid]
 * @returns {boolean}
 */
export const seOfreceGooglePlay = (
  url = URL_DE_GOOGLE_PLAY,
  enAndroid = enAndroidAhora(),
) => Boolean(url && enAndroid);
