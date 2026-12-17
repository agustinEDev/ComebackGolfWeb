import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * Una dirección que la versión en caché no conoce (`/c/` abierto desde WhatsApp con
 * la web de antes en el service worker: «404 Esta página no existe», iPhone de
 * Agustín, 17 dic 2026). Antes de dar el 404, se pregunta por una versión nueva; si
 * la hay, se activa y se recarga UNA vez por versión y página (la misma nota que la
 * barrera de la aplicación).
 *
 *   #   | situación                                 | qué pasa
 *   ----|-------------------------------------------|----------------------------------
 *   V1  | sin service worker / sin registro         | nada (false)
 *   V2  | ya se recargó en esta versión y página    | nada: ni pregunta (sin bucle)
 *   V3  | sin versión nueva                         | false, sin apuntar ni recargar
 *   V4  | una nueva esperando                       | se apunta, se le pide que entre
 *       |                                           | y, al activarse, recarga
 *   V5  | una nueva ya activada                     | recarga en el acto
 *   V6  | no se puede apuntar (sin almacenamiento)  | no recarga (sin bucle)
 *   V7  | preguntar falla (sin red)                 | false
 *   V8  | otra versión u otra página                | vuelve a poder
 *   V9  | sin almacenamiento que leer               | ni pregunta (sin bucle)
 *   V10 | un almacén que no guarda la nota          | no recarga (sin bucle)
 */
const { recargaSiHayVersionNueva } =
  await import('./versionNuevaDelServiceWorker');

const CLAVE = 'recarga_por_version_nueva';
const enLaVersion = (build, ruta) => {
  document.head.innerHTML = `<meta name="app-build" content="${build}">`;
  window.history.pushState({}, '', ruta);
};

const trabajador = (state) => {
  const oyentes = [];
  return {
    state,
    postMessage: vi.fn(),
    addEventListener: (tipo, fn) => oyentes.push(fn),
    pasaA(estado) {
      this.state = estado;
      oyentes.forEach((fn) => fn());
    },
    activa() {
      this.pasaA('activated');
    },
  };
};

const sw = (registro) => ({
  getRegistration: vi.fn(async () => registro),
});

describe('recargaSiHayVersionNueva', () => {
  beforeEach(() => {
    sessionStorage.clear();
    enLaVersion('b1', '/c/ref');
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('V1: sin service worker o sin registro, nada', async () => {
    const recarga = vi.fn();
    expect(await recargaSiHayVersionNueva({ sw: undefined, recarga })).toBe(
      false,
    );
    expect(await recargaSiHayVersionNueva({ sw: sw(undefined), recarga })).toBe(
      false,
    );
    expect(recarga).not.toHaveBeenCalled();
  });

  it('V2: ya recargada en esta versión y página, ni pregunta', async () => {
    sessionStorage.setItem(CLAVE, 'b1 /c/ref');
    const servicio = sw({ update: vi.fn() });
    const recarga = vi.fn();

    expect(await recargaSiHayVersionNueva({ sw: servicio, recarga })).toBe(
      false,
    );
    expect(servicio.getRegistration).not.toHaveBeenCalled();
    expect(recarga).not.toHaveBeenCalled();
  });

  it('V3: sin versión nueva, false sin apuntar ni recargar', async () => {
    const registro = { update: vi.fn(async () => {}), waiting: null };
    const recarga = vi.fn();

    expect(await recargaSiHayVersionNueva({ sw: sw(registro), recarga })).toBe(
      false,
    );
    expect(registro.update).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(CLAVE)).toBeNull();
    expect(recarga).not.toHaveBeenCalled();
  });

  it.each(['waiting', 'installing'])(
    'V4: una nueva (%s): se apunta, se le pide entrar y al activarse recarga',
    async (donde) => {
      const nuevo = trabajador(
        donde === 'waiting' ? 'installed' : 'installing',
      );
      const registro = { update: vi.fn(async () => {}), [donde]: nuevo };
      const recarga = vi.fn();

      expect(
        await recargaSiHayVersionNueva({ sw: sw(registro), recarga }),
      ).toBe(true);
      expect(sessionStorage.getItem(CLAVE)).toBe('b1 /c/ref');
      expect(nuevo.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
      expect(recarga).not.toHaveBeenCalled();
      // Un paso intermedio (activándose) aún no: sin la versión nueva al mando
      nuevo.pasaA('activating');
      expect(recarga).not.toHaveBeenCalled();
      nuevo.activa();
      expect(recarga).toHaveBeenCalledTimes(1);
    },
  );

  it('V5: una nueva ya activada, recarga en el acto', async () => {
    const registro = {
      update: vi.fn(async () => {}),
      waiting: trabajador('activated'),
    };
    const recarga = vi.fn();

    expect(await recargaSiHayVersionNueva({ sw: sw(registro), recarga })).toBe(
      true,
    );
    expect(recarga).toHaveBeenCalledTimes(1);
  });

  it('V6: sin poder apuntarla, no recarga', async () => {
    vi.spyOn(globalThis.Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const nuevo = trabajador('installed');
    const registro = { update: vi.fn(async () => {}), waiting: nuevo };
    const recarga = vi.fn();

    expect(await recargaSiHayVersionNueva({ sw: sw(registro), recarga })).toBe(
      false,
    );
    nuevo.activa();
    expect(recarga).not.toHaveBeenCalled();
  });

  it('V7: si preguntar falla, false', async () => {
    const registro = {
      update: vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    };
    const recarga = vi.fn();

    expect(await recargaSiHayVersionNueva({ sw: sw(registro), recarga })).toBe(
      false,
    );
    expect(recarga).not.toHaveBeenCalled();
  });

  it('V8: otra versión u otra página vuelven a poder', async () => {
    sessionStorage.setItem(CLAVE, 'b1 /c/ref');
    const nuevo = trabajador('activated');
    const registro = () => ({ update: vi.fn(async () => {}), waiting: nuevo });
    const recarga = vi.fn();

    enLaVersion('b2', '/c/ref');
    expect(
      await recargaSiHayVersionNueva({ sw: sw(registro()), recarga }),
    ).toBe(true);
    enLaVersion('b2', '/c/otra');
    expect(
      await recargaSiHayVersionNueva({ sw: sw(registro()), recarga }),
    ).toBe(true);
    expect(recarga).toHaveBeenCalledTimes(2);
  });

  it('V9: sin almacenamiento que leer, ni pregunta', async () => {
    vi.spyOn(globalThis.Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    const servicio = sw({ update: vi.fn() });

    expect(await recargaSiHayVersionNueva({ sw: servicio })).toBe(false);
    expect(servicio.getRegistration).not.toHaveBeenCalled();
  });

  it('V10: un almacén que acepta la nota sin guardarla, no recarga', async () => {
    vi.spyOn(globalThis.Storage.prototype, 'setItem').mockImplementation(
      () => {},
    );
    const registro = {
      update: vi.fn(async () => {}),
      waiting: trabajador('activated'),
    };
    const recarga = vi.fn();

    expect(await recargaSiHayVersionNueva({ sw: sw(registro), recarga })).toBe(
      false,
    );
    expect(recarga).not.toHaveBeenCalled();
  });
});
