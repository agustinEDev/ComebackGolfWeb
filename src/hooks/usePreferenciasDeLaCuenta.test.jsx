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

const { usePreferenciasDeLaCuenta, zonaDelDispositivo } =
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

describe('usePreferenciasDeLaCuenta (casos 1, 2 y 3)', () => {
  beforeEach(() => {
    olvidaLasPreferencias();
    guardar.mockReset();
    guardar.mockResolvedValue({ language: 'es', timeZone: ZONA });
    i18n.resolvedLanguage = 'es';
    i18n.language = 'es';
    i18n.changeLanguage.mockClear();
    oyentes.clear();
  });
  afterEach(() => {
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
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    expect(guardar).toHaveBeenCalledWith({ language: 'en' });
    guardar.mockClear();
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    expect(guardar).not.toHaveBeenCalled();
  });

  it('si guardarlo falla, la interfaz se queda cambiada y no se avisa; el siguiente cambio vuelve a probar', async () => {
    conUsuario({ language: 'es', time_zone: ZONA });
    render(<Prueba />);
    await espera();
    guardar.mockRejectedValueOnce(new Error('red'));
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    expect(i18n.resolvedLanguage).toBe('en');
    // Vuelve a «es», que es lo que la cuenta tiene: nada que guardar
    await act(async () => {
      await i18n.changeLanguage('es');
    });
    expect(guardar).toHaveBeenCalledTimes(1);
    // Y otra vez a «en»: se vuelve a intentar
    await act(async () => {
      await i18n.changeLanguage('en');
    });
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
    await act(async () => {
      await i18n.changeLanguage('en');
    });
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
    await act(async () => {
      await i18n.changeLanguage('en');
    });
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
    await act(async () => {
      await i18n.changeLanguage('en');
    });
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
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    expect(guardar).toHaveBeenCalledTimes(2);
    expect(guardar).toHaveBeenLastCalledWith({ language: 'en' });
  });
});
