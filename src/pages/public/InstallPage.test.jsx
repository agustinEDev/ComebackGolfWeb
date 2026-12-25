import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import QRCode from 'qrcode';
import { violacionesDeAccesibilidad } from '../../pruebas/violacionesDeAccesibilidad';
import {
  resetInstallPromptCapture,
  startCapturingInstallPrompt,
} from '../../utils/installPromptCapture';
import { esDispositivoIOS, esLaAppDeLasTiendas } from '../../utils/standalone';
import InstallPage from './InstallPage';

/**
 * La página de instalar, `/app`: la dirección única del mensaje de WhatsApp y
 * del cartel con QR. Decide según el dispositivo.
 *
 *   #   | situación                                         | qué se ve / qué pasa
 *   ----|---------------------------------------------------|--------------------------------------
 *   D1  | iPhone (pestaña)                                  | insignia de la App Store grande y
 *       |                                                   | «Ábrela y crea tu cuenta»; sin QR ni
 *       |                                                   | «Instalar»
 *   D2  | iPad (se declara Mac, con pantalla táctil)        | igual que D1
 *   D3  | iPhone con la web en la pantalla de inicio        | igual que D1
 *   D4  | dentro de la app de las tiendas                   | «Ya la tienes instalada» y «Entrar» a
 *       |                                                   | /start; sin insignia ni QR
 *   A1  | Android (pestaña)                                 | insignia de Google Play grande y
 *       |                                                   | «Ábrela y crea tu cuenta»; sin QR,
 *       |                                                   | sin App Store y sin «Instalar»
 *   A2  | Android con el aviso de Chrome capturado          | igual que A1: no se usa
 *   A7  | Android con la web instalada (standalone)         | igual que A1 (como D3 en el iPhone)
 *   A8  | Android con «versión de escritorio»               | igual que A1
 *   A9  | cerró antes el aviso de abajo                     | igual que A1
 *   O1  | ordenador                                         | QR a /app con alt y las dos insignias:
 *       |                                                   | App Store y Google Play, sin pasos
 *   O2  | en los dos temas                                  | el mismo QR normal (oscuro sobre
 *       |                                                   | claro) en un recuadro claro con su
 *       |                                                   | zona tranquila, también en oscuro
 *   C1  | arriba                                            | el logo; hueco de la barra de estado
 *   C2  | abajo                                             | «Iniciar sesión» a /login y «Crear
 *       |                                                   | cuenta» a /register, en todos
 *   C5  | un solo <h1>                                      | en todos
 *   C6  | accesibilidad                                     | axe sin nada en iPhone, Android,
 *       |                                                   | instalada y ordenador
 *   C7  | indexable                                         | sin meta robots
 *   S1  | con sesión                                        | abajo «Entrar» al panel, sin «Iniciar
 *       |                                                   | sesión» ni «Crear cuenta»
 *   S2  | con sesión y ya instalada                         | solo el «Entrar» de arriba (a /start)
 *   S3  | mientras se sabe si hay sesión                    | abajo nada; pasado el tope (3 s), entrar
 *       |                                                   | o crear cuenta
 *   Q1  | el QR                                             | es exactamente el de la URL
 *       |                                                   | https://www.comebackgolf.com/app
 */

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave) => clave,
    i18n: { language: 'es' },
  }),
}));

const sesion = vi.hoisted(() => ({ user: null, loading: false }));
vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => sesion,
}));

const AGENTE = {
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.5 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.5 Safari/605.1.15',
  android:
    'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36',
  // La «versión de escritorio» de Chrome en Android: sin «Android» en el agente
  androidEscritorio:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36',
  ordenador:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36',
};

const define = (objeto, clave, value) =>
  Object.defineProperty(objeto, clave, { value, configurable: true });

const original = {
  userAgent: navigator.userAgent,
  maxTouchPoints: navigator.maxTouchPoints,
  matchMedia: window.matchMedia,
};

function comoDispositivo(
  agente,
  { tactil = 0, standalone, displayStandalone = false, plataforma } = {},
) {
  define(navigator, 'userAgent', agente);
  define(navigator, 'maxTouchPoints', tactil);
  define(navigator, 'standalone', standalone);
  define(
    navigator,
    'userAgentData',
    plataforma ? { platform: plataforma } : undefined,
  );
  window.matchMedia = (query) => ({
    matches: displayStandalone && query === '(display-mode: standalone)',
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  });
}

