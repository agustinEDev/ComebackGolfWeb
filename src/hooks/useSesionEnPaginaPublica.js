import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  loQueHaySobreLaSesion,
  suscribeALaSesion,
} from '../services/sesionCompartida';
import { estadoDeLaSesion } from '../services/sesionEnPaginaPublica';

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
 * PREGUNTA, nunca si hay sesión: sobrevive a las cookies.
 *
 * Mientras no se sabe, `null`: la cabecera de siempre, la pública, como hacen
 * «Eliminar mi cuenta» y la clasificación compartida.
 *
 * @param {object} [opciones]
 * @param {boolean} [opciones.preguntar=true] - `false` donde la página ya
 *   pregunta por su cuenta (la portada, con `useRedirectIfAuthenticated`, que
 *   también la anota): no se repite la petición.
 * @returns {object|null} El usuario, o `null` si no hay sesión o aún no se sabe
 */
export const useSesionEnPaginaPublica = ({ preguntar = true } = {}) => {
  const estado = useSyncExternalStore(suscribeALaSesion, loQueHaySobreLaSesion);
  // Se decide al montar: lo que pase después lo cuenta la sesión compartida
  const [hayQuePreguntar] = useState(() => preguntar && hayUsuarioGuardado());

  useEffect(() => {
    if (!hayQuePreguntar || loQueHaySobreLaSesion().resuelta) return;
    // Con sesión, la anota y la suscripción de arriba repinta; sin ella no
    // toca nada: quitar lo guardado es cosa de quien sale, no de una cabecera
    estadoDeLaSesion().catch(() => {});
  }, [hayQuePreguntar]);

  return estado.user ?? null;
};
