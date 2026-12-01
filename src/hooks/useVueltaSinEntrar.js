import { useEffect, useEffectEvent } from 'react';

/**
 * Cuánto se espera, con la página otra vez a la vista, antes de dar la ida a
 * Google por abandonada. Dentro de la app de las tiendas la página también vuelve
 * a verse cuando la ida ACABA BIEN: Android trae la app al frente y, un instante
 * después, carga en ella la vuelta de Google. Reactivar el botón en ese hueco
 * dejaba tocarlo y pisar el nonce y el verifier de la vuelta que estaba llegando.
 */
export const MARGEN_AL_VOLVER_MS = 1500;

/**
 * Avisa cuando se salió a Google y se volvió SIN haber entrado (ADR-014).
 *
 * En un navegador, salir a Google descarga la página y esto no llega a actuar.
 * Dentro de la app de las tiendas Google se abre en una pestaña del navegador
 * por encima y la página se queda debajo: si allí se cancela, al volver hay que
 * poder intentarlo otra vez. Lo comparten el botón de entrar con Google y
 * «Vincular Google» del perfil, que si no se quedaban desactivados hasta
 * recargar la app.
 *
 * @param {boolean} saliendo - Hay una ida a Google en marcha
 * @param {() => void} alVolver - La página lleva a la vista `MARGEN_AL_VOLVER_MS`
 *        y sigue aquí: no se entró
 */
export function useVueltaSinEntrar(saliendo, alVolver) {
  const avisa = useEffectEvent(alVolver);

  useEffect(() => {
    if (!saliendo) return undefined;
    let espera;
    const alCambiarLaVisibilidad = () => {
      globalThis.clearTimeout(espera);
      if (document.visibilityState !== 'visible') return;
      espera = globalThis.setTimeout(() => avisa(), MARGEN_AL_VOLVER_MS);
    };
    document.addEventListener('visibilitychange', alCambiarLaVisibilidad);
    return () => {
      globalThis.clearTimeout(espera);
      document.removeEventListener('visibilitychange', alCambiarLaVisibilidad);
    };
  }, [saliendo]);
}
