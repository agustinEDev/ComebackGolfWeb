import { matchRoutes } from 'react-router';
import { esRutaDesconocida } from './rutasDeLaAplicacion';
import { VUELTA_DE_APPLE, VUELTA_DE_APPLE_EN_LA_APP } from './rutasDeApple';

/**
 * Las rutas que se pueden ver sin sesion.
 *
 * Vive aqui porque la lista estaba DUPLICADA: una copia en `App.jsx` y otra a
 * mano dentro del interceptor de refresco, que ya iba dos entradas por detras
 * —le faltaban `/auth/google/callback` y `/start`—. Cada entrada que se olvida
 * en esa copia significa que, en esa pagina, un `401` esperable dispara el
 * refresco, falla, y echa al usuario a `/login` diciendo que su sesion expiro.
 */
const RUTAS_PUBLICAS = [
  '/',
  // La aplicacion instalada arranca aqui (FE #465), normalmente SIN sesion
  '/start',
  '/login',
  '/register',
  '/verify-email',
  '/forgot-password',
  '/reset-password',
  '/pricing',
  '/contact',
  '/terms',
  '/privacy',
  '/cookies',
  '/legal',
  // Eliminar la cuenta: la dirección que pide Google Play, también sin sesión
  '/delete-account',
  // La página de instalar: la dirección del mensaje de WhatsApp y del cartel
  '/app',
  '/auth/google/callback',
  '/auth/google/app-callback',
  VUELTA_DE_APPLE,
  VUELTA_DE_APPLE_EN_LA_APP,
];

/** La clasificacion compartida de una competicion. */
const CLASIFICACION_COMPARTIDA = /^\/competitions\/[^/]+\/leaderboard$/;

/** La página de un enlace de invitación por WhatsApp (ADR-066 del backend): se abre
 *  sin sesión, y con ella entra directo. Un solo tramo tras `/i/`. */
const PAGINA_DE_UN_ENLACE = [{ path: '/i/:token' }];

/** La página de un compartido por WhatsApp (ADR-069 del backend): pública, y con
 *  sesión da además «Ver en Comeback Golf». Un solo tramo tras `/c/`. */
const PAGINA_DE_UN_COMPARTIDO = [{ path: '/c/:token' }];

/** Las publicas que llevan algo variable dentro. Anclados a proposito: con una
 *  subcadena, `/admin/leaderboard` o `/competitions/1/leaderboard/print` habrian
 *  pasado por publicas siendo privadas. */
const PATRONES_PUBLICOS = [
  // Con `[^/]*` y no `[^/]+`: `/reset-password/` a secas —el correo trunco el
  // enlace, o alguien recorto la URL— era publica con el `startsWith` anterior y
  // dejaba de serlo al anclar
  /^\/reset-password(\/[^/]*)?$/,
  CLASIFICACION_COMPARTIDA,
];

/** Quita la barra final, que llega sola desde enlaces copiados y correos:
 *  `/start/` no es otra pantalla que `/start`, pero sin esto no coincidia con
 *  ninguna lista y la pantalla de entrada pasaba por privada. La raiz se
 *  conserva tal cual. */
const normalizar = (ruta) =>
  ruta.length > 1 ? ruta.replace(/\/+$/, '') || '/' : ruta;

/** La misma normalización para quien compare rutas a mano. */
export const normalizaLaRuta = normalizar;

/**
 * Donde se puede estar con los Términos pendientes (F3, F4). UNA lista para los
 * dos que deciden: el guardia de rutas, que deja pasar, y la redirección tras
 * un 403, que no salta. Dos copias acababan rebotando en bucle en cuanto una se
 * quedaba atrás.
 *
 * - la pantalla de aceptarlos;
 * - completar el perfil, por la que pasa el usuario nuevo de Google y donde ya
 *   los acepta (de allí a la otra serían dos pantallas de aceptación seguidas);
 * - la gestión de dispositivos, para cerrar una sesión robada sin aceptar nada
 *   antes (el backend la exime del 403).
 */
export const RUTAS_CON_TERMINOS_PENDIENTES = Object.freeze([
  '/accept-terms',
  '/auth/complete-profile',
  '/profile/devices',
]);

/** Si en esta ruta se puede estar con los Términos pendientes; con o sin barra final. */
export const sePuedeEstarConTerminosPendientes = (ruta) =>
  RUTAS_CON_TERMINOS_PENDIENTES.includes(normalizar(ruta));

/** Si es la clasificacion compartida de una competicion; con o sin barra final. */
export const esLaClasificacionCompartida = (ruta) =>
  CLASIFICACION_COMPARTIDA.test(normalizar(ruta));

/** Si es la página de un enlace de invitación; con o sin barra final. */
export const esLaPaginaDeUnEnlace = (ruta) =>
  tokenDeLaPaginaDeUnEnlace(ruta) !== null;

