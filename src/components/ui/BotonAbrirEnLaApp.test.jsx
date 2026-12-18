import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import BotonAbrirEnLaApp from './BotonAbrirEnLaApp';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave }),
}));

/**
 *   #   | situación                                     | resultado
 *   ----|-----------------------------------------------|-------------------------------
 *   B0a | interruptor apagado por parámetro             | no sale en ninguno, ni se
 *       |                                               | pregunta a Chrome
 *   B0b | sin decirlo: iPhone e iPad (también el que se | sale en iOS; en Android ni
 *       | presenta como Mac) encendidos, Android apagado| se pregunta a Chrome
 *   B1  | dentro de la app, o la web instalada          | no sale
 *   B2  | iPhone en el navegador                        | sale, a app.comebackgolf.com
 *   B6  | Android con la app (Chrome lo confirma)       | sale, intent:// a nuestro paquete
 *   B7  | Android sin la app, o sin la API              | no sale
 *   B8  | ordenador                                     | no sale (ni pregunta a Chrome)
 *   B9  | token sin su forma                            | no sale
 */
const REF = 'AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';
const TOKEN = 'AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_';
const NOMBRE = 'inviteLink.openInApp';
const ENCENDIDO = { ios: true, android: true };
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1';

const conApps = (apps) => ({
  getInstalledRelatedApps: vi.fn(() => Promise.resolve(apps)),
});
const NUESTRA = [{ platform: 'play', id: 'com.comebackgolf.app' }];

// En el iPhone, en el navegador, con el interruptor encendido
const enIPhone = (extra = {}) => ({
  tipo: 'c',
  token: REF,
  interruptor: ENCENDIDO,
  enLaApp: false,
  enIOS: true,
  ...extra,
});
// En Android con lo que diga Chrome
const enAndroid = (nav, extra = {}) => ({
  tipo: 'c',
  token: REF,
  interruptor: ENCENDIDO,
  enLaApp: false,
  enIOS: false,
  enAndroid: true,
  nav,
  ...extra,
});