/** Un `beforeinstallprompt` de mentira, con su `prompt()` y su respuesta. */
function lanzaElAvisoDelNavegador(outcome = 'accepted', { falla } = {}) {
  const evento = new globalThis.Event('beforeinstallprompt', {
    cancelable: true,
  });
  evento.prompt = vi.fn(() => {
    if (falla)
      throw new globalThis.DOMException('ya usado', 'InvalidStateError');
    return Promise.resolve();
  });
  evento.userChoice = Promise.resolve({ outcome });
  act(() => {
    window.dispatchEvent(evento);
  });
  return evento;
}

// Lo mismo que le pasa App.jsx: las piezas de verdad
const DEL_ARRANQUE = {
  enLaApp: esLaAppDeLasTiendas,
  esIOS: esDispositivoIOS,
};

const pinta = () =>
  render(
    <MemoryRouter initialEntries={['/app']}>
      <Routes>
        <Route
          path="/app"
          element={<InstallPage delArranque={DEL_ARRANQUE} />}
        />
        <Route path="/start" element={<p>pantalla de arranque</p>} />
        <Route path="/login" element={<p>pantalla de login</p>} />
        <Route path="/register" element={<p>pantalla de registro</p>} />
        <Route path="/dashboard" element={<p>el panel</p>} />
      </Routes>
    </MemoryRouter>,
  );

const insignia = () =>
  screen.queryByRole('link', { name: 'appStore.badgeAlt' });
const dePlay = () =>
  screen.queryByRole('link', { name: 'googlePlay.badgeAlt' });
// Nada de instalar la web: ni botón ni pasos a mano
const botonDeInstalar = () => screen.queryByRole('button');
const pasos = () => screen.queryByRole('list');
const qr = () => screen.queryAllByAltText('installPage.desktop.qrAlt');

beforeEach(() => {
  sesion.user = null;
  sesion.loading = false;
  resetInstallPromptCapture();
  startCapturingInstallPrompt();
  localStorage.clear();
});

afterEach(() => {
  resetInstallPromptCapture();
  define(navigator, 'userAgent', original.userAgent);
  define(navigator, 'maxTouchPoints', original.maxTouchPoints);
  define(navigator, 'standalone', undefined);
  define(navigator, 'userAgentData', undefined);
  window.matchMedia = original.matchMedia;
});

describe('iPhone y iPad', () => {
  it.each([
    ['D1: iPhone', AGENTE.iphone, {}],
    ['D2: iPad', AGENTE.ipad, { tactil: 5 }],
    ['D3: iPhone con la web instalada', AGENTE.iphone, { standalone: true }],
  ])('%s: la App Store y «Ábrela y crea tu cuenta»', (_, agente, opciones) => {
    comoDispositivo(agente, opciones);
    pinta();

    expect(insignia()).toHaveAttribute(
      'href',
      expect.stringContaining('apps.apple.com'),
    );
    // Grande: más que los 40 px del mínimo
    const imagen = insignia().querySelector('img');
    expect(Number(imagen.getAttribute('height'))).toBeGreaterThan(40);
    expect(screen.getByText('installPage.ios.body')).toBeInTheDocument();
    expect(dePlay()).toBeNull();
    expect(botonDeInstalar()).toBeNull();
    expect(pasos()).toBeNull();
    expect(qr()).toHaveLength(0);
    expect(screen.queryByText('installPage.installed.title')).toBeNull();
  });
});

describe('ya instalada', () => {
  it.each([
    [
      'D4: la app de las tiendas en iOS',
      `${AGENTE.iphone} ComebackGolfApp/1.2`,
      {},
    ],
    [
      'D4: la app de las tiendas en Android',
      `${AGENTE.android} ComebackGolfApp/1.2`,
      {},
    ],
  ])(
    '%s: «Ya la tienes instalada» y «Entrar» a /start',
    (_, agente, opciones) => {
      comoDispositivo(agente, opciones);
      pinta();

      expect(
        screen.getByRole('heading', {
          level: 1,
          name: 'installPage.installed.title',
        }),
      ).toBeInTheDocument();
      expect(insignia()).toBeNull();
      expect(dePlay()).toBeNull();
      expect(botonDeInstalar()).toBeNull();
      expect(pasos()).toBeNull();
      expect(qr()).toHaveLength(0);

      fireEvent.click(
        screen.getByRole('link', { name: 'installPage.installed.enter' }),
      );
      expect(screen.getByText('pantalla de arranque')).toBeInTheDocument();
    },
  );
});

