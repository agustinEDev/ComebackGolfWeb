/**
 * Lo que la web sabe de la app de las tiendas (ComebackGolfApp, Capacitor), en un
 * solo sitio. Sin imports: lo lee también `vite.config.js` (el manifiesto).
 */

/** El identificador de la app de Android (capacitor.config.json de ComebackGolfApp) */
export const PAQUETE_DE_LA_APP = 'com.comebackgolf.app';

/**
 * Las apps «relacionadas» del manifiesto de la web: solo la de Android, para que
 * Chrome conteste `getInstalledRelatedApps` (la app lo confirma con sus
 * `asset_statements`, desde la 1.3).
 */
export const APPS_RELACIONADAS = Object.freeze([
  Object.freeze({ platform: 'play', id: PAQUETE_DE_LA_APP }),
]);

/**
 * Los interruptores de «Abrir en la app» (ADR-021). DECISIÓN (17 dic 2026):
 * apagados hasta que la app 1.3 esté publicada. El orden: AASA de www y Worker
 * de app.comebackgolf.com desplegados → el CDN de Apple sirve los dos dominios →
 * app 1.3 aprobada → encender aquí, en una release de la web. Android, además, cuando la 1.3 (con sus App Links) esté en Google Play.
 */
export const ABRIR_EN_LA_APP = Object.freeze({ ios: false, android: false });
