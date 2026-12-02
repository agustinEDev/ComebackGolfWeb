/**
 * ¿Hay sesión de verdad? Preguntado desde una página pública, a petición.
 *
 * Lo usa «Volver» de los documentos legales cuando no hay página anterior: con
 * sesión al panel, sin ella a la portada (20 oct 2026).
 *
 * Por qué no `consultaLaSesion`: va por `fetchWithTokenRefresh`, y en `/terms`
 * con un `user` rancio guardado el interceptor SÍ refresca; si el refresco da
 * 401, cierra sesión y manda a `/login` con «tu sesión expiró». Es justo lo que
 * no puede pasarle a quien solo quería salir de un documento. Se pregunta sin
 * interceptor, con la misma pieza que `useRedirectIfAuthenticated`
 * (`sondaDeSesion`), que no arrastra ni el logout ni la redirección.
 *
 * Y nada de decidir por el `user` guardado, ni para no preguntar: sobrevive a
 * las cookies, y también puede faltar con la sesión viva (QA del 26 oct, FE
 * #938). Se pregunta siempre; solo se pulsa a petición.
 */

import { reservaLaAnotacion } from './sesionCompartida';
import { preguntaLaSesionSinInterceptor } from './sondaDeSesion';

/** Más allá de esto se da por no sabido: quien pulsa no se queda esperando. */
export const TOPE_DE_LA_COMPROBACION_MS = 5000;

/**
 * - `confirmada`: el backend dice que sí (y queda anotada para el panel).
 * - `muerta`: el backend dice que no, así que el `user` guardado es resto de
 *   una sesión anterior.
 * - `revocada`: también un «no», pero porque se revocó este dispositivo: quien
 *   llama limpia además lo que limpia el cierre por revocación.
 * - `no-sabida`: no se pudo preguntar a tiempo.
 */
export const ESTADO_DE_LA_SESION = Object.freeze({
  CONFIRMADA: 'confirmada',
  MUERTA: 'muerta',
  REVOCADA: 'revocada',
  NO_SABIDA: 'no-sabida',
});

/**
 * @returns {Promise<'confirmada'|'muerta'|'revocada'|'no-sabida'>} Qué hacer con cada uno
 *   lo decide quien llama; en la duda, a la portada.
 */
export const estadoDeLaSesion = async () => {
  // Antes de preguntar: si mientras tanto se cierra la sesión o se entra con
  // otra cuenta, la respuesta ya no vale para nada —ni para anotarla, ni para
  // limpiar por un «revocado» que era de la cuenta de antes— (CodeRabbit, PR
  // #121)
  const reserva = reservaLaAnotacion();
  const corte = new AbortController();
  let vencido = false;
  let temporizador;

  const plazo = new Promise((resolver) => {
    temporizador = setTimeout(() => {
      vencido = true;
      corte.abort();
      resolver(ESTADO_DE_LA_SESION.NO_SABIDA);
    }, TOPE_DE_LA_COMPROBACION_MS);
  });

  const pregunta = async () => {
    try {
      const resultado = await preguntaLaSesionSinInterceptor(corte.signal);
      // Tarde no manda: la página ya se fue a la portada, o la sesión cambió
      if (vencido || !reserva.sigueVigente()) {
        return ESTADO_DE_LA_SESION.NO_SABIDA;
      }

      if (resultado.estado === 'revocada') return ESTADO_DE_LA_SESION.REVOCADA;
      if (resultado.estado === 'rechazada') return ESTADO_DE_LA_SESION.MUERTA;
      if (resultado.estado !== 'ok') return ESTADO_DE_LA_SESION.NO_SABIDA;

      // Ya se ha preguntado: el panel no tiene por qué volver a hacerlo
      if (!reserva.anota(resultado.usuario)) {
        return ESTADO_DE_LA_SESION.NO_SABIDA;
      }
      return ESTADO_DE_LA_SESION.CONFIRMADA;
    } finally {
      clearTimeout(temporizador);
    }
  };

  return Promise.race([pregunta(), plazo]);
};
