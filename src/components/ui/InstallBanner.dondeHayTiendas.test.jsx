import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';

/**
 * En las páginas que ya ofrecen sus tiendas (`/c/`, `/i/`), el aviso de abajo solo
 * sobra donde lo que ofrece es esa misma tienda (Agustín, iPhone, 17 dic 2026).
 *
 *   #   | dispositivo                         | en /c/ e /i/
 *   ----|-------------------------------------|-------------------------------------
 *   T1  | iPhone / iPad (aviso de la App Store)| no sale: la página ya la ofrece
 *   T2  | Android, sin Google Play publicado  | sale «Instalar» la web, como siempre
 *   T3  | Android, con Google Play publicado  | no sale: la página ofrece Play
 *   T4  | ordenador                           | sale «Instalar» la web
 *   T5  | iPhone en otra página               | sale, como siempre
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => key,
    i18n: { language: 'es', changeLanguage: vi.fn() },
  }),
}));

const hookState = vi.hoisted(() => ({ current: {} }));
vi.mock('../../hooks/useInstallPrompt', () => ({
  useInstallPrompt: () => hookState.current,
}));
vi.mock('./InstallInstructionsModal', () => ({ default: () => null }));
const play = vi.hoisted(() => ({ ofrecido: false }));
vi.mock('../../utils/tiendaDeGooglePlay', async (original) => ({
  ...(await original()),
  seOfreceGooglePlay: () => play.ofrecido,
}));

const { default: InstallBanner } = await import('./InstallBanner');

const estado = (cambios) => {
  hookState.current = {
    canInstall: true,
    isIOS: false,
    isDesktopSafari: false,
    install: vi.fn(),
    dismiss: vi.fn(),
    ...cambios,
  };
};
const hayAviso = (container) => container.childElementCount > 0;

describe('InstallBanner · donde la página ya ofrece sus tiendas', () => {
  beforeEach(() => {
    play.ofrecido = false;
    estado({});
  });

  it('T1: en iPhone o iPad, no sale', () => {
    estado({ isIOS: true });
    const { container } = render(<InstallBanner laPaginaOfreceSusTiendas />);
    expect(hayAviso(container)).toBe(false);
  });

  it('T2: en Android sin Google Play publicado, sale «Instalar»', () => {
    const { container } = render(<InstallBanner laPaginaOfreceSusTiendas />);
    expect(hayAviso(container)).toBe(true);
  });

  it('T3: en Android con Google Play publicado, no sale', () => {
    play.ofrecido = true;
    const { container } = render(<InstallBanner laPaginaOfreceSusTiendas />);
    expect(hayAviso(container)).toBe(false);
  });

  it('T4: en el ordenador (Safari del Mac), sale', () => {
    estado({ isDesktopSafari: true });
    const { container } = render(<InstallBanner laPaginaOfreceSusTiendas />);
    expect(hayAviso(container)).toBe(true);
  });

  it('T5: en iPhone, en otra página, sale', () => {
    estado({ isIOS: true });
    const { container } = render(<InstallBanner />);
    expect(hayAviso(container)).toBe(true);
  });
});