describe('Android', () => {
  const conElAvisoDeChrome = () => lanzaElAvisoDelNavegador();
  const conElAvisoDeAbajoCerrado = () => {
    localStorage.setItem('pwa_install_dismissed', String(Date.now()));
    localStorage.setItem('google_play_notice_dismissed', String(Date.now()));
  };

  it.each([
    ['A1: Android', AGENTE.android, {}, null],
    ['A2: con el aviso de Chrome', AGENTE.android, {}, conElAvisoDeChrome],
    [
      'A7: con la web instalada',
      AGENTE.android,
      { displayStandalone: true },
      null,
    ],
    [
      'A8: con la «versión de escritorio»',
      AGENTE.androidEscritorio,
      { plataforma: 'Android' },
      null,
    ],
    [
      'A9: con el aviso de abajo cerrado',
      AGENTE.android,
      {},
      conElAvisoDeAbajoCerrado,
    ],
  ])(
    '%s: Google Play y «Ábrela y crea tu cuenta»',
    (_, agente, opciones, antes) => {
      comoDispositivo(agente, opciones);
      antes?.();
      pinta();

      expect(
        screen.getByRole('heading', {
          level: 1,
          name: 'installPage.android.title',
        }),
      ).toBeInTheDocument();
      expect(dePlay()).toHaveAttribute(
        'href',
        'https://play.google.com/store/apps/details?id=com.comebackgolf.app',
      );
      // Grande: más que los 40 px del mínimo
      const imagen = dePlay().querySelector('img');
      expect(Number(imagen.getAttribute('height'))).toBeGreaterThan(40);
      expect(screen.getByText('installPage.android.body')).toBeInTheDocument();
      expect(insignia()).toBeNull();
      expect(botonDeInstalar()).toBeNull();
      expect(pasos()).toBeNull();
      expect(qr()).toHaveLength(0);
      expect(screen.queryByText('installPage.installed.title')).toBeNull();
    },
  );

  it('A2: un aviso de Chrome que llega después no cambia nada', () => {
    comoDispositivo(AGENTE.android);
    pinta();

    lanzaElAvisoDelNavegador();

    expect(dePlay()).toBeInTheDocument();
    expect(botonDeInstalar()).toBeNull();
  });
});

describe('ordenador', () => {
  it('O1: el QR a /app y las dos tiendas, cada una bajo su móvil', () => {
    comoDispositivo(AGENTE.ordenador);
    pinta();

    const imagenes = qr();
    expect(imagenes).toHaveLength(1);
    expect(imagenes[0].getAttribute('src')).toBe('/images/instalar/qr-app.svg');
    expect(insignia()).toBeInTheDocument();
    expect(dePlay()).toBeInTheDocument();
    expect(pasos()).toBeNull();
    expect(botonDeInstalar()).toBeNull();
    // Cada insignia, tras el título de su móvil
    const sigue = (a, b) =>
      a.compareDocumentPosition(b) &
      globalThis.Node.DOCUMENT_POSITION_FOLLOWING;
    const iphone = screen.getByRole('heading', {
      name: 'installPage.desktop.iphone',
    });
    const android = screen.getByRole('heading', {
      name: 'installPage.desktop.android',
    });
    expect(sigue(iphone, insignia())).toBeTruthy();
    expect(sigue(insignia(), android)).toBeTruthy();
    expect(sigue(android, dePlay())).toBeTruthy();
  });

  it('O2: el mismo QR en los dos temas, sin esconderlo según el tema', () => {
    comoDispositivo(AGENTE.ordenador);
    pinta();

    const [imagen] = qr();
    expect(imagen).not.toHaveClass('solo-claro');
    expect(imagen).not.toHaveClass('solo-oscuro');
  });

  it('O2: el QR es oscuro sobre claro y lleva su zona tranquila (4 módulos)', () => {
    const svg = readFileSync(
      resolve(process.cwd(), 'public/images/instalar/qr-app.svg'),
      'utf8',
    );
    const [, lado] = svg.match(/viewBox="0 0 (\d+) \1"/);
    // El fondo, claro y de lado a lado: también el margen
    expect(svg).toContain(`<path fill="#f8f7f2" d="M0 0h${lado}v${lado}H0z"/>`);
    // Los módulos, oscuros; el primero empieza a 4 módulos del borde
    expect(svg).toMatch(/<path stroke="#222d24" d="M4 4\.5h7/);
  });
});

describe('común', () => {
  const todos = [
    ['iPhone', AGENTE.iphone, {}],
    ['Android', AGENTE.android, {}],
    ['instalada', `${AGENTE.android} ComebackGolfApp/1.2`, {}],
    ['ordenador', AGENTE.ordenador, {}],
  ];

  it.each(todos)(
    'C1 y C5 (%s): el logo arriba y un solo <h1>',
    (_, agente, op) => {
      comoDispositivo(agente, op);
      const { container } = pinta();

      // El del tema claro y el del oscuro: el CSS esconde el que no toca
      expect(
        screen.getAllByRole('img', { name: 'Comeback Golf' }).length,
      ).toBeGreaterThan(0);
      expect(container.querySelectorAll('h1')).toHaveLength(1);
      expect(container.querySelector('main').className).toContain(
        'env(safe-area-inset-top)',
      );
    },
  );

  it.each(todos)('C2 (%s): «Iniciar sesión» a /login', (_, agente, op) => {
    comoDispositivo(agente, op);
    pinta();

    expect(screen.getByText('installPage.haveAccount')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'installPage.signIn' }));
    expect(screen.getByText('pantalla de login')).toBeInTheDocument();
  });

  it.each(todos)('C2 (%s): «Crear cuenta» a /register', (_, agente, op) => {
    comoDispositivo(agente, op);
    pinta();

    fireEvent.click(screen.getByRole('link', { name: 'installPage.signUp' }));
    expect(screen.getByText('pantalla de registro')).toBeInTheDocument();
  });

  it.each(todos)(
    'C6 (%s): sin violaciones de accesibilidad',
    async (_, agente, op) => {
      comoDispositivo(agente, op);
      const { container } = pinta();
      expect(await violacionesDeAccesibilidad(container)).toEqual([]);
    },
  );

  it('C7: se puede indexar (sin meta robots)', () => {
    comoDispositivo(AGENTE.ordenador);
    pinta();
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
    expect(document.querySelector('meta[name="robots"]')).toBeNull();
  });
});

