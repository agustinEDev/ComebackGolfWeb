import { describe, it, expect, vi, afterEach } from 'vitest';
import { paraReplayEnLosEnlaces } from './replayFueraDeLosEnlaces';

/**
 * Replay ya grabando y una navegación DENTRO de la web a `/i/<token>` (la vuelta
 * tras entrar, la app instalada): el evento meta de sus fotos lleva el `href` con el
 * token y no pasa por `beforeAddRecordingEvent`. Así que Replay se para al entrar en
 * la página del enlace y vuelve, en el mismo modo, al salir.
 *
 *   #    | situación                                        | qué pasa
 *   -----|--------------------------------------------------|-------------------------------
 *   RP1  | grabando en «buffer», se entra en /i/<token>     | stop sin mandar lo pendiente;
 *        | y se sale                                        | al salir, startBuffering
 *   RP2  | grabando en «session»                            | al salir, start
 *   RP3  | sin grabar                                       | ni stop ni start
 *   RP4  | de un /i/ a otro /i/                             | un solo stop; al salir, uno
 *   RP5  | se sale antes de que acabe de pararse            | vuelve DESPUÉS de pararse
 *   RP6  | sin router registrado                            | lo mismo, mirando la barra
 *   RP7  | ya estaba en /i/ al empezar a vigilar            | se para ya
 */
const TOKEN = 'AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_';

const unReplay = (modo = 'buffer') => {
  const orden = [];
  let terminaDeParar;
  const replay = {
    getRecordingMode: vi.fn(() => modo),
    stop: vi.fn((opciones) => {
      orden.push(['stop', opciones]);
      return new Promise((r) => {
        terminaDeParar = () => {
          orden.push(['parado']);
          r();
        };
      });
    }),
    start: vi.fn(() => orden.push(['start'])),
    startBuffering: vi.fn(() => orden.push(['startBuffering'])),
  };
  return { replay, orden, terminaDeParar: () => terminaDeParar() };
};

const unRouter = (pathname = '/dashboard') => {
  let aviso;
  return {
    state: { location: { pathname } },
    subscribe: vi.fn((f) => {
      aviso = f;
      return () => {};
    }),
    ve: (ruta) => aviso({ location: { pathname: ruta } }),
  };
};

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('paraReplayEnLosEnlaces', () => {
  afterEach(() => {
    vi.useRealTimers();
    window.history.replaceState(null, '', '/');
  });

  it('RP1: en buffer, para al entrar y vuelve a buffer al salir', async () => {
    const { replay, orden, terminaDeParar } = unReplay('buffer');
    const router = unRouter();
    paraReplayEnLosEnlaces(replay, router);
    router.ve(`/i/${TOKEN}`);
    expect(replay.stop).toHaveBeenCalledWith({ flush: false });
    terminaDeParar();
    router.ve('/competitions/7');
    await tick();
    expect(orden.at(-1)).toEqual(['startBuffering']);
    expect(replay.start).not.toHaveBeenCalled();
  });

  it('RP2: en session, vuelve con start', async () => {
    const { replay, terminaDeParar } = unReplay('session');
    const router = unRouter();
    paraReplayEnLosEnlaces(replay, router);
    router.ve(`/i/${TOKEN}`);
    terminaDeParar();
    router.ve('/dashboard');
    await tick();
    expect(replay.start).toHaveBeenCalledTimes(1);
    expect(replay.startBuffering).not.toHaveBeenCalled();
  });

  it('RP3: sin grabar, nada', async () => {
    const { replay } = unReplay(null);
    const router = unRouter();
    paraReplayEnLosEnlaces(replay, router);
    router.ve(`/i/${TOKEN}`);
    router.ve('/dashboard');
    await tick();
    expect(replay.stop).not.toHaveBeenCalled();
    expect(replay.start).not.toHaveBeenCalled();
    expect(replay.startBuffering).not.toHaveBeenCalled();
  });

  it('RP4: de un enlace a otro, un solo stop', async () => {
    const { replay, terminaDeParar } = unReplay('buffer');
    const router = unRouter();
    paraReplayEnLosEnlaces(replay, router);
    router.ve(`/i/${TOKEN}`);
    // Ya parado: no graba, aunque la consulta dijera otra cosa
    router.ve('/i/ZyXwVuTsRqPoNmLkJiHgFe.ZyXwVuTsRqPoNmLkJiHgFe');
    terminaDeParar();
    router.ve('/dashboard');
    router.ve('/feed');
    await tick();
    expect(replay.stop).toHaveBeenCalledTimes(1);
    expect(replay.startBuffering).toHaveBeenCalledTimes(1);
  });

  it('RP5: si se sale mientras se para, vuelve después de pararse', async () => {
    const { replay, orden, terminaDeParar } = unReplay('buffer');
    const router = unRouter();
    paraReplayEnLosEnlaces(replay, router);
    router.ve(`/i/${TOKEN}`);
    router.ve('/dashboard');
    await tick();
    expect(replay.startBuffering).not.toHaveBeenCalled();
    terminaDeParar();
    await tick();
    expect(orden.map(([q]) => q)).toEqual(['stop', 'parado', 'startBuffering']);
  });

  it('RP6: sin router, mirando la barra', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { replay, terminaDeParar } = unReplay('buffer');
    window.history.replaceState(null, '', '/dashboard');
    paraReplayEnLosEnlaces(replay, null);
    window.history.replaceState(null, '', `/i/${TOKEN}`);
    vi.advanceTimersByTime(300);
    expect(replay.stop).toHaveBeenCalledTimes(1);
    terminaDeParar();
    window.history.replaceState(null, '', '/dashboard');
    vi.advanceTimersByTime(300);
    await Promise.resolve();
    await Promise.resolve();
    expect(replay.startBuffering).toHaveBeenCalledTimes(1);
  });

  it('RP8: también en /I/<token>, que el router trata igual', () => {
    const { replay } = unReplay('buffer');
    const router = unRouter();
    paraReplayEnLosEnlaces(replay, router);
    router.ve(`/I/${TOKEN}`);
    expect(replay.stop).toHaveBeenCalledTimes(1);
  });

  it('RP7: si ya está en un enlace al empezar, se para ya', () => {
    const { replay } = unReplay('buffer');
    paraReplayEnLosEnlaces(replay, unRouter(`/i/${TOKEN}`));
    expect(replay.stop).toHaveBeenCalledTimes(1);
  });
});

describe('paraReplayEnLosEnlaces · compartidos (/c/, ADR-068)', () => {
  it('RP8: para al entrar en /c/<token> y vuelve al salir', async () => {
    const { replay, orden, terminaDeParar } = unReplay('session');
    const router = unRouter();
    paraReplayEnLosEnlaces(replay, router);
    router.ve('/c/AbCdEfGhIjKlMnOpQrStUvWxYz012-_9');
    expect(replay.stop).toHaveBeenCalledWith({ flush: false });
    terminaDeParar();
    router.ve('/dashboard');
    await tick();
    expect(orden.at(-1)).toEqual(['start']);
  });
});
