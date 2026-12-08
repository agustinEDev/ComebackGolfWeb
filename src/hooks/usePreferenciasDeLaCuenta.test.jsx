import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useSyncExternalStore } from 'react';
import { render, act } from '@testing-library/react';
import fuenteDelHook from './usePreferenciasDeLaCuenta.js?raw';

const guardar = vi.fn();
vi.mock('../composition', () => ({
  updateAccountPreferencesUseCase: { execute: (...a) => guardar(...a) },
}));

let sesion = { user: null, sinConfirmar: false };
vi.mock('./useAuth', () => ({ useAuth: () => sesion }));

// Un i18n de mentira con sus oyentes, como el de verdad
const oyentes = new Set();
// Los de react-i18next van aparte: no cuentan como «escuchar» del hook
const avisosDeReact = new Set();
const i18n = {
  resolvedLanguage: 'es',
  language: 'es',
  changeLanguage: vi.fn((lng) => {
    i18n.resolvedLanguage = lng;
    i18n.language = lng;
    oyentes.forEach((o) => o(lng));
    avisosDeReact.forEach((a) => a());
    return Promise.resolve();
  }),
  on: vi.fn((evento, o) => evento === 'languageChanged' && oyentes.add(o)),
  off: vi.fn((evento, o) => oyentes.delete(o)),
};
vi.mock('i18next', () => ({ default: i18n }));

// Como react-i18next 18: `useTranslation` vuelve a pintar al cambiar el idioma
// y devuelve un `i18n` NUEVO (un Proxy) cada vez que cambia. Con uno fijo, el
// fallo del selector (el efecto se rehacía y cancelaba la espera) no se veía.
// El hook ya no usa `useTranslation` (lo vigila el último test): este mock
// queda de trampa por si vuelve con `i18n` en las dependencias.
let envoltorio = null;
const suscribe = (aviso) => {
  avisosDeReact.add(aviso);
  return () => avisosDeReact.delete(aviso);
};
vi.mock('react-i18next', () => ({
  useTranslation: () => {
    const idioma = useSyncExternalStore(suscribe, () => i18n.language);
    if (envoltorio?.idioma !== idioma) {
      envoltorio = { idioma, i18n: new Proxy(i18n, {}) };
    }
    return { i18n: envoltorio.i18n };
  },
}));

const { usePreferenciasDeLaCuenta, zonaDelDispositivo, ESPERA_DEL_IDIOMA_MS } =
  await import('./usePreferenciasDeLaCuenta');
const { olvidaLasPreferencias } =
  await import('../services/preferenciasConocidas');

const Prueba = () => {
  usePreferenciasDeLaCuenta();
  return null;
};

const ZONA = Intl.DateTimeFormat().resolvedOptions().timeZone;

const conUsuario = (extra) => {
  sesion = {
    sinConfirmar: false,
    user: { id: 'u-1', language: null, time_zone: null, ...extra },
  };
};

const espera = () => act(async () => {});

// El selector, como lo usa la persona: cambia y pasa el segundo de espera
const cambia = (lng) =>
  act(async () => {
    await i18n.changeLanguage(lng);
    vi.advanceTimersByTime(ESPERA_DEL_IDIOMA_MS);
  });

