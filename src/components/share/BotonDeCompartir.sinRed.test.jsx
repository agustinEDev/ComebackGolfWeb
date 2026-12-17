import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { lazy } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';

/**
 * Si la hoja no abre (C28 del Kind, 17 dic, y las tres revisiones), el fallo se
 * queda en el botón y la pantalla sigue.
 *
 *   #   | situación                                   | qué pasa
 *   ----|---------------------------------------------|--------------------------------
 *   S1  | el trozo no llega, sin red                  | aviso de sin conexión junto al
 *       |                                             | botón; la pantalla sigue; registro
 *   S2  | no llega, con red, sin poder recargar       | «No se ha podido abrir»
 *   S3  | se vuelve a pulsar y ya llega               | la hoja abre y el aviso se va
 *   R1  | no llega, con red y se puede recargar       | recarga una vez, como la barrera
 *       | (trozo viejo tras un despliegue)            | de la app: «Actualizando», sin
 *       |                                             | aviso ni registro
 *   R2  | el eco de la recarga por trozo viejo        | «Actualizando», sin aviso
 *   E1  | la hoja revienta al pintarse (un fallo)     | a Sentry como error, y el aviso
 *   L1  | abrir, cerrar, reabrir y otro botón         | una sola carga, sin «Abriendo»
 *   A1  | el aviso, al volver la red                  | se va
 *   A2  | el aviso, a los segundos                    | se va
 *   M1  | maqueta                                     | botón y aviso en su contenedor;
 *       |                                             | el aviso, fuera del flujo
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (c) => c, i18n: { language: 'es' } }),
}));

const TROZO = 'Failed to fetch dynamically imported module: x.js';

// La descarga del trozo, a mano: falla mientras `carga.falla`
const carga = vi.hoisted(() => ({ falla: false, intentos: 0 }));
vi.mock('../../utils/lazyWithRetry', () => ({
  lazyWithRetry: (importar) =>
    lazy(() => {
      carga.intentos += 1;
      return carga.falla ? Promise.reject(new TypeError(TROZO)) : importar();
    }),
}));

const registro = vi.hoisted(() => ({ registraElFallo: vi.fn() }));
vi.mock('../../utils/registraElFallo', () => registro);
const sentry = vi.hoisted(() => ({ captureError: vi.fn() }));
vi.mock('../../utils/sentryHelpers', () => sentry);

const eco = vi.hoisted(() => ({ enCurso: false }));
vi.mock('../../utils/recargaPorTrozoViejo', () => ({
  esElEcoDeLaRecarga: () => eco.enCurso,
}));

const barrera = vi.hoisted(() => ({
  puede: false,
  puedeRecargar: vi.fn(),
  recargarTraeLaPagina: vi.fn(() => true),
  apuntarLaRecarga: vi.fn(() => true),
}));
vi.mock('../../utils/recargaDeLaBarrera', async (original) => ({
  ...(await original()),
  puedeRecargar: (...a) => barrera.puedeRecargar(...a) ?? barrera.puede,
  recargarTraeLaPagina: (...a) => barrera.recargarTraeLaPagina(...a),
  apuntarLaRecarga: (...a) => barrera.apuntarLaRecarga(...a),
}));

const hoja = vi.hoisted(() => ({ revienta: false }));
vi.mock('./HojaDeCompartir', () => ({
  default: ({ onClose }) => {
    if (hoja.revienta) throw new TypeError('x is undefined');
    return (
      <div role="dialog" aria-label="hoja">
        <button type="button" onClick={onClose}>
          cerrar
        </button>
      </div>
    );
  },
}));

// Un módulo nuevo en cada prueba: la carga de la hoja es una para todo el módulo
let BotonDeCompartir;

const pinta = (mas = null) =>
  render(
    <main>
      <h1>Clasificación</h1>
      <BotonDeCompartir
        kind="STANDINGS"
        scope="OVERALL"
        targetId="t1"
        que="STANDINGS"
        className="mt-3"
      />
      {mas}
    </main>,
  );

const pulsa = (n = 0) =>
  fireEvent.click(screen.getAllByRole('button', { name: 'share.button' })[n]);

const sinRed = (sin) =>
  vi.spyOn(globalThis.navigator, 'onLine', 'get').mockReturnValue(!sin);

const ubicacion = globalThis.location;
let recarga;

describe('BotonDeCompartir cuando la hoja no abre', () => {
  beforeEach(async () => {
    vi.resetModules();
    ({ default: BotonDeCompartir } = await import('./BotonDeCompartir'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    recarga = vi.fn();
    // jsdom no deja espiar location.reload
    Object.defineProperty(globalThis, 'location', {
      configurable: true,
      value: { ...ubicacion, reload: recarga },
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'location', {
      configurable: true,
      value: ubicacion,
    });
    vi.useRealTimers();
    vi.restoreAllMocks();
    Object.assign(carga, { falla: false, intentos: 0 });
    Object.assign(barrera, { puede: false });
    barrera.puedeRecargar.mockReset();
    barrera.recargarTraeLaPagina.mockReset().mockReturnValue(true);
    barrera.apuntarLaRecarga.mockReset().mockReturnValue(true);
    eco.enCurso = false;
    hoja.revienta = false;
    registro.registraElFallo.mockClear();
    sentry.captureError.mockClear();
  });

  it('S1: sin red, el aviso junto al botón y la pantalla sigue', async () => {
    sinRed(true);
    carga.falla = true;
    pinta();

    pulsa();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'share.openOffline',
    );
    expect(
      screen.getByRole('heading', { name: 'Clasificación' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(registro.registraElFallo).toHaveBeenCalledWith(
      'BotonDeCompartir',
      expect.any(String),
      expect.any(TypeError),
    );
    expect(sentry.captureError).not.toHaveBeenCalled();
    expect(recarga).not.toHaveBeenCalled();
  });

  it('S2-S3: con red y sin poder recargar, «no se ha podido abrir»; luego abre', async () => {
    sinRed(false);
    carga.falla = true;
    pinta();

    pulsa();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'share.openFailed',
    );
    expect(recarga).not.toHaveBeenCalled();

    // Vuelve a funcionar: otra carga, no la promesa rechazada que React guarda
    carga.falla = false;
    pulsa();

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(carga.intentos).toBe(2);
  });

  it('R1: un trozo viejo con red recarga una vez, como la barrera de la app', async () => {
    sinRed(false);
    carga.falla = true;
    barrera.puede = true;
    pinta();

    pulsa();

    expect(await screen.findByText('share.updating')).toHaveAttribute(
      'role',
      'status',
    );
    expect(barrera.apuntarLaRecarga).toHaveBeenCalledTimes(1);
    expect(recarga).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(registro.registraElFallo).not.toHaveBeenCalled();
    expect(sentry.captureError).not.toHaveBeenCalled();
  });

  it('R1b: sin poder apuntar la recarga, o si no traería la página, el aviso', async () => {
    sinRed(false);
    carga.falla = true;
    barrera.puede = true;
    barrera.apuntarLaRecarga.mockReturnValue(false);
    pinta();

    pulsa();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'share.openFailed',
    );
    expect(recarga).not.toHaveBeenCalled();

    barrera.apuntarLaRecarga.mockReturnValue(true);
    barrera.recargarTraeLaPagina.mockReturnValue(false);
    pulsa();
    await screen.findByRole('alert');
    expect(recarga).not.toHaveBeenCalled();
  });

  it('R2: el eco de la recarga, «Actualizando» y sin aviso', async () => {
    carga.falla = true;
    eco.enCurso = true;
    pinta();

    pulsa();

    expect(await screen.findByText('share.updating')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(registro.registraElFallo).not.toHaveBeenCalled();
    expect(recarga).not.toHaveBeenCalled();
  });

  it('E1: si la hoja revienta al pintarse, a Sentry como error y el aviso', async () => {
    sinRed(false);
    barrera.puede = true;
    hoja.revienta = true;
    pinta();

    pulsa();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'share.openFailed',
    );
    expect(sentry.captureError).toHaveBeenCalledWith(expect.any(TypeError), {
      level: 'error',
      tags: { modulo: 'compartir', fallo: 'hoja' },
      extra: { kind: 'STANDINGS', scope: 'OVERALL' },
    });
    expect(registro.registraElFallo).not.toHaveBeenCalled();
    expect(recarga).not.toHaveBeenCalled();
  });

  it('L1: una carga para todo el módulo: reabrir u otro botón no la repiten', async () => {
    pinta(<BotonDeCompartir kind="STATS" scope="PROFILE" que="STATS" />);

    pulsa(0);
    await screen.findByRole('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'cerrar' }));
    pulsa(0);
    // Ya descargada: ni «Abriendo» ni otra carga
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'cerrar' }));
    pulsa(1);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(carga.intentos).toBe(1);
  });

  it('A1: el aviso se va al volver la red', async () => {
    sinRed(true);
    carga.falla = true;
    pinta();
    pulsa();
    await screen.findByRole('alert');

    act(() => {
      globalThis.dispatchEvent(new globalThis.Event('online'));
    });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('A2: el aviso se va solo a los segundos', async () => {
    // Con el tiempo real corriendo también: las esperas de Testing Library
    vi.useFakeTimers({ shouldAdvanceTime: true });
    sinRed(true);
    carga.falla = true;
    pinta();
    pulsa();
    await screen.findByRole('alert');

    act(() => {
      vi.advanceTimersByTime(5900);
    });
    expect(screen.getByRole('alert')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(200);
    });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('M1: el botón y el aviso, en su propio contenedor en columna', async () => {
    sinRed(true);
    carga.falla = true;
    pinta();
    pulsa();
    const aviso = await screen.findByRole('alert');
    const boton = screen.getByRole('button', { name: 'share.button' });

    const contenedor = boton.parentElement;
    expect(contenedor).toBe(aviso.parentElement);
    expect(contenedor).toHaveClass('relative', 'inline-flex', 'mt-3');
    expect(boton).not.toHaveClass('mt-3');
    // Fuera del flujo, bajo el botón: no hace crecer ni saltar la cabecera
    expect(aviso).toHaveClass('absolute', 'top-full', 'right-0');
  });
});
