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
 *   (`useVueltaSinEntrar`, ADR-014).
 * - **La página no se fue** (`vigilaLaSalida`, tras asignar `location.href`): a
 *   los `MARGEN_SIN_SALIR_MS`, si sigue a la vista, se da por acabada. `pagehide`
 *   (la página se va de verdad) lo cancela; `beforeunload` solo lo alarga, porque
 *   tras él la navegación aún puede cancelarse. Oculta al cumplirse (la pestaña
 *   de Android por encima) no hace nada: al volver a verse decide
 *   `useVueltaSinEntrar`.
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
  const enMarcha = useRef(false);
  const montado = useRef(true);
  // Quitar el plazo de «la página no se fue» y sus escuchas, si lo hay
  const red = useRef(null);
  const quitaLaRed = () => {
    red.current?.();
    red.current = null;
  };

  // Lo último que se pasó, para los temporizadores
  const alVolver = useRef(alVolverSinSalir);
  useEffect(() => {
    alVolver.current = alVolverSinSalir;
  }, [alVolverSinSalir]);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      red.current?.();
      red.current = null;
    };
  }, []);

  /** La ida acabó (falló, o se volvió sin salir): se puede empezar otra. */
  const libera = () => {
    quitaLaRed();
    enMarcha.current = false;
    setYendo(false);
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

  /** Tras asignar `location.href`: si la página no llega a irse, se libera. */
  const vigilaLaSalida = () => {
    if (!montado.current) return;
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
    const seVa = () => quitaLaRed();
    arma();
    globalThis.addEventListener('pagehide', seVa);
    globalThis.addEventListener('beforeunload', arma);
    red.current = () => {
      globalThis.clearTimeout(plazo);
      globalThis.removeEventListener('pagehide', seVa);
      globalThis.removeEventListener('beforeunload', arma);
    };
  };

  // La vuelta sin entrar dentro de la app de las tiendas (ADR-014)
  useVueltaSinEntrar(yendo && vigilaLaVuelta, vuelveSinSalir);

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
