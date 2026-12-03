/**
 * Las dos páginas de vuelta de Apple (ADR-016): la de la web y la de la app de
 * Android (su App Link). En su propio fichero, sin dependencias: las listas de
 * rutas del arranque las usan, y no deben arrastrar el resto de `appleSignIn`.
 * `App.jsx` las escribe tal cual en sus `<Route>`: un test compara esas rutas
 * con la lista (`rutasDeLaAplicacion.test.js`) y lee solo `path="..."`.
 */
export const VUELTA_DE_APPLE = '/auth/apple/callback';
export const VUELTA_DE_APPLE_EN_LA_APP = '/auth/apple/app-callback';
