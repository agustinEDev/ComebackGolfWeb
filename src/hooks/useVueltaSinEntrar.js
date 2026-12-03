import { useEffect, useEffectEvent } from 'react';

/**
 * Cuánto se espera, con la página otra vez a la vista, antes de dar la ida al
 * proveedor (Google o Apple) por abandonada. Dentro de la app de las tiendas la página también vuelve
 * a verse cuando la ida ACABA BIEN: Android trae la app al frente y, un instante
 * después, carga en ella la vuelta de Google. Reactivar el botón en ese hueco
 * dejaba tocarlo y pisar el nonce y el verifier de la vuelta que estaba llegando.
 */
export const MARGEN_AL_VOLVER_MS = 1500;

/**
 * Cuánto se espera si la página acaba de empezar a irse. Con mala cobertura la
 * vuelta de Google puede tardar más que el margen en sustituir a esta página, que
 * mientras sigue viva y a la vista. El navegador avisa al empezar a salir
 * (`beforeunload`), también cuando la salida es hacia Google, así que no se puede
 * tomar como «ya no vuelve»: solo alarga la espera.
 */
export const GRACIA_AL_IRSE_MS = 5000;

/**
 * Avisa cuando se salió a un proveedor (Google o Apple) y se volvió SIN haber
 * entrado (ADR-014).
 *
 * En un navegador, salir al proveedor descarga la página y esto no llega a
 * actuar. Dentro de la app de las tiendas se abre en una pestaña del navegador
 * por encima y la página se queda debajo: si allí se cancela, al volver hay que
 * poder intentarlo otra vez. Lo usa la ida común (`useIdaAlProveedor`, ADR-017):
 * los botones de entrar con Google y con Apple y los «Vincular» del perfil, que
 * si no se quedaban desactivados hasta recargar la app.
 *
 * Mira la visibilidad de la página y, por si la app nunca llegó a ocultarse (dos
 * ventanas a la vez en una tableta), también el foco de la ventana.
 *
 * @param {boolean} saliendo - Hay una ida al proveedor en marcha
 * @param {() => void} alVolver - La página lleva a la vista el margen y sigue
 *        aquí: no se entró
 */
export function useVueltaSinEntrar(saliendo, alVolver) {
  const avisa = useEffectEvent(alVolver);

  useEffect(() => {
    if (!saliendo) return undefined;
    let espera;
    let empezoAIrse = -Infinity;
    const alVerse = () => {
      globalThis.clearTimeout(espera);
      if (document.visibilityState !== 'visible') return;
      const gracia = GRACIA_AL_IRSE_MS - (Date.now() - empezoAIrse);
      espera = globalThis.setTimeout(
        () => avisa(),
        Math.max(MARGEN_AL_VOLVER_MS, gracia),
      );
    };
    const alEmpezarAIrse = () => {
      globalThis.clearTimeout(espera);
      empezoAIrse = Date.now();
    };
    document.addEventListener('visibilitychange', alVerse);
    globalThis.addEventListener('focus', alVerse);
    globalThis.addEventListener('beforeunload', alEmpezarAIrse);
    return () => {
      globalThis.clearTimeout(espera);
      document.removeEventListener('visibilitychange', alVerse);
      globalThis.removeEventListener('focus', alVerse);
      globalThis.removeEventListener('beforeunload', alEmpezarAIrse);
    };
  }, [saliendo]);
}
