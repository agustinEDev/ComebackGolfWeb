import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import InstallBanner from './InstallBanner';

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

// Cuántas veces se pide la guía, que es un trozo aparte
const pedidasDeLaGuia = vi.hoisted(() => ({ n: 0 }));
vi.mock('./InstallInstructionsModal', () => {
  pedidasDeLaGuia.n += 1;
  return { default: () => null };
});

/**
 * En iPhone y iPad el aviso lleva a la App Store (Agustín, 9 dic 2026): la app
 * de la tienda trae avisos y número en el icono, y añadir la web a la pantalla
 * de inicio eran cuatro pasos a mano.
 *
 *   #   dónde                              | qué dice el aviso
 *   ----|----------------------------------|-----------------------------------
 *   B1  iOS (Safari, iPad, otros)          | «descarga la app» y la insignia de
 *       |                                  | la App Store, la blanca (el aviso
 *       |                                  | es oscuro en los dos temas); sin
 *       |                                  | «cómo instalar»
 *   B2  iOS                                | no descarga la guía: no le sirve
 *   B3  iOS: cerrarlo                      | se cierra, como siempre
 *   B4  Safari en el Mac                   | su guía de siempre
 *   B5  Chrome en el ordenador             | su botón «Instalar» de siempre
 *   B6  Android (Agustín, 25 dic 2026)     | «descarga la app» y la insignia de
 *       |                                  | Google Play; sin «Instalar» ni guía
 *   B7  Android: cerrarlo                  | se cierra, como siempre
 */
const estado = (cambios) => {
  hookState.current = {
    canInstall: true,
    isIOS: false,
    isAndroid: false,
    isDesktopSafari: false,
    install: vi.fn(),
    dismiss: vi.fn(),
    ...cambios,
  };
};

describe('InstallBanner · en iOS, la App Store', () => {
  beforeEach(() => {
    estado({});
  });

  it('B1: en iOS ofrece la app de la App Store, sin la guía para añadir la web', () => {
    estado({ isIOS: true });
    render(<InstallBanner />);

    expect(screen.getByText('installBanner.appStore')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'appStore.badgeAlt' }),
    ).toHaveAttribute(
      'href',
      'https://apps.apple.com/app/comeback-golf/id6842559469',
    );
    expect(
      screen.queryByRole('button', { name: 'installModal.howTo' }),
    ).toBeNull();
  });

  it('B1: el aviso es verde oscuro en los dos temas: solo la insignia blanca', () => {
    estado({ isIOS: true });
    const { container } = render(<InstallBanner />);

    const imagenes = [...container.querySelectorAll('a img')];
    expect(imagenes).toHaveLength(1);
    expect(imagenes[0].getAttribute('src')).toContain('blanca');
  });

  it('B2: en iOS no descarga la guía de instalar', async () => {
    estado({ isIOS: true });
    render(<InstallBanner />);
    await act(async () => {
      await vi.dynamicImportSettled();
    });

    expect(pedidasDeLaGuia.n).toBe(0);
  });

  it('B3: en iOS se puede cerrar', () => {
    estado({ isIOS: true });
    render(<InstallBanner />);

    fireEvent.click(
      screen.getByRole('button', { name: 'installBanner.dismiss' }),
    );

    expect(hookState.current.dismiss).toHaveBeenCalledTimes(1);
  });

  it('B4: en Safari del Mac, su guía de siempre', () => {
    estado({ isDesktopSafari: true });
    render(<InstallBanner />);

    expect(
      screen.getByRole('button', { name: 'installModal.howTo' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'appStore.badgeAlt' }),
    ).toBeNull();
  });

  it('B5: en Chrome del ordenador, su botón «Instalar», sin tiendas', () => {
    render(<InstallBanner />);

    expect(
      screen.getByRole('button', { name: 'installBanner.install' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('B6: en Android ofrece la app de Google Play, sin «Instalar» ni la guía', () => {
    estado({ isAndroid: true });
    const { container } = render(<InstallBanner />);

    expect(screen.getByText('installBanner.googlePlay')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'googlePlay.badgeAlt' }),
    ).toHaveAttribute(
      'href',
      'https://play.google.com/store/apps/details?id=com.comebackgolf.app',
    );
    expect(container.querySelectorAll('a')).toHaveLength(1);
    expect(screen.queryByText('installBanner.appStore')).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'installBanner.install' }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'installModal.howTo' }),
    ).toBeNull();
  });

  it('B7: en Android se puede cerrar', () => {
    estado({ isAndroid: true });
    render(<InstallBanner />);

    fireEvent.click(
      screen.getByRole('button', { name: 'installBanner.dismiss' }),
    );

    expect(hookState.current.dismiss).toHaveBeenCalledTimes(1);
  });
});
