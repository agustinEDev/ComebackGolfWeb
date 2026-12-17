import { afterEach, describe, it, expect, vi } from 'vitest';
import { lazy } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

/**
 * Si no llega el trozo de la hoja (sin red y sin service worker: C28 del Kind,
 * 17 dic), el fallo se queda en el botón y la pantalla sigue.
 *
 *   #   | situación                              | qué pasa
 *   ----|----------------------------------------|--------------------------------------
 *   S1  | no llega, sin red                      | aviso de sin conexión junto al botón;
 *       |                                        | la pantalla sigue; se registra
 *   S2  | no llega, con red                      | «No se ha podido abrir»
 *   S3  | se vuelve a pulsar y ya llega          | la hoja abre y el aviso se va
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (c) => c, i18n: { language: 'es' } }),
}));

// La descarga del trozo, a mano: falla mientras `carga.falla`
const carga = vi.hoisted(() => ({ falla: true, intentos: 0 }));
vi.mock('../../utils/lazyWithRetry', () => ({
  lazyWithRetry: (importar) =>
    lazy(() => {
      carga.intentos += 1;
      return carga.falla
        ? Promise.reject(
            new TypeError('Failed to fetch dynamically imported module: x.js'),
          )
        : importar();
    }),
}));

const registro = vi.hoisted(() => ({ registraElFallo: vi.fn() }));
vi.mock('../../utils/registraElFallo', () => registro);

vi.mock('./HojaDeCompartir', () => ({
  default: () => <div role="dialog" aria-label="hoja" />,
}));

const { default: BotonDeCompartir } = await import('./BotonDeCompartir');

const pinta = () =>
  render(
    <main>
      <h1>Clasificación</h1>
      <BotonDeCompartir
        kind="STANDINGS"
        scope="OVERALL"
        targetId="t1"
        que="STANDINGS"
      />
    </main>,
  );

const sinRed = (sin) =>
  vi.spyOn(globalThis.navigator, 'onLine', 'get').mockReturnValue(!sin);

describe('BotonDeCompartir sin el trozo de la hoja', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    carga.falla = true;
    carga.intentos = 0;
    registro.registraElFallo.mockClear();
  });

  it('S1: sin red, el aviso junto al botón y la pantalla sigue', async () => {
    sinRed(true);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    pinta();

    fireEvent.click(screen.getByRole('button', { name: 'share.button' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'share.openOffline',
    );
    expect(
      screen.getByRole('heading', { name: 'Clasificación' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'share.button' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(registro.registraElFallo).toHaveBeenCalledWith(
      'BotonDeCompartir',
      expect.any(String),
      expect.any(TypeError),
    );
  });

  it('S2-S3: con red, «no se ha podido abrir»; al volver a pulsar, abre', async () => {
    sinRed(false);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    pinta();

    fireEvent.click(screen.getByRole('button', { name: 'share.button' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'share.openFailed',
    );

    // Vuelve la red: otra descarga, no la promesa rechazada que React guarda
    carga.falla = false;
    fireEvent.click(screen.getByRole('button', { name: 'share.button' }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(carga.intentos).toBe(2);
  });
});
