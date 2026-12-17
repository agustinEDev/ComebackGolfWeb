import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import BotonAbrirEnLaApp from './BotonAbrirEnLaApp';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave }),
}));

/**
 *   #   | situación                                     | resultado
 *   ----|-----------------------------------------------|-------------------------------
 *   B1  | dentro de la app                              | no sale
 *   B2  | iPhone fuera de la app                        | sale, a app.comebackgolf.com
 *   B6  | Android con la app (Chrome lo confirma)       | sale, intent:// a nuestro paquete
 *   B7  | Android sin la app, o sin la API              | no sale
 *   B8  | ordenador                                     | no sale (ni pregunta a Chrome)
 *   B9  | token sin su forma                            | no sale
 */
const REF = 'AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';
const TOKEN = 'AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_';
const NOMBRE = 'inviteLink.openInApp';

const conApps = (apps) => ({
  getInstalledRelatedApps: vi.fn(() => Promise.resolve(apps)),
});
const NUESTRA = [{ platform: 'play', id: 'com.comebackgolf.app' }];

describe('BotonAbrirEnLaApp', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('B2: en el iPhone, a la misma página en app.comebackgolf.com, en esta pestaña', () => {
    render(<BotonAbrirEnLaApp tipo="c" token={REF} enLaApp={false} enIOS />);
    const enlace = screen.getByRole('link', { name: NOMBRE });
    expect(enlace).toHaveAttribute(
      'href',
      `https://app.comebackgolf.com/c/${REF}`,
    );
    // En la misma pestaña: iOS abre la app al seguir el enlace
    expect(enlace).not.toHaveAttribute('target');
    expect(enlace).toHaveAttribute('rel', 'noreferrer');
    expect(enlace).toHaveAttribute('data-testid', 'abrir-en-la-app');
  });

  it('lleva el margen que le pide la página, solo cuando sale', () => {
    render(
      <BotonAbrirEnLaApp
        tipo="c"
        token={REF}
        className="mt-6"
        enLaApp={false}
        enIOS
      />,
    );
    expect(screen.getByRole('link', { name: NOMBRE })).toHaveClass('mt-6');
  });

  it('B2: también en la de una invitación', () => {
    render(<BotonAbrirEnLaApp tipo="i" token={TOKEN} enLaApp={false} enIOS />);
    expect(screen.getByRole('link', { name: NOMBRE })).toHaveAttribute(
      'href',
      `https://app.comebackgolf.com/i/${TOKEN}`,
    );
  });

  it('B1: dentro de la app, nada (ni en iPhone ni en Android)', () => {
    const nav = conApps(NUESTRA);
    render(<BotonAbrirEnLaApp tipo="c" token={REF} enLaApp enIOS />);
    render(
      <BotonAbrirEnLaApp
        tipo="c"
        token={REF}
        enLaApp
        enIOS={false}
        enAndroid
        nav={nav}
      />,
    );
    expect(screen.queryByRole('link')).toBeNull();
    expect(nav.getInstalledRelatedApps).not.toHaveBeenCalled();
  });

  it('B6: en Android, cuando Chrome confirma la app, un intent solo a ella', async () => {
    render(
      <BotonAbrirEnLaApp
        tipo="i"
        token={TOKEN}
        enLaApp={false}
        enIOS={false}
        enAndroid
        nav={conApps(NUESTRA)}
      />,
    );
    const enlace = await screen.findByRole('link', { name: NOMBRE });
    expect(enlace).toHaveAttribute(
      'href',
      `intent://www.comebackgolf.com/i/${TOKEN}#Intent;scheme=https;package=com.comebackgolf.app;end`,
    );
  });

  it('B7: en Android sin la app (o sin la API), nada', async () => {
    const sin = conApps([]);
    const { rerender } = render(
      <BotonAbrirEnLaApp
        tipo="c"
        token={REF}
        enLaApp={false}
        enIOS={false}
        enAndroid
        nav={sin}
      />,
    );
    await waitFor(() => expect(sin.getInstalledRelatedApps).toHaveBeenCalled());
    expect(screen.queryByRole('link')).toBeNull();
    rerender(
      <BotonAbrirEnLaApp
        tipo="c"
        token={REF}
        enLaApp={false}
        enIOS={false}
        enAndroid
        nav={{}}
      />,
    );
    await Promise.resolve();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('B8: en el ordenador, nada, y no se le pregunta a Chrome', async () => {
    const nav = conApps(NUESTRA);
    render(
      <BotonAbrirEnLaApp
        tipo="c"
        token={REF}
        enLaApp={false}
        enIOS={false}
        enAndroid={false}
        nav={nav}
      />,
    );
    await Promise.resolve();
    expect(screen.queryByRole('link')).toBeNull();
    expect(nav.getInstalledRelatedApps).not.toHaveBeenCalled();
  });

  it('B9: con un token sin su forma, nada', async () => {
    render(<BotonAbrirEnLaApp tipo="c" token={TOKEN} enLaApp={false} enIOS />);
    render(
      <BotonAbrirEnLaApp
        tipo="i"
        token="../x"
        enLaApp={false}
        enIOS={false}
        enAndroid
        nav={conApps(NUESTRA)}
      />,
    );
    await Promise.resolve();
    await Promise.resolve();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('sin decirlo, mira el navegador: iPhone fuera de la app', () => {
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1',
      platform: 'iPhone',
      maxTouchPoints: 5,
    });
    render(<BotonAbrirEnLaApp tipo="c" token={REF} />);
    expect(screen.getByRole('link', { name: NOMBRE })).toBeInTheDocument();
  });

  it('sin decirlo, mira el navegador: dentro de la app del iPhone, nada', () => {
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Mobile/15E148 ComebackGolfApp',
      platform: 'iPhone',
      maxTouchPoints: 5,
    });
    render(<BotonAbrirEnLaApp tipo="c" token={REF} />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('sin decirlo, mira el navegador: Android con la app', async () => {
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/131.0',
      platform: 'Linux',
      maxTouchPoints: 5,
      getInstalledRelatedApps: () => Promise.resolve(NUESTRA),
    });
    render(<BotonAbrirEnLaApp tipo="c" token={REF} />);
    expect(
      await screen.findByRole('link', { name: NOMBRE }),
    ).toBeInTheDocument();
  });
});
