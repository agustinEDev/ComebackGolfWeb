import { describe, it, expect, vi } from 'vitest';
import { buscaVersionNueva } from './versionNuevaDelServiceWorker';

/**
 * Antes del 404 se pregunta por una versión nueva (`/c/` desde WhatsApp con la web
 * de antes en el service worker, iPhone de Agustín, 17 dic 2026). Solo pregunta: si
 * la hay, la recarga la hace el `controllerchange` de `serviceWorkerRegistration`
 * cuando toma el mando (una sola, con su guarda).
 *
 *   #   | situación                                 | devuelve
 *   ----|-------------------------------------------|----------------------------
 *   V1  | sin service worker / sin registro         | null
 *   V2  | sin versión nueva                         | null (tras preguntar)
 *   V3  | una nueva instalándose o esperando        | ese worker
 *   V4  | preguntar falla (sin red)                 | null
 *   V5  | nunca recarga ni le habla al worker       | ni reload ni postMessage
 */
const sw = (registro) => ({ getRegistration: vi.fn(async () => registro) });

describe('buscaVersionNueva', () => {
  it('V1: sin service worker o sin registro, null', async () => {
    expect(await buscaVersionNueva({ sw: undefined })).toBeNull();
    expect(await buscaVersionNueva({ sw: sw(undefined) })).toBeNull();
  });

  it('V2: sin versión nueva, null tras preguntar', async () => {
    const registro = { update: vi.fn(async () => {}), waiting: null };

    expect(await buscaVersionNueva({ sw: sw(registro) })).toBeNull();
    expect(registro.update).toHaveBeenCalledTimes(1);
  });

  it.each(['installing', 'waiting'])(
    'V3: una nueva (%s), ese worker',
    async (donde) => {
      const nuevo = { state: 'installing', postMessage: vi.fn() };
      const registro = { update: vi.fn(async () => {}), [donde]: nuevo };

      expect(await buscaVersionNueva({ sw: sw(registro) })).toBe(nuevo);
      // V5: ni le habla (el de Workbox entra solo) ni recarga
      expect(nuevo.postMessage).not.toHaveBeenCalled();
    },
  );

  it('V3b: con las dos, la que se está instalando (la más nueva)', async () => {
    const instalando = { state: 'installing' };
    const registro = {
      update: vi.fn(async () => {}),
      installing: instalando,
      waiting: { state: 'installed' },
    };

    expect(await buscaVersionNueva({ sw: sw(registro) })).toBe(instalando);
  });

  it('V4: si preguntar falla, null', async () => {
    const registro = {
      update: vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
      waiting: { state: 'installed' },
    };

    expect(await buscaVersionNueva({ sw: sw(registro) })).toBeNull();
  });
});