describe('usePreferenciasDeLaCuenta (casos 1, 2 y 3)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    olvidaLasPreferencias();
    guardar.mockReset();
    guardar.mockResolvedValue({ language: 'es', timeZone: ZONA });
    i18n.resolvedLanguage = 'es';
    i18n.language = 'es';
    i18n.changeLanguage.mockClear();
    oyentes.clear();
    avisosDeReact.clear();
    envoltorio = null;
  });
  afterEach(() => {
    vi.useRealTimers();
    sesion = { user: null, sinConfirmar: false };
  });

  it('la zona del dispositivo es la de Intl', () => {
    expect(zonaDelDispositivo()).toBe(ZONA);
  });

  it('cuenta con otro idioma: la interfaz pasa al suyo y no se guarda nada del idioma', async () => {
    conUsuario({ language: 'en', time_zone: ZONA });
    render(<Prueba />);
    await espera();
    expect(i18n.changeLanguage).toHaveBeenCalledWith('en');
    expect(guardar).not.toHaveBeenCalled();
  });

  it('cuenta sin idioma: se guarda el de la interfaz; la zona va en la misma petición', async () => {
    i18n.resolvedLanguage = 'en';
    conUsuario({ language: null, time_zone: null });
    render(<Prueba />);
    await espera();
    expect(i18n.changeLanguage).not.toHaveBeenCalled();
    expect(guardar).toHaveBeenCalledTimes(1);
    expect(guardar).toHaveBeenCalledWith({ language: 'en', timeZone: ZONA });
  });

  it('la zona solo si es distinta de la guardada', async () => {
    conUsuario({ language: 'es', time_zone: ZONA });
    render(<Prueba />);
    await espera();
    expect(guardar).not.toHaveBeenCalled();
  });

  it('la zona distinta, sola', async () => {
    conUsuario({ language: 'es', time_zone: 'Asia/Tokyo' });
    render(<Prueba />);
    await espera();
    expect(guardar).toHaveBeenCalledWith({ timeZone: ZONA });
  });

  it('un 422 de la zona no se reintenta: ni al volver a montar ni al refrescar la sesión', async () => {
    guardar.mockRejectedValue(Object.assign(new Error('422'), { status: 422 }));
    conUsuario({ language: 'es', time_zone: 'Asia/Tokyo' });
    const { unmount } = render(<Prueba />);
    await espera();
    unmount();
    // La sesión vuelve con lo mismo (la API no lo guardó)
    conUsuario({ language: 'es', time_zone: 'Asia/Tokyo' });
    render(<Prueba />);
    await espera();
    expect(guardar).toHaveBeenCalledTimes(1);
  });

  it('tras cerrar sesión (y entrar otra vez) se vuelve a aplicar', async () => {
    conUsuario({ language: 'es', time_zone: 'Asia/Tokyo' });
    const { unmount } = render(<Prueba />);
    await espera();
    unmount();
    olvidaLasPreferencias();
    render(<Prueba />);
    await espera();
    expect(guardar).toHaveBeenCalledTimes(2);
  });

  it('cambiar el selector con sesión guarda el idioma; volver al guardado no', async () => {
    conUsuario({ language: 'es', time_zone: ZONA });
    render(<Prueba />);
    await espera();
    await cambia('en');
    expect(guardar).toHaveBeenCalledWith({ language: 'en' });
    guardar.mockClear();
    await cambia('en');
    expect(guardar).not.toHaveBeenCalled();
  });

  it('si guardarlo falla, la interfaz se queda cambiada y no se avisa; el siguiente cambio vuelve a probar', async () => {
    conUsuario({ language: 'es', time_zone: ZONA });
    render(<Prueba />);
    await espera();
    guardar.mockRejectedValueOnce(new Error('red'));
    await cambia('en');
    expect(i18n.resolvedLanguage).toBe('en');
    // Vuelve a «es», que es lo que la cuenta tiene: nada que guardar
    await cambia('es');
    expect(guardar).toHaveBeenCalledTimes(1);
    // Y otra vez a «en»: se vuelve a intentar
    await cambia('en');
    expect(guardar).toHaveBeenCalledTimes(2);
  });

  it('el cambio de idioma por la regla de entrar no se guarda de vuelta', async () => {
    conUsuario({ language: 'en', time_zone: ZONA });
    render(<Prueba />);
    await espera();
    expect(i18n.changeLanguage).toHaveBeenCalledWith('en');
    expect(guardar).not.toHaveBeenCalled();
  });

  it('sin confirmar (copia del dispositivo, sin red) no se decide nada', async () => {
    conUsuario({ language: undefined, time_zone: undefined });
    sesion.sinConfirmar = true;
    render(<Prueba />);
    await espera();
    expect(guardar).not.toHaveBeenCalled();
    expect(i18n.changeLanguage).not.toHaveBeenCalled();
  });

  it('una API sin los campos (anterior a ADR-064) no recibe nada', async () => {
    sesion = { sinConfirmar: false, user: { id: 'u-1' } };
    render(<Prueba />);
    await espera();
    expect(guardar).not.toHaveBeenCalled();
    await cambia('en');
    expect(guardar).not.toHaveBeenCalled();
  });

  it('sin sesión no hace nada ni escucha', async () => {
    render(<Prueba />);
    await espera();
    expect(i18n.on).not.toHaveBeenCalledWith(
      'languageChanged',
      expect.anything(),
    );
    expect(guardar).not.toHaveBeenCalled();
  });

  // Hallazgo 7 de la revisión (5 dic 2026). Decisión de Agustín: al entrar
  // manda el idioma de la cuenta
  it('cambiar el idioma con la sesión sin confirmar no se guarda; al confirmarse, manda el de la cuenta', async () => {
    sesion = { sinConfirmar: true, user: { id: 'u-1' } };
    const { rerender } = render(<Prueba />);
    await espera();
    await cambia('en');
    expect(guardar).not.toHaveBeenCalled();
    conUsuario({ language: 'es', time_zone: ZONA });
    rerender(<Prueba />);
    await espera();
    expect(i18n.resolvedLanguage).toBe('es');
    expect(guardar).not.toHaveBeenCalled();
  });

  it('cambiado sin confirmar y la cuenta sin idioma: al confirmarse se guarda el que se ve', async () => {
    sesion = { sinConfirmar: true, user: { id: 'u-1' } };
    const { rerender } = render(<Prueba />);
    await espera();
    await cambia('en');
    conUsuario({ language: null, time_zone: ZONA });
    rerender(<Prueba />);
    await espera();
    expect(guardar).toHaveBeenCalledTimes(1);
    expect(guardar).toHaveBeenCalledWith({ language: 'en' });
  });

  it('un cambio que falla y otro al mismo idioma: el segundo se vuelve a mandar', async () => {
    conUsuario({ language: 'es', time_zone: ZONA });
    render(<Prueba />);
    await espera();
    guardar.mockRejectedValueOnce(new Error('red'));
    await cambia('en');
    await cambia('en');
    expect(guardar).toHaveBeenCalledTimes(2);
    expect(guardar).toHaveBeenLastCalledWith({ language: 'en' });
  });

  // B3 (revisión de seguridad): el selector se guarda tras 1 s sin cambios
  it('B3: ir y volver de idioma en menos de 1 s no manda nada', async () => {
    conUsuario({ language: 'es', time_zone: ZONA });
    render(<Prueba />);
    await espera();
    await act(async () => {
      await i18n.changeLanguage('en');
      vi.advanceTimersByTime(300);
      await i18n.changeLanguage('es');
      vi.advanceTimersByTime(ESPERA_DEL_IDIOMA_MS);
    });
    expect(guardar).not.toHaveBeenCalled();
  });

  it('B3: varios cambios seguidos: uno solo, con el último', async () => {
    conUsuario({ language: 'es', time_zone: ZONA });
    render(<Prueba />);
    await espera();
    await act(async () => {
      await i18n.changeLanguage('en');
      vi.advanceTimersByTime(500);
      await i18n.changeLanguage('es');
      vi.advanceTimersByTime(500);
      await i18n.changeLanguage('en');
      vi.advanceTimersByTime(ESPERA_DEL_IDIOMA_MS - 1);
    });
    expect(guardar).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(guardar).toHaveBeenCalledTimes(1);
    expect(guardar).toHaveBeenCalledWith({ language: 'en' });
  });

  it('B4: la sesión con otros nombres de campo no se lee a mano en el hook (selector único)', async () => {
    const { preferenciasDelUsuario } =
      await import('../services/preferenciasConocidas');
    expect(
      preferenciasDelUsuario({ language: 'en', time_zone: 'Asia/Tokyo' }),
    ).toEqual({
      conLosCampos: true,
      idioma: 'en',
      zona: 'Asia/Tokyo',
    });
    expect(preferenciasDelUsuario({ id: 'u-1' })).toEqual({
      conLosCampos: false,
      idioma: null,
      zona: null,
    });
    expect(preferenciasDelUsuario(null)).toEqual({
      conLosCampos: false,
      idioma: null,
      zona: null,
    });
  });

  // CodeRabbit #10: una petición a la vez, en orden, contra lo confirmado
  it('#10: con un guardado en vuelo, el siguiente espera y sale después, con el último elegido', async () => {
    conUsuario({ language: 'es', time_zone: ZONA });
    render(<Prueba />);
    await espera();
    let sueltaEn;
    guardar.mockReturnValueOnce(new Promise((r) => (sueltaEn = r)));
    await cambia('en');
    expect(guardar).toHaveBeenCalledTimes(1);
    await cambia('es');
    await cambia('en');
    // Nada sale a la vez: espera a la anterior
    expect(guardar).toHaveBeenCalledTimes(1);
    await cambia('es');
    await act(async () => {
      sueltaEn({ language: 'en', timeZone: ZONA });
    });
    expect(guardar).toHaveBeenCalledTimes(2);
    expect(guardar).toHaveBeenLastCalledWith({ language: 'es' });
  });

  it('#10: una vieja que falla no deshace la elección nueva', async () => {
    conUsuario({ language: 'es', time_zone: ZONA });
    render(<Prueba />);
    await espera();
    let fallaEn;
    guardar.mockReturnValueOnce(
      new Promise((_, rechaza) => (fallaEn = rechaza)),
    );
    await cambia('en');
    await cambia('es');
    await act(async () => {
      fallaEn(new Error('red'));
    });
    // La cuenta sigue en «es», que es lo último elegido: nada más que mandar
    expect(guardar).toHaveBeenCalledTimes(1);
    // Y elegir «en» otra vez se vuelve a mandar
    await cambia('en');
    expect(guardar).toHaveBeenCalledTimes(2);
    expect(guardar).toHaveBeenLastCalledWith({ language: 'en' });
  });

  it('#10: falla «en» y se elige «es» mientras: al fallar, sale «es» si la cuenta no lo tiene', async () => {
    conUsuario({ language: null, time_zone: ZONA });
    i18n.resolvedLanguage = 'en';
    let falla;
    guardar.mockReturnValueOnce(new Promise((_, rechaza) => (falla = rechaza)));
    render(<Prueba />);
    await espera();
    // El primer guardado (el de entrar, «en») está en vuelo
    expect(guardar).toHaveBeenCalledWith({ language: 'en' });
    await cambia('es');
    await act(async () => {
      falla(new Error('red'));
    });
    expect(guardar).toHaveBeenCalledTimes(2);
    expect(guardar).toHaveBeenLastCalledWith({ language: 'es' });
  });

  it('#10: la cuenta tiene «en» y se elige «es»: se guarda', async () => {
    conUsuario({ language: 'en', time_zone: ZONA });
    render(<Prueba />);
    await espera();
    await cambia('es');
    expect(guardar).toHaveBeenCalledWith({ language: 'es' });
  });
});

