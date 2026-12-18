import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import BotonDeGooglePlay, { URL_DE_GOOGLE_PLAY } from './BotonDeGooglePlay';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave }),
}));

// «Google Play» en la página de un enlace (R16): en Android y solo con la app
// publicada, que hoy no lo está
describe('BotonDeGooglePlay', () => {
  const FICHA = 'https://play.google.com/store/apps/details?id=x';

  it('la app aún no está publicada: sin dirección', () => {
    expect(URL_DE_GOOGLE_PLAY).toBeNull();
    render(<BotonDeGooglePlay enAndroid />);
    expect(screen.queryByText('inviteLink.googlePlay')).toBeNull();
  });

  it('publicada y en Android: el botón a su ficha, en otra pestaña', () => {
    render(<BotonDeGooglePlay url={FICHA} enAndroid />);
    const enlace = screen.getByRole('link', { name: 'inviteLink.googlePlay' });
    expect(enlace).toHaveAttribute('href', FICHA);
    expect(enlace).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('publicada pero fuera de Android: nada (en iPhone, el banner de Apple)', () => {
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