describe('BotonAbrirEnLaApp', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('B2: en el iPhone, a la misma página en app.comebackgolf.com, en esta pestaña', () => {
    render(<BotonAbrirEnLaApp {...enIPhone()} />);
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
    render(<BotonAbrirEnLaApp {...enIPhone({ className: 'mt-6' })} />);
    expect(screen.getByRole('link', { name: NOMBRE })).toHaveClass('mt-6');
  });

  it('B2: también en la de una invitación', () => {
    render(<BotonAbrirEnLaApp {...enIPhone({ tipo: 'i', token: TOKEN })} />);
    expect(screen.getByRole('link', { name: NOMBRE })).toHaveAttribute(
      'href',
      `https://app.comebackgolf.com/i/${TOKEN}`,
    );
  });

  it('B0a: con el interruptor del iPhone apagado, no sale en el iPhone', () => {
    render(
      <BotonAbrirEnLaApp
        {...enIPhone({ interruptor: { ios: false, android: true } })}
      />,
    );
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('B0a: con el de Android apagado, ni sale ni se pregunta a Chrome', () => {
    const nav = conApps(NUESTRA);
    render(
      <BotonAbrirEnLaApp
        {...enAndroid(nav, { interruptor: { ios: true, android: false } })}
      />,
    );
    expect(screen.queryByRole('link')).toBeNull();
    expect(nav.getInstalledRelatedApps).not.toHaveBeenCalled();
  });

  it.each([
    ['el iPhone', IPHONE, 'iPhone', 5],
    [
      'el iPad',
      'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Safari/604.1',
      'iPad',
      5,
    ],
    [
      'el iPad que se presenta como Mac',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15',
      'MacIntel',
      5,
    ],
  ])(
    'B0b: sin decirlo, encendido en %s',
    (_, userAgent, platform, maxTouchPoints) => {
      vi.stubGlobal('navigator', { userAgent, platform, maxTouchPoints });
      render(<BotonAbrirEnLaApp tipo="c" token={REF} />);
      expect(screen.getByRole('link', { name: NOMBRE })).toHaveAttribute(
        'href',
        `https://app.comebackgolf.com/c/${REF}`,
      );
    },
  );

  it('B0b: sin decirlo, un Mac de verdad (sin toques) no lo ve', () => {
    vi.stubGlobal('navigator', {
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15',
      platform: 'MacIntel',
      maxTouchPoints: 0,
    });
    render(<BotonAbrirEnLaApp tipo="c" token={REF} />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('B0b: sin decirlo, apagado en Android (aún no está en Google Play)', () => {
    const getInstalledRelatedApps = vi.fn(() => Promise.resolve(NUESTRA));
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/131.0',
      platform: 'Linux',
      maxTouchPoints: 5,
      getInstalledRelatedApps,
    });
    render(<BotonAbrirEnLaApp tipo="c" token={REF} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(getInstalledRelatedApps).not.toHaveBeenCalled();
  });

  it('B1: dentro de la app o en la web instalada, nada (ni en iPhone ni en Android)', () => {
    const nav = conApps(NUESTRA);
    render(<BotonAbrirEnLaApp {...enIPhone({ enLaApp: true })} />);
    render(<BotonAbrirEnLaApp {...enAndroid(nav, { enLaApp: true })} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(nav.getInstalledRelatedApps).not.toHaveBeenCalled();
  });

  it('B6: en Android, cuando Chrome confirma la app, un intent solo a ella', async () => {
    render(
      <BotonAbrirEnLaApp
        {...enAndroid(conApps(NUESTRA), { tipo: 'i', token: TOKEN })}
      />,
    );
    const enlace = await screen.findByRole('link', { name: NOMBRE });
    expect(enlace.getAttribute('href')).toMatch(
      new RegExp(
        `^intent://www\\.comebackgolf\\.com/i/${TOKEN.replace('.', '\\.')}#Intent;scheme=https;package=com\\.comebackgolf\\.app;S\\.browser_fallback_url=`,
      ),
    );
  });

  it('B7: en Android sin la app (o sin la API), nada', async () => {
    const sin = conApps([]);
    const { rerender } = render(<BotonAbrirEnLaApp {...enAndroid(sin)} />);
    await waitFor(() => expect(sin.getInstalledRelatedApps).toHaveBeenCalled());
    expect(screen.queryByRole('link')).toBeNull();
    rerender(<BotonAbrirEnLaApp {...enAndroid({})} />);
    await Promise.resolve();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('B8: en el ordenador, nada, y no se le pregunta a Chrome', async () => {
    const nav = conApps(NUESTRA);
    render(<BotonAbrirEnLaApp {...enAndroid(nav, { enAndroid: false })} />);
    await Promise.resolve();
    expect(screen.queryByRole('link')).toBeNull();
    expect(nav.getInstalledRelatedApps).not.toHaveBeenCalled();
  });

  it('B9: con un token sin su forma, nada', async () => {
    render(<BotonAbrirEnLaApp {...enIPhone({ token: TOKEN })} />);
    render(
      <BotonAbrirEnLaApp
        {...enAndroid(conApps(NUESTRA), { tipo: 'i', token: '../x' })}
      />,
    );
    await Promise.resolve();
    await Promise.resolve();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('sin decirlo, mira el navegador: iPhone en Safari', () => {
    vi.stubGlobal('navigator', {
      userAgent: IPHONE,
      platform: 'iPhone',
      maxTouchPoints: 5,
    });
    render(<BotonAbrirEnLaApp tipo="c" token={REF} interruptor={ENCENDIDO} />);
    expect(screen.getByRole('link', { name: NOMBRE })).toBeInTheDocument();
  });

  it('B1: sin decirlo, la web añadida a la pantalla de inicio del iPhone: nada', () => {
    vi.stubGlobal('navigator', {
      userAgent: IPHONE,
      platform: 'iPhone',
      maxTouchPoints: 5,
      standalone: true,
    });
    render(<BotonAbrirEnLaApp tipo="c" token={REF} interruptor={ENCENDIDO} />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('B1: sin decirlo, dentro de la app del iPhone: nada', () => {
    vi.stubGlobal('navigator', {
      userAgent: `${IPHONE} ComebackGolfApp`,
      platform: 'iPhone',
      maxTouchPoints: 5,
    });
    render(<BotonAbrirEnLaApp tipo="c" token={REF} interruptor={ENCENDIDO} />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('sin decirlo, mira el navegador: Android con la app', async () => {
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/131.0',
      platform: 'Linux',
      maxTouchPoints: 5,
      getInstalledRelatedApps: () => Promise.resolve(NUESTRA),
    });
    render(<BotonAbrirEnLaApp tipo="c" token={REF} interruptor={ENCENDIDO} />);
    expect(
      await screen.findByRole('link', { name: NOMBRE }),
    ).toBeInTheDocument();
  });
});
