import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import BotonDeGooglePlay, { URL_DE_GOOGLE_PLAY } from './BotonDeGooglePlay';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave, i18n: { language: 'es' } }),
}));

// Google Play en la página de un enlace (R16): solo en Android, con la insignia
// oficial y a la ficha de la app (publicada el 24 dic 2026)
describe('BotonDeGooglePlay', () => {
  const FICHA = 'https://play.google.com/store/apps/details?id=x';

  it('en Android, sin decir la ficha: la insignia a la de la app', () => {
    render(<BotonDeGooglePlay enAndroid />);
    const enlace = screen.getByRole('link', { name: 'googlePlay.badgeAlt' });
    expect(enlace).toHaveAttribute('href', URL_DE_GOOGLE_PLAY);
    expect(URL_DE_GOOGLE_PLAY).toContain('id=com.comebackgolf.app');
  });

  it('sin ficha, nada', () => {
    render(<BotonDeGooglePlay url={null} enAndroid />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('en Android: la insignia oficial, grande, a su ficha y en otra pestaña', () => {
    render(<BotonDeGooglePlay url={FICHA} enAndroid />);
    const enlace = screen.getByRole('link', { name: 'googlePlay.badgeAlt' });
    expect(enlace).toHaveAttribute('href', FICHA);
    expect(enlace).toHaveAttribute('target', '_blank');
    expect(enlace).toHaveAttribute('rel', 'noopener noreferrer');
    expect(enlace.querySelector('img')).toHaveAttribute(
      'src',
      '/images/tiendas/google-play-es.png',
    );
    expect(enlace.querySelector('img')).toHaveAttribute('height', '52');
  });

  it('dentro de la app de la tienda: nada, ya la tiene', () => {
    render(<BotonDeGooglePlay url={FICHA} enAndroid enLaApp />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('sin decirlo, mira si es la app de la tienda por su marca', () => {
    const antes = Object.getOwnPropertyDescriptor(
      globalThis.navigator,
      'userAgent',
    );
    const como = (value) =>
      Object.defineProperty(globalThis.navigator, 'userAgent', {
        value,
        configurable: true,
      });
    try {
      como('Mozilla/5.0 (Linux; Android 15; wv) ComebackGolfApp/1.3');
      const { unmount } = render(<BotonDeGooglePlay url={FICHA} />);
      expect(screen.queryByRole('link')).toBeNull();
      unmount();
      como('Mozilla/5.0 (Linux; Android 15) Chrome/150.0.0.0');
      render(<BotonDeGooglePlay url={FICHA} />);
      expect(screen.getByRole('link')).toBeInTheDocument();
    } finally {
      if (antes)
        Object.defineProperty(globalThis.navigator, 'userAgent', antes);
      else delete globalThis.navigator.userAgent;
    }
  });

  it('fuera de Android: nada (en iPhone, la App Store)', () => {
    render(<BotonDeGooglePlay url={FICHA} enAndroid={false} />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('sin decirlo, mira el navegador', () => {
    const antes = Object.getOwnPropertyDescriptor(
      globalThis.navigator,
      'userAgent',
    );
    Object.defineProperty(globalThis.navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Linux; Android 14)',
      configurable: true,
    });
    try {
      render(<BotonDeGooglePlay url={FICHA} />);
      expect(screen.getByRole('link')).toBeInTheDocument();
    } finally {
      if (antes)
        Object.defineProperty(globalThis.navigator, 'userAgent', antes);
      else delete globalThis.navigator.userAgent;
    }
  });
});
