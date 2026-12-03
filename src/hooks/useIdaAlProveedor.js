import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useVueltaSinEntrar } from './useVueltaSinEntrar';

/**
 * Lo que se espera a que la página se vaya tras mandarla al proveedor. Si sigue
 * a la vista y no se ha ido, la navegación no ocurrió (Safari puede cancelarla:
 * le pasó a un doble toque en el móvil, 2.100.0) y el botón vuelve a servir.
 * Holgado: con datos móviles la página de Apple o Google puede tardar.
 */
export const MARGEN_SIN_SALIR_MS = 10_000;

/**
 * La ida a un proveedor (Apple o Google) que sale de la página, para los botones
 * de entrar y los «Vincular» del perfil:
 *
 * - **Una sola a la vez** (`empieza`): el segundo toque que llega antes de que
 *   el botón se desactive al repintar no hace nada.
 * - **Volver atrás** con la página guardada (bfcache, `pageshow` con
 *   `persisted`): la ida se da por acabada.
 * - **La vuelta sin entrar** dentro de la app de las tiendas
 *   (`useVueltaSinEntrar`, ADR-014), solo una vez empezada la navegación:
 *   mientras se prepara la ida, la guarda no se suelta.
 * - **La página no se fue** (`vigilaLaSalida(navega)`, que arma la red y luego
 *   asigna `location.href`): a los `MARGEN_SIN_SALIR_MS`, si sigue a la vista, se
 *   da por acabada. `pagehide` (la página se va de verdad) lo cancela;
 *   `beforeunload` solo lo alarga, porque tras él la navegación aún puede
 *   cancelarse. Si la página se oculta (la pestaña de Android por encima), el
 *   plazo se desarma: al volver a verse decide `useVueltaSinEntrar`. Con una
 *   conexión muy lenta (más de 10 s), el botón puede volver antes de que la
 *   página se vaya.
 *
 * Darla por acabada solo libera el botón: lo guardado para la ida (state, nonce,
 * verifier) sigue valiendo hasta que se pulse otra vez.
 *
 * @param {{vigilaLaVuelta?: boolean, alVolverSinSalir?: () => void}} [opciones]
 *   `vigilaLaVuelta`: falso para la hoja nativa de iOS, que no sale de la página.
 *   `alVolverSinSalir`: lo que hacer además cuando se da por acabada sin haber
 *   salido (cerrar la ventana de la contraseña del perfil, por ejemplo).
 */
export function useIdaAlProveedor({
  vigilaLaVuelta = true,
  alVolverSinSalir,
} = {}) {
  const [yendo, setYendo] = useState(false);
  // Ya navegando (desde `vigilaLaSalida`): solo entonces cuenta la vuelta sin
  // entrar. Mientras se prepara la ida, volver a verse o recibir el foco no es
  // volver de ningún sitio, y liberar dejaría empezar otra que pisaría lo guardado
  const [navegando, setNavegando] = useState(false);
  const enMarcha = useRef(false);
  const montado = useRef(true);
  // Quitar el plazo de «la página no se fue» y sus escuchas, si lo hay
  const red = useRef(null);
  const quitaLaRed = () => {
    red.current?.();
    red.current = null;
  };

  // Siempre lo último que se pasó. Con un ref y no con `useEffectEvent`: se
  // llama desde el plazo que arma `vigilaLaSalida` (un manejador de eventos), y
  // una función de `useEffectEvent` solo se puede llamar desde efectos (lo
  // vigila react-hooks/rules-of-hooks)
  const alVolver = useRef(alVolverSinSalir);
  useEffect(() => {
    alVolver.current = alVolverSinSalir;
  }, [alVolverSinSalir]);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      // Lo mismo que `quitaLaRed`, escrito aquí: la limpieza de un efecto solo
      // debe tocar refs, no funciones que se crean en cada pintado
      red.current?.();
      red.current = null;
    };
  }, []);

  /** La ida acabó (falló, o se volvió sin salir): se puede empezar otra. */
  const libera = () => {
    quitaLaRed();
    enMarcha.current = false;
    setYendo(false);
    setNavegando(false);
  };

  const vuelveSinSalir = () => {
    libera();
    alVolver.current?.();
  };

  /** Empieza una ida; false si ya hay una en marcha (y entonces no se hace nada). */
  const empieza = () => {
    if (enMarcha.current) return false;
    enMarcha.current = true;
    setYendo(true);
    return true;
  };

  /**
   * Arma la red de «la página no se fue» y DESPUÉS navega (`navega`, que asigna
   * `location.href`): un `pagehide` o un `beforeunload` que salten durante la
   * propia asignación ya se escuchan. Si navegar lanza, no queda nada armado.
   * Ya desmontado (se salió de esa pantalla mientras se preparaba la ida), ni
   * navega ni arma nada: la ida queda libre.
   * @param {() => void} navega
   */
  const vigilaLaSalida = (navega) => {
    if (!montado.current) {
      libera();
      return;
    }
    quitaLaRed();
    let plazo;
    const alCumplirse = () => {
      quitaLaRed();
      if (document.visibilityState === 'visible' && montado.current)
        vuelveSinSalir();
    };
    const arma = () => {
      globalThis.clearTimeout(plazo);
      plazo = globalThis.setTimeout(alCumplirse, MARGEN_SIN_SALIR_MS);
    };
    // La página se va de verdad: nada que hacer
    const seVa = () => quitaLaRed();
    // Oculta (la pestaña del proveedor por encima, en la app de Android): el
    // plazo ya no decide; al volver a verse, `useVueltaSinEntrar`, con su margen
    const alCambiarLaVisibilidad = () => {
      if (document.visibilityState !== 'visible') quitaLaRed();
    };
    arma();
    setNavegando(true);
    globalThis.addEventListener('pagehide', seVa);
    globalThis.addEventListener('beforeunload', arma);
    document.addEventListener('visibilitychange', alCambiarLaVisibilidad);
    red.current = () => {
      globalThis.clearTimeout(plazo);
      globalThis.removeEventListener('pagehide', seVa);
      globalThis.removeEventListener('beforeunload', arma);
      document.removeEventListener('visibilitychange', alCambiarLaVisibilidad);
    };
    try {
      navega();
    } catch (error) {
      quitaLaRed();
      throw error;
    }
  };

  // La vuelta sin entrar dentro de la app de las tiendas (ADR-014), solo con la
  // navegación ya empezada
  useVueltaSinEntrar(yendo && navegando && vigilaLaVuelta, vuelveSinSalir);

  // Volver atrás con la página guardada: vuelve tal cual se fue, «en marcha»
  const alVolverDeLaCache = useEffectEvent(() => vuelveSinSalir());
  useEffect(() => {
    if (!yendo || !vigilaLaVuelta) return undefined;
    const alMostrarse = (evento) => {
      if (evento.persisted) alVolverDeLaCache();
    };
    globalThis.addEventListener('pageshow', alMostrarse);
    return () => globalThis.removeEventListener('pageshow', alMostrarse);
  }, [yendo, vigilaLaVuelta]);

  return { yendo, empieza, libera, vigilaLaSalida, montado };
}
