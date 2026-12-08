import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  hayAvisosDelMovil,
  estadoDelPermiso,
  pidePermiso,
  ponElNumeroEnElIcono,
  abreLosAjustesDelMovil,
  escuchaLosToques,
} from './avisosDelMovil';

const TOKEN_IOS =
  'a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1';
const UA_DE_LA_APP =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 ComebackGolfApp/1.1';
const UA_DEL_NAVEGADOR =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';

const enLaApp = (plugin, ua = UA_DE_LA_APP) => {
  vi.stubGlobal('navigator', { ...globalThis.navigator, userAgent: ua });
  vi.stubGlobal('Capacitor', { Plugins: { AvisosDelMovil: plugin } });
};

const plugin = (extra = {}) => ({
  estado: vi.fn().mockResolvedValue({ permiso: 'sin_preguntar' }),
  pide: vi.fn().mockResolvedValue({
    permiso: 'concedido',
    token: TOKEN_IOS,
    plataforma: 'IOS',
    entorno: 'sandbox',
  }),
  ponNumero: vi.fn().mockResolvedValue(undefined),
  abreAjustes: vi.fn().mockResolvedValue(undefined),
  addListener: vi.fn(),
  ...extra,
});

describe('avisosDelMovil (casos 6, 8, 9, 11)', () => {
  afterEach(() => vi.unstubAllGlobals());

  describe('fuera de la app no hay nada', () => {
    it('en el navegador, aunque alguien ponga el plugin a mano', async () => {
      const p = plugin();
      enLaApp(p, UA_DEL_NAVEGADOR);
      expect(hayAvisosDelMovil()).toBe(false);
      expect(await estadoDelPermiso()).toBeNull();
      expect(await pidePermiso()).toEqual({
        permiso: null,
        token: null,
        plataforma: null,
        entorno: null,
      });
      ponElNumeroEnElIcono(3);
      abreLosAjustesDelMovil();
      expect(p.pide).not.toHaveBeenCalled();
      expect(p.ponNumero).not.toHaveBeenCalled();
      expect(p.abreAjustes).not.toHaveBeenCalled();
    });

    it('en una app sin el plugin (versión vieja)', () => {
      enLaApp(undefined);
      expect(hayAvisosDelMovil()).toBe(false);
      expect(escuchaLosToques(() => {})).toBeTypeOf('function');
    });

    it('un plugin a medias (sin pide) no cuenta', () => {
      enLaApp({ estado: vi.fn() });
      expect(hayAvisosDelMovil()).toBe(false);
    });
  });

  describe('dentro de la app con el plugin', () => {
    let p;
    beforeEach(() => {
      p = plugin();
      enLaApp(p);
    });

    it('lo hay', () => {
      expect(hayAvisosDelMovil()).toBe(true);
    });

    it('el permiso, solo uno de los tres valores', async () => {
      expect(await estadoDelPermiso()).toBe('sin_preguntar');
      p.estado.mockResolvedValueOnce({ permiso: 'granted' });
      expect(await estadoDelPermiso()).toBeNull();
      p.estado.mockRejectedValueOnce(new Error('x'));
      expect(await estadoDelPermiso()).toBeNull();
    });

    it('pide: concedido con su token, plataforma y entorno', async () => {
      expect(await pidePermiso()).toEqual({
        permiso: 'concedido',
        token: TOKEN_IOS,
        plataforma: 'IOS',
        entorno: 'sandbox',
      });
    });

    it('denegado no trae token aunque lo mande', async () => {
      p.pide.mockResolvedValueOnce({
        permiso: 'denegado',
        token: TOKEN_IOS,
        plataforma: 'ANDROID',
      });
      expect(await pidePermiso()).toEqual({
        permiso: 'denegado',
        token: null,
        plataforma: 'ANDROID',
        entorno: null,
      });
    });

    it('en Android no hay entorno de APNs; un token largo de más no vale', async () => {
      p.pide.mockResolvedValueOnce({
        permiso: 'concedido',
        token: 'x'.repeat(1025),
        plataforma: 'ANDROID',
        entorno: 'production',
      });
      expect(await pidePermiso()).toMatchObject({
        token: null,
        entorno: null,
      });
    });

    it('B1: un token de iOS que no es hexadecimal de 64 a 200 no vale', async () => {
      p.pide.mockResolvedValueOnce({
        permiso: 'concedido',
        token: 'zz'.repeat(32),
        plataforma: 'IOS',
        entorno: 'production',
      });
      expect((await pidePermiso()).token).toBeNull();
    });

    it('un fallo del plugin es «no se sabe»', async () => {
      p.pide.mockRejectedValueOnce(new Error('x'));
      expect((await pidePermiso()).permiso).toBeNull();
    });

    it('el número va entero y entre 0 y 99', () => {
      ponElNumeroEnElIcono(5);
      ponElNumeroEnElIcono(150);
      ponElNumeroEnElIcono(-2);
      ponElNumeroEnElIcono(NaN);
      ponElNumeroEnElIcono(2.7);
      expect(p.ponNumero.mock.calls.map((c) => c[0].numero)).toEqual([
        5, 99, 0, 0, 2,
      ]);
    });

    it('un número que falla no rompe nada', () => {
      p.ponNumero.mockImplementationOnce(() => {
        throw new Error('x');
      });
      expect(() => ponElNumeroEnElIcono(1)).not.toThrow();
      p.ponNumero.mockRejectedValueOnce(new Error('x'));
      expect(() => ponElNumeroEnElIcono(1)).not.toThrow();
    });

    it('abre los ajustes del sistema', () => {
      abreLosAjustesDelMovil();
      expect(p.abreAjustes).toHaveBeenCalledTimes(1);
    });

    it('escucha avisoTocado y deja de escuchar (asa en promesa)', async () => {
      const asa = { remove: vi.fn() };
      let llamada;
      p.addListener.mockImplementation((nombre, cb) => {
        llamada = cb;
        return Promise.resolve(asa);
      });
      const oyente = vi.fn();
      const quita = escuchaLosToques(oyente);
      expect(p.addListener).toHaveBeenCalledWith(
        'avisoTocado',
        expect.any(Function),
      );
      await Promise.resolve();
      llamada({ ruta: '/feed' });
      expect(oyente).toHaveBeenCalledWith('/feed');
      quita();
      expect(asa.remove).toHaveBeenCalled();
      llamada({ ruta: '/feed' });
      expect(oyente).toHaveBeenCalledTimes(1);
    });

    it('quitado antes de que llegue el asa, se quita al llegar', async () => {
      const asa = { remove: vi.fn() };
      p.addListener.mockReturnValue(Promise.resolve(asa));
      const quita = escuchaLosToques(vi.fn());
      quita();
      await Promise.resolve();
      await Promise.resolve();
      expect(asa.remove).toHaveBeenCalled();
    });
  });
});
