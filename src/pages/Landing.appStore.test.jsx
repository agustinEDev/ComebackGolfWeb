import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { DESDE_LA_PORTADA_DE_LAS_APPS } from '../utils/standalone';

/**
 * La insignia de la App Store en la landing (Agustín, 9 dic 2026): en la
 * portada, bajo «Empezar», y en el bloque final. En iPhone y iPad sustituye a
 * «Instalar»: allí la app buena es la de la tienda, con avisos y número en el
 * icono.
 *
 *   #   dónde se abre                       | insignias | «Instalar»
 *   ----|-----------------------------------|-----------|-----------
 *   A1  iPhone o iPad, sin la app          | 2         | no
 *   A2  ordenador                          | 2         | sí
 *   A3  Android en el navegador            | 0         | sí
 *   A4  dentro de la app                   | 0         | no
 */
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1';
const ORDENADOR =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36';

let instalada = false;
let esIOS = false;

vi.mock('../hooks/useRedirectIfAuthenticated', () => ({
  useRedirectIfAuthenticated: () => false,
}));
vi.mock('../hooks/useStandalone', () => ({
  useStandalone: () => instalada,
  detectStandalone: () => instalada,
}));
vi.mock('../hooks/useInstallPrompt', () => ({
  useInstallPrompt: () => ({
    canInstall: true,
    isIOS: esIOS,
    isDesktopSafari: false,
    isInstalled: false,
    install: vi.fn(),
  }),
}));
vi.mock('../hooks/useEntryMotion', () => ({
  useEntryMotion: () => ({ animateEntry: false, animateOnScroll: false }),
}));
vi.mock('../components/layout/Header', () => ({ default: () => <header /> }));
vi.mock('../components/layout/Footer', () => ({ default: () => <div /> }));
vi.mock('../components/ui/InstallInstructionsModal', () => ({
  default: () => null,
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k) => k,
    i18n: { language: 'es' },
    ready: true,
  }),
}));

const abrir = async ({ agente, enLaApp = false }) => {
  vi.stubGlobal('navigator', { ...globalThis.navigator, userAgent: agente });
  instalada = enLaApp;
  const { default: Landing } = await import('./Landing');
  // Dentro de la app, a la landing solo se llega por su enlace
  const estado = enLaApp ? DESDE_LA_PORTADA_DE_LAS_APPS : undefined;
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/', state: estado }]}>
      <Routes>
        <Route path="/" element={<Landing />} />
      </Routes>
    </MemoryRouter>,
  );
};

const insignias = () =>
  screen.queryAllByRole('link', { name: 'appStore.badgeAlt' });
const instalar = () =>
  screen.queryByRole('button', { name: /installBanner\.install/ });

describe('Landing · la insignia de la App Store', () => {
  beforeEach(() => {
    instalada = false;
    esIOS = false;
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('A1: en iPhone o iPad, dos insignias y sin «Instalar»', async () => {
    esIOS = true;
    await abrir({ agente: IPHONE });

    expect(insignias()).toHaveLength(2);
    expect(instalar()).toBeNull();
  });

  it('A2: en el ordenador, dos insignias y «Instalar» como siempre', async () => {
    await abrir({ agente: ORDENADOR });

    expect(insignias()).toHaveLength(2);
    expect(instalar()).not.toBeNull();
  });

  it('A3: en Android, sin insignia y con «Instalar»', async () => {
    await abrir({ agente: ANDROID });

    expect(insignias()).toHaveLength(0);
    expect(instalar()).not.toBeNull();
  });

  it('A4: dentro de la app, ni insignia ni «Instalar»', async () => {
    await abrir({ agente: IPHONE, enLaApp: true });

    expect(screen.getByText('hero.subtitle')).toBeInTheDocument();
    expect(insignias()).toHaveLength(0);
    expect(instalar()).toBeNull();
  });
});