describe('con sesión', () => {
  it.each([
    ['iPhone', AGENTE.iphone],
    ['Android', AGENTE.android],
    ['ordenador', AGENTE.ordenador],
  ])(
    'S1 (%s): abajo «Entrar» al panel, sin entrar ni crear cuenta',
    (_, agente) => {
      sesion.user = { id: 'u-1' };
      comoDispositivo(agente);
      pinta();

      expect(screen.queryByText('installPage.haveAccount')).toBeNull();
      expect(
        screen.queryByRole('link', { name: 'installPage.signIn' }),
      ).toBeNull();
      expect(
        screen.queryByRole('link', { name: 'installPage.signUp' }),
      ).toBeNull();
      fireEvent.click(
        screen.getByRole('link', { name: 'installPage.installed.enter' }),
      );
      expect(screen.getByText('el panel')).toBeInTheDocument();
    },
  );

  it('S2: ya instalada, solo el «Entrar» de arriba, a /start', () => {
    sesion.user = { id: 'u-1' };
    comoDispositivo(`${AGENTE.android} ComebackGolfApp/1.2`);
    pinta();

    const entrar = screen.getAllByRole('link', {
      name: 'installPage.installed.enter',
    });
    expect(entrar).toHaveLength(1);
    expect(entrar[0]).toHaveAttribute('href', '/start');
  });

  it('S3: mientras se sabe, abajo nada; pasado el tope, entrar o crear cuenta', () => {
    vi.useFakeTimers();
    try {
      sesion.loading = true;
      comoDispositivo(AGENTE.iphone);
      pinta();

      expect(
        screen.queryByRole('link', { name: 'installPage.signIn' }),
      ).toBeNull();
      expect(
        screen.queryByRole('link', { name: 'installPage.installed.enter' }),
      ).toBeNull();
      act(() => vi.advanceTimersByTime(2999));
      expect(
        screen.queryByRole('link', { name: 'installPage.signIn' }),
      ).toBeNull();
      act(() => vi.advanceTimersByTime(1));
      expect(
        screen.getByRole('link', { name: 'installPage.signIn' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'installPage.signUp' }),
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('el QR', () => {
  it('Q1: es exactamente el de https://www.comebackgolf.com/app', async () => {
    // Se regenera con la misma librería y opciones con que se hizo (devDependency,
    // solo para esto): si el SVG apuntara a otra dirección, no coincidiría
    const svg = readFileSync(
      resolve(process.cwd(), 'public/images/instalar/qr-app.svg'),
      'utf8',
    );
    const esperado = await QRCode.toString('https://www.comebackgolf.com/app', {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 4,
      color: { dark: '#222d24', light: '#f8f7f2' },
    });
    expect(svg).toBe(`${esperado.trim()}\n`);
  });
});
