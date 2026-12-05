import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';

const guardar = vi.fn();
vi.mock('../composition', () => ({
  updateAccountPreferencesUseCase: { execute: (...a) => guardar(...a) },
}));

let sesion = { user: null, sinConfirmar: false };
vi.mock('./useAuth', () => ({ useAuth: () => sesion }));

// Un i18n de mentira con sus oyentes, como el de verdad
const oyentes = new Set();
const i18n = {
  resolvedLanguage: 'es',
  language: 'es',
  changeLanguage: vi.fn((lng) => {
    i18n.resolvedLanguage = lng;
    i18n.language = lng;
    oyentes.forEach((o) => o(lng));
    return Promise.resolve();
  }),
  on: vi.fn((evento, o) => evento === 'languageChanged' && oyentes.add(o)),
  off: vi.fn((evento, o) => oyentes.delete(o)),
};
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n }) }));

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