/** El token de la página de un enlace de invitación, o null si no lo es. */
// Con el emparejador del router: `/I/<t>`, `/%69/<t>` o `/i/<t>/` son la misma
// página para él (sin distinguir mayúsculas, decodificada), y aquí también
export function tokenDeLaPaginaDeUnEnlace(ruta) {
  return (
    matchRoutes(PAGINA_DE_UN_ENLACE, ruta ?? '')?.[0]?.params.token ?? null
  );
}

/** Si es la página de un compartido; con el emparejador del router, como la de un enlace. */
export const esLaPaginaDeUnCompartido = (ruta) =>
  Boolean(matchRoutes(PAGINA_DE_UN_COMPARTIDO, ruta ?? '')?.[0]?.params.token);

/**
 * Si la página lleva su token en la barra y lo necesita ahí (no se quita): la de un
 * enlace de invitación y la de un compartido. Replay no graba en ellas.
 */
export const llevaSuTokenEnLaBarra = (ruta) =>
  esLaPaginaDeUnEnlace(ruta) || esLaPaginaDeUnCompartido(ruta);

/** Si una ruta concreta es publica. */
export const esRutaPublica = (ruta) => {
  const limpia = normalizar(ruta);
  return (
    RUTAS_PUBLICAS.includes(limpia) ||
    PATRONES_PUBLICOS.some((p) => p.test(limpia)) ||
    llevaSuTokenEnLaBarra(ruta)
  );
};

/**
 * Si en esta ruta hay que AHORRARSE el refresco del token ante un 401.
 *
 * No basta con que la ruta sea publica: la clasificacion compartida tambien lo
 * es y ahi un usuario CON sesion, con su access de 15 minutos caducado, debe
 * refrescar — si no, la pantalla se pinta como si estuviera desconectado, con la
 * cabecera de visitante. La pregunta correcta es si hay sesion guardada: sin
 * ella, un 401 es lo esperable y forzar la salida a `/login` es un error.
 */
/** Donde alguien puede estar escribiendo sus credenciales, mas la portada.
 *  `/start` esta aqui porque es la pantalla donde se aterriza con un `user`
 *  rancio al abrir la app, y desde ella se entra. `/` estaba en la lista
 *  original y se perdio al reescribir esto: ser echado de la portada publica es
 *  peor que el bucle que la exencion evita. */
const PANTALLAS_DE_ACCESO = [
  '/',
  '/start',
  '/login',
  '/register',
  '/forgot-password',
];

export const sinSesionEnRutaPublica = (ruta, hayUsuarioGuardado) => {
  // Una dirección que no existe, como la clasificación compartida: el visitante
  // ve «no existe» y no «tu sesión expiró»; con sesión se refresca, que la
  // página le ofrece volver al panel y la barra inferior (FE #544)
  if (esRutaDesconocida(ruta)) return !hayUsuarioGuardado;
  if (!esRutaPublica(ruta)) return false;
  const limpia = normalizar(ruta);

  // En las pantallas de acceso, SIEMPRE. `user` sobrevive en el almacen a que la
  // sesion muera de verdad —solo se borra al salir a proposito—, asi que quien
  // vuelve dias despues llevaria un `user` rancio: el 401 dispararia el refresco,
  // fallaria, y le echaria a `/login` con «tu sesion expiro» borrando lo que
  // estuviera escribiendo. Es el bucle que estas pantallas ya evitaban.
  if (
    PANTALLAS_DE_ACCESO.includes(limpia) ||
    limpia.startsWith('/reset-password')
  )
    return true;

  // En el resto —la portada, una clasificacion compartida— depende: con sesion
  // hay que refrescar, o la pantalla se pinta como si estuviera desconectado.
  return !hayUsuarioGuardado;
};

/**
 * Las páginas que ya ofrecen sus tiendas: lo compartido por WhatsApp (`/c/`, sus
 * botones) y el enlace de invitación (`/i/`, el banner de Safari y Google Play).
 * Allí el aviso de abajo de la App Store o de Google Play sobraría (iPhone de
 * Agustín, 17 dic 2026).
 */
export const ofreceSusTiendas = (ruta) =>
  Boolean(
    matchRoutes(PAGINA_DE_UN_COMPARTIDO, ruta) ||
    matchRoutes(PAGINA_DE_UN_ENLACE, ruta),
  );

/**
 * Por donde se ENTRA a la aplicacion. Ofrecer «instala la aplicacion» aqui no
 * tiene sentido: en la portada porque tiene su propio boton, en el arranque
 * porque quien lo ve ya la tiene instalada, y en `/app` porque la página
 * entera es ese aviso.
 */
export const esPuertaDeEntrada = (ruta) =>
  ['/', '/start', '/app'].includes(normalizar(ruta));
