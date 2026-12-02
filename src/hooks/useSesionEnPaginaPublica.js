import { useContext, useEffect, useState, useSyncExternalStore } from 'react';
import AuthContext from '../contexts/AuthContext.jsx';
import {
  hayUnaConsultaEnVuelo,
  loQueHaySobreLaSesion,
  suscribeALaSesion,
} from '../services/sesionCompartida';
import {
  ESTADO_DE_LA_SESION,
  estadoDeLaSesion,
} from '../services/sesionEnPaginaPublica';
import { clearUserContext } from '../utils/sentryHelpers';

/** Si el dispositivo guarda un usuario. `localStorage` puede lanzar (Safari
 *  bloqueando cookies, un WebView incrustado): entonces, como si no. */
const hayUsuarioGuardado = () => {
  try {
    return Boolean(globalThis.localStorage.getItem('user'));
  } catch {
    return false;
  }
};

/**
 * La pregunta de ESTA carga de página, con su respuesta (revisión de la PR
 * #121). Sin esto, con un `user` rancio guardado y la sesión muerta, cada
 * página pública que se abría volvía a preguntar: la respuesta negativa no se
 * anota en ningún sitio (no se toca lo guardado: quitarlo es cosa de quien
 * sale). Vive en el módulo, que dura lo que dura la carga.
 * @type {Promise<string>|null}
 */
let laPreguntaDeEstaCarga = null;

/** Solo para las pruebas: olvida la pregunta de esta carga. */
export const olvidaLaPreguntaDeEstaCarga = () => {
  laPreguntaDeEstaCarga = null;
};

/**
 * El usuario de la sesión, para elegir la cabecera de una página pública (los
 * textos legales, precios, contacto, la portada): con sesión, la de la
 * aplicación; sin ella, la pública con «Registrarse» y «Entrar» (2 dic 2026).
 *
 * Lee de `sesionCompartida`, la misma que `useAuth`: quien llega desde dentro de
 * la aplicación ya la tiene resuelta y ve su cabecera desde el primer pintado.
 *
 * Lo que NO hace, a propósito, es preguntar con `useAuth`: va por el
 * interceptor, y en estas rutas, con un `user` rancio guardado, un refresco que
 * el servidor rechaza cierra la sesión y echa a `/login` con «tu sesión
 * expiró» a quien solo estaba leyendo la política de privacidad (lo documenta
 * `services/sesionEnPaginaPublica`). Se pregunta con esa misma pieza, sin
 * interceptor, que si la sesión está viva la anota para todos.
 *
 * Y solo si hay algo guardado, como en las pantallas de acceso: el visitante
 * anónimo, el caso común, no toca la red. El `user` guardado decide si se
 * PREGUNTA, nunca si hay sesión: sobrevive a las cookies. Una vez por carga:
 * si ya hay una consulta de la sesión en camino, se espera a ella; si esta
 * carga ya preguntó, vale lo que se contestó.
 *
 * Con el dispositivo revocado se limpia como «Volver» de los textos legales
 * (`VolverDeLoLegal`): lo de la cuenta y el contexto de Sentry, sin la salida a
 * `/login` del cierre por revocación. Con la sesión solo caducada, nada.
 *
 * Mientras no se sabe, `null`: la cabecera de siempre, la pública, como hacen
 * «Eliminar mi cuenta» y la clasificación compartida.
 *
 * @param {object} [opciones]
 * @param {boolean} [opciones.preguntar=true] - `false` donde la página ya
 *   pregunta por su cuenta (la portada en la app, con
 *   `useRedirectIfAuthenticated`): no se repite la petición.
 * @returns {object|null} El usuario, o `null` si no hay sesión o aún no se sabe
 */
export const useSesionEnPaginaPublica = ({ preguntar = true } = {}) => {
  const estado = useSyncExternalStore(suscribeALaSesion, loQueHaySobreLaSesion);
  // Opcional: fuera del proveedor (pruebas de una página suelta) no hay nada
  // que limpiar
  const clearAuth = useContext(AuthContext)?.clearAuth;
  // Se decide al montar: lo que pase después lo cuenta la sesión compartida
  const [hayQuePreguntar] = useState(() => preguntar && hayUsuarioGuardado());

  useEffect(() => {
    if (!hayQuePreguntar || loQueHaySobreLaSesion().resuelta) return;
    // La consulta compartida ya va a contestar, y la suscripción repinta
    if (hayUnaConsultaEnVuelo()) return;
    if (laPreguntaDeEstaCarga) return;

    // Con sesión, la anota y la suscripción de arriba repinta
    laPreguntaDeEstaCarga = estadoDeLaSesion()
      .then((respuesta) => {
        if (respuesta === ESTADO_DE_LA_SESION.REVOCADA) {
          clearAuth?.();
          clearUserContext();
        }
        return respuesta;
      })
      .catch(() => ESTADO_DE_LA_SESION.NO_SABIDA);
  }, [hayQuePreguntar, clearAuth]);

  return estado.user ?? null;
};
