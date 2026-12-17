import { llevaSuTokenEnLaBarra } from './rutasPublicas';

const CADA_MS = 250;

/**
 * Replay no graba en la página de un enlace de invitación (ADR-066) ni en la de un
 * compartido (ADR-068), que llevan su token en la barra: el evento meta de sus
 * fotos guarda el `href` tal cual, sin pasar por `beforeAddRecordingEvent`. Si al cargarse ya se estaba en ella, ni
 * empieza (`whenReplayCanRecord`); si se llega navegando dentro de la web (la vuelta
 * tras entrar, la app instalada), se para al entrar, sin mandar lo pendiente, y al
 * salir vuelve en el modo en que estaba («session» o «buffer»). Sin grabar, nada.
 *
 * Mira las navegaciones del router de la aplicación; sin él, la barra cada 250 ms.
 *
 * @param {{getRecordingMode: () => string|undefined, stop: (o?: {flush?: boolean}) => Promise<void>, start: () => void, startBuffering: () => void}} replay
 * @param {{state: {location: {pathname: string}}, subscribe: (f: (estado: any) => void) => () => void}|null} router
 * @returns {() => void} deja de vigilar
 */
export const paraReplayEnLosEnlaces = (replay, router) => {
  // El modo en que grababa antes de pararlo, y la parada en curso
  let modo = null;
  let parando = Promise.resolve();

  const mira = (pathname) => {
    if (llevaSuTokenEnLaBarra(pathname ?? '')) {
      if (modo) return;
      const grabando = replay.getRecordingMode();
      if (!grabando) return;
      modo = grabando;
      parando = Promise.resolve(replay.stop({ flush: false })).catch(() => {});
      return;
    }
    if (!modo) return;
    const vuelve = modo;
    modo = null;
    parando.then(() => {
      // Se volvió a entrar en un enlace mientras se paraba: sigue parado
      if (modo) return;
      if (vuelve === 'session') replay.start();
      else replay.startBuffering();
    });
  };

  if (router?.subscribe) {
    mira(router.state?.location?.pathname);
    return router.subscribe((estado) => mira(estado?.location?.pathname));
  }
  mira(globalThis.location?.pathname);
  const id = globalThis.setInterval(
    () => mira(globalThis.location?.pathname),
    CADA_MS,
  );
  return () => globalThis.clearInterval(id);
};
