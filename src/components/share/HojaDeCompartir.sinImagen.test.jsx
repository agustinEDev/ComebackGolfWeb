import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CompartidoError } from '../../domain/value_objects/Compartido';

/**
 * La hoja con su hook de verdad: «Enviar» comparte solo el mensaje y el enlace
 * (ADR-021), así que sin vista previa sigue activo.
 *
 *   #   | situación                              | «Enviar»
 *   ----|----------------------------------------|----------------------------------------
 *   V1  | la imagen no se puede descargar (IMAGE)| activo; manda el mensaje y el enlace
 *   V2  | lo creado no trae imagen (NO_IMAGE)    | activo
 *   V3  | la hoja del sistema lanza en síncrono  | el enlace a mano, sin romper la página
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (c) => c, i18n: { language: 'es' } }),
}));
vi.mock('../../hooks/useTema', () => ({
  useTema: () => ({ tema: 'claro', alternar: () => {} }),
}));
vi.mock('../../hooks/useSinConexion', () => ({ useSinConexion: () => false }));
vi.mock('../../utils/toast', () => ({
  default: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
const casos = vi.hoisted(() => ({ crear: vi.fn(), imagen: vi.fn() }));
vi.mock('../../composition/compartidos', () => ({
  crearCompartidoUseCase: { execute: (...a) => casos.crear(...a) },
  imagenDelCompartidoUseCase: { execute: (...a) => casos.imagen(...a) },
}));

const { default: HojaDeCompartir } = await import('./HojaDeCompartir');

const URL = `https://www.comebackgolf.com/c/${'A'.repeat(32)}`;
const creado = (rutas) => ({
  url: URL,
  mensaje: 'Mira',
  rutasDeLaImagen: rutas,
});
const RUTAS = {
  light: `/api/v1/shares/${'A'.repeat(32)}/image/v1/light.png`,
  dark: `/api/v1/shares/${'A'.repeat(32)}/image/v1/dark.png`,
};

const abrir = () =>
  render(
    <HojaDeCompartir
      peticion={{ kind: 'SCORECARD', scope: 'QUICK_MATCH', targetId: 'q1' }}
      que="SCORECARD"
      memoria={{}}
      onClose={vi.fn()}
    />,
  );
const enviar = () => screen.getByRole('button', { name: 'share.sheet.send' });

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('HojaDeCompartir sin vista previa', () => {
  it('V1: si la imagen no se descarga, «Enviar» sigue y manda el mensaje y el enlace', async () => {
    casos.crear.mockResolvedValue(creado(RUTAS));
    casos.imagen.mockRejectedValue(new CompartidoError('UNKNOWN'));
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { userAgent: 'iPhone', share });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    abrir();
    await screen.findByText('share.sheet.problems.IMAGE');
    expect(enviar()).toBeEnabled();
    fireEvent.click(enviar());
    await waitFor(() =>
      expect(share).toHaveBeenCalledWith({ text: 'Mira', url: URL }),
    );
  });

  it('V2: si lo creado no trae imagen, «Enviar» sigue', async () => {
    casos.crear.mockResolvedValue(creado({ light: null, dark: null }));
    abrir();
    await screen.findByText('share.sheet.problems.NO_IMAGE');
    expect(enviar()).toBeEnabled();
  });

  it('V3: si la hoja del sistema lanza en síncrono, el enlace a mano', async () => {
    casos.crear.mockResolvedValue(creado(RUTAS));
    casos.imagen.mockReturnValue(new Promise(() => {}));
    vi.stubGlobal('navigator', {
      userAgent: 'iPhone',
      share: () => {
        throw new TypeError('roto');
      },
    });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    abrir();
    await waitFor(() => expect(enviar()).toBeEnabled());
    fireEvent.click(enviar());
    expect(await screen.findByText(URL)).toBeInTheDocument();
  });
});