// Pasada E2E en el Kind (8 dic 2026): con react-i18next 18, el `i18n` de
// `useTranslation` es otro tras cada cambio de idioma; el efecto del selector se
// rehacía justo después y su limpieza cancelaba la espera: no salía nada
describe('usePreferenciasDeLaCuenta: el selector con el i18n que cambia (P1–P8)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    olvidaLasPreferencias();
    guardar.mockReset();
    guardar.mockResolvedValue({ language: 'es', timeZone: ZONA });
    i18n.resolvedLanguage = 'es';
    i18n.language = 'es';
    i18n.changeLanguage.mockClear();
    oyentes.clear();
    avisosDeReact.clear();
    envoltorio = null;
  });
  afterEach(() => {
    vi.useRealTimers();
    sesion = { user: null, sinConfirmar: false };
  });

  // Un toque en el selector: su propio act, como un clic de verdad
  const toca = (lng) =>
    act(async () => {
      await i18n.changeLanguage(lng);
    });
  const pasa = (ms) =>
    act(async () => {
      vi.advanceTimersByTime(ms);
    });

  it('P1: con sesión, cambiar a EN manda una sola petición tras la espera', async () => {
    conUsuario({ language: 'es', time_zone: ZONA });
    render(<Prueba />);
    await espera();
    await toca('en');
    await pasa(ESPERA_DEL_IDIOMA_MS - 1);
    expect(guardar).not.toHaveBeenCalled();
    await pasa(1);
    expect(guardar).toHaveBeenCalledTimes(1);
    expect(guardar).toHaveBeenCalledWith({ language: 'en' });
    await pasa(ESPERA_DEL_IDIOMA_MS * 5);
    expect(guardar).toHaveBeenCalledTimes(1);
  });

  it('P2: varios toques seguidos: una sola petición, con el último', async () => {
    conUsuario({ language: 'es', time_zone: ZONA });
    render(<Prueba />);
    await espera();
    await toca('en');
    await pasa(400);
    await toca('es');
    await pasa(400);
    await toca('en');
    await pasa(ESPERA_DEL_IDIOMA_MS);
    expect(guardar).toHaveBeenCalledTimes(1);
    expect(guardar).toHaveBeenCalledWith({ language: 'en' });
  });

  it('P3: cambiar y cerrar sesión antes de la espera: no sale nada', async () => {
    conUsuario({ language: 'es', time_zone: ZONA });
    const { rerender } = render(<Prueba />);
    await espera();
    await toca('en');
    await pasa(300);
    sesion = { user: null, sinConfirmar: false };
    rerender(<Prueba />);
    await pasa(ESPERA_DEL_IDIOMA_MS * 3);
    expect(guardar).not.toHaveBeenCalled();
  });

  it('P4: cambiar, cerrar y entrar con OTRA cuenta antes de la espera: no se manda a la nueva', async () => {
    conUsuario({ language: 'es', time_zone: ZONA });
    const { rerender } = render(<Prueba />);
    await espera();
    await toca('en');
    await pasa(300);
    sesion = { user: null, sinConfirmar: false };
    rerender(<Prueba />);
    olvidaLasPreferencias();
    sesion = {
      sinConfirmar: false,
      user: { id: 'u-2', language: 'en', time_zone: ZONA },
    };
    rerender(<Prueba />);
    await espera();
    await pasa(ESPERA_DEL_IDIOMA_MS * 3);
    expect(guardar).not.toHaveBeenCalled();
  });

  it('P5: desmontar durante la espera: no sale nada', async () => {
    conUsuario({ language: 'es', time_zone: ZONA });
    const { unmount } = render(<Prueba />);
    await espera();
    await toca('en');
    unmount();
    await pasa(ESPERA_DEL_IDIOMA_MS * 3);
    expect(guardar).not.toHaveBeenCalled();
  });

  it('P6: la sesión vuelve con otro objeto (misma cuenta) durante la espera: sigue saliendo una', async () => {
    conUsuario({ language: 'es', time_zone: ZONA });
    const { rerender } = render(<Prueba />);
    await espera();
    await toca('en');
    await pasa(300);
    // Un refresco de la sesión: objeto nuevo, mismos datos
    conUsuario({ language: 'es', time_zone: ZONA });
    rerender(<Prueba />);
    await pasa(300);
    conUsuario({ language: 'es', time_zone: ZONA });
    rerender(<Prueba />);
    await pasa(ESPERA_DEL_IDIOMA_MS);
    expect(guardar).toHaveBeenCalledTimes(1);
    expect(guardar).toHaveBeenCalledWith({ language: 'en' });
  });

  it('P7: al entrar con la cuenta sin idioma se guarda el de la interfaz una sola vez', async () => {
    i18n.resolvedLanguage = 'en';
    i18n.language = 'en';
    conUsuario({ language: null, time_zone: null });
    const { rerender } = render(<Prueba />);
    await espera();
    conUsuario({ language: null, time_zone: null });
    rerender(<Prueba />);
    await pasa(ESPERA_DEL_IDIOMA_MS * 3);
    expect(guardar).toHaveBeenCalledTimes(1);
    expect(guardar).toHaveBeenCalledWith({ language: 'en', timeZone: ZONA });
  });

  it('P8: al entrar con la cuenta en EN la interfaz pasa a EN y no se manda nada, ni tras la espera', async () => {
    conUsuario({ language: 'en', time_zone: ZONA });
    render(<Prueba />);
    await espera();
    await pasa(ESPERA_DEL_IDIOMA_MS * 3);
    expect(i18n.changeLanguage).toHaveBeenCalledTimes(1);
    expect(i18n.changeLanguage).toHaveBeenCalledWith('en');
    expect(guardar).not.toHaveBeenCalled();
  });
});

describe('usePreferenciasDeLaCuenta: la instancia fija de i18next', () => {
  // El `i18n` (y el `t`) de `useTranslation` cambian con el idioma; en las
  // dependencias de un efecto cancelaban la espera antes de guardar
  it('no importa react-i18next (ni su useTranslation)', () => {
    expect(fuenteDelHook).not.toMatch(/from 'react-i18next'/);
    expect(fuenteDelHook).toMatch(/import i18n from 'i18next';/);
  });
});
