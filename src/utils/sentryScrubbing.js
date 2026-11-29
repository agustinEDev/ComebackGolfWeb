/**
 * Los ganchos de Sentry que tapan los secretos de las URLs (FE #385), en un
 * solo sitio para las dos inicializaciones: `main.jsx` e
 * `src/sentry.ts`.
 *
 * En vez de una lista de claves donde mirar, se pasa `scrubUrl` por todo el
 * texto de lo que sale. La lista se quedaba corta cada vez que Sentry cambiaba
 * de forma: el 30 sep 2026 se escapaban `url.path`, las migas de navegacion
 * (`from`/`to`), el `Referer` y la lista `urls` de Replay. `scrubUrl` solo
 * cambia lo que reconoce como secreto, asi que recorrerlo todo es seguro.
 *
 * Sin dependencias pesadas a proposito: lo usa codigo del primer chunk.
 */
import { scrubUrl } from './scrubUrl';
import { tachaElCuerpo } from './tachaElCuerpo';

/**
 * Replay solo pasa a `beforeAddRecordingEvent` sus eventos «custom» (migas,
 * navegaciones): el meta, con el href de la pagina, no pasa nunca. Por eso el
 * secreto se quita de la barra en cuanto la pagina lo lee
 * (utils/stripSecretsFromAddressBar.js).
 */
const RECORDING_CUSTOM = 5;

/**
 * Claves en las que no se entra:
 * - `sdkProcessingMetadata`: el estado interno del SDK (las Scope, y con ellas
 *   el cliente, Replay y todas las migas). Recorrerlo en cada transaccion era
 *   medio SDK en el hilo principal, y no sale en el evento;
 * - `arguments`: los objetos que la app paso a `console.*`, los suyos, no una
 *   copia. Esas migas no salen (`beforeBreadcrumb`), pero no se tocan nunca.
 */
const SKIP_KEYS = new Set(['sdkProcessingMetadata', 'arguments']);

/** Solo objetos simples y listas: lo que Sentry manda. Una clase es de alguien. */
const isPlain = (value) => {
  if (Array.isArray(value)) return true;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

/**
 * Tapa, en su sitio, los secretos de todo el texto de un valor.
 *
 * @param {unknown} value Texto, objeto simple o lista; lo demas pasa tal cual
 * @param {WeakSet<object>} [visto] Para no dar vueltas en un objeto circular
 * @returns {unknown} El texto tapado, o el mismo objeto tapado en su sitio
 */
export const scrubDeep = (value, visto = new WeakSet()) => {
  if (typeof value === 'string') return scrubUrl(value);
  if (
    !value ||
    typeof value !== 'object' ||
    visto.has(value) ||
    !isPlain(value)
  )
    return value;
  visto.add(value);

  for (const key of Object.keys(value)) {
    if (SKIP_KEYS.has(key)) continue;
    try {
      const actual = value[key];
      const tapado = scrubDeep(actual, visto);
      if (tapado !== actual) value[key] = tapado;
    } catch {
      // Un getter que lanza o un objeto congelado: se sigue con lo demas antes
      // que perder el evento entero
    }
  }
  return value;
};

const scrubAll = (item) => scrubDeep(item);

/**
 * Un evento: los secretos de las URLs en todo su texto y, además, el cuerpo de la
 * petición sin contraseñas ni tokens (fase 3). Por aquí pasan todos los eventos en el
 * navegador (el procesador que registra main.jsx).
 */
const scrubEvent = (event) => {
  scrubDeep(event);
  if (event?.request && event.request.data !== undefined) {
    event.request.data = tachaElCuerpo(event.request.data);
  }
  return event;
};

/**
 * Las migas de consola no salen hacia Sentry, en ningún entorno (25 oct 2026).
 * La app escribe en la consola datos personales y mensajes de la API, y el
 * filtro de `src/sentry.ts` que las quitaba en producción no se
 * registraba nunca: la inicialización que cuenta es la de `main.jsx`, que usa
 * este gancho. Lo que haga falta para depurar se manda a propósito con
 * `captureError`. Las demás migas (navegación, clics, red) salen tapadas.
 */
const scrubBreadcrumb = (breadcrumb) => {
  if (breadcrumb?.category === 'console') return null;
  return scrubDeep(breadcrumb);
};

/**
 * Las sesiones de Sentry, sin quién juega (auditoría v2, 29 nov 2026, decidido por
 * Agustín). Sale una en cada visita, con o sin errores, y por defecto lleva el id de
 * la cuenta (`did`, de `setUser`) y el navegador. La política solo cuenta Sentry para
 * los errores: se quitan, y el % de sesiones sin errores se sigue midiendo. Se cambia
 * la sesión tal cual porque es el objeto que Sentry mete en el envío.
 */
const sesionSinQuienJuega = (session) => {
  if (!session) return;
  delete session.did;
  delete session.userAgent;
  if (session.attrs) delete session.attrs.user_agent;
};

export const sentryScrubbing = {
  beforeBreadcrumb: scrubBreadcrumb,
  beforeSend: scrubEvent,
  beforeSendTransaction: scrubAll,
  beforeSendSpan: scrubAll,
  beforeSendSession: sesionSinQuienJuega,
  // El evento de Replay no pasa por beforeSend: se registra con
  // `addEventProcessor`, que corre tambien despues de HttpContext (el Referer)
  eventProcessor: scrubEvent,
  // La grabacion guarda sus propias URLs (migas de clic, navegaciones). Aqui
  // solo llegan los eventos «custom»; se comprueba igual para no recorrer
  // nunca una foto del DOM, que puede ser enorme
  beforeAddRecordingEvent(event) {
    if (event?.type === RECORDING_CUSTOM) scrubDeep(event.data);
    return event;
  },
};
