import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router';

// La sesión compartida, a mano: se lee sin preguntar al servidor
const sesion = vi.hoisted(() => {
  let estado = { user: null };
  const oyentes = new Set();
  return {
    pon: (nuevo) => {
      estado = nuevo;
      oyentes.forEach((o) => o());
    },
    lee: () => estado,
    suscribe: (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
  };
});
const consulta = vi.hoisted(() => vi.fn());
vi.mock('../../services/sesionCompartida', () => ({
  loQueHaySobreLaSesion: () => sesion.lee(),
  suscribeALaSesion: (o) => sesion.suscribe(o),
  consultaLaSesion: (...a) => consulta(...a),
}));
vi.mock('../../domain/services/aceptacionDeTerminos', () => ({
  debeAceptarLosTerminos: (u) => Boolean(u?.terminosPendientes),
}));

const montajes = vi.hoisted(() => ({ n: 0, falla: false }));
vi.mock('./CuentaEnSegundoPlano', async () => {
  const { useEffect } = await import('react');
  const CuentaDePrueba = () => {
    useEffect(() => {
      montajes.n += 1;
    }, []);
    if (montajes.falla) throw new Error('trozo que no llega');
    return <span data-testid="en-segundo-plano" />;
  };
  return { default: CuentaDePrueba };
});
vi.mock('../../utils/registraElFallo', () => ({ registraElFallo: vi.fn() }));
// La descarga del trozo: las primeras `fallos.n` fallan (sin red), como
// `lazyWithRetry` tras sus dos intentos
const fallos = vi.hoisted(() => ({ n: 0, cargas: 0 }));
vi.mock('../../utils/lazyWithRetry', () => ({
  cargarConReintento: (carga) => {
    fallos.cargas += 1;
    if (fallos.n > 0) {
      fallos.n -= 1;
      return Promise.reject(new Error('sin red'));
    }
    return carga();
  },
}));

const { default: MontajeDeLaCuenta } = await import('./MontajeDeLaCuenta');

let ir;
const Navegador = () => {
  ir = useNavigate();
  return null;
};
const monta = (ruta = '/dashboard') =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Navegador />
      <Routes>
        <Route path="*" element={<span>pantalla</span>} />
      </Routes>
      <MontajeDeLaCuenta />
    </MemoryRouter>,
  );

describe('MontajeDeLaCuenta (revisión 1, 5 y 6)', () => {
  beforeEach(() => {
    fallos.n = 0;
    fallos.cargas = 0;
    montajes.n = 0;
    montajes.falla = false;
    consulta.mockClear();
    sesion.pon({ user: null });
  });

  it('sin sesión no monta nada ni pregunta por ella', async () => {
    monta('/privacy');
    await act(async () => {});
    expect(screen.queryByTestId('en-segundo-plano')).toBeNull();
    expect(consulta).not.toHaveBeenCalled();
  });

  it('con sesión y los Términos aceptados, lo monta', async () => {
    sesion.pon({ user: { id: 'u-1' } });
    monta();
    expect(await screen.findByTestId('en-segundo-plano')).toBeInTheDocument();
  });

  it('con los Términos pendientes, no (la API respondería 403)', async () => {
    sesion.pon({ user: { id: 'u-1', terminosPendientes: true } });
    monta();
    await act(async () => {});
    expect(screen.queryByTestId('en-segundo-plano')).toBeNull();
  });

  it('6 y 5: no depende de la ruta: en una pública sigue montado, sin volver a montarse', async () => {
    sesion.pon({ user: { id: 'u-1' } });
    monta('/dashboard');
    await screen.findByTestId('en-segundo-plano');
    await act(async () => ir('/privacy'));
    await act(async () => ir('/dashboard'));
    await act(async () => ir('/terms'));
    expect(screen.getByTestId('en-segundo-plano')).toBeInTheDocument();
    expect(montajes.n).toBe(1);
  });

  it('se desmonta al cerrar la sesión', async () => {
    sesion.pon({ user: { id: 'u-1' } });
    monta();
    await screen.findByTestId('en-segundo-plano');
    act(() => sesion.pon({ user: null }));
    expect(screen.queryByTestId('en-segundo-plano')).toBeNull();
  });

  it('1: si falla, no pinta nada y la aplicación sigue', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      montajes.falla = true;
      sesion.pon({ user: { id: 'u-1' } });
      monta();
      await act(async () => {});
      expect(screen.getByText('pantalla')).toBeInTheDocument();
      expect(screen.queryByTestId('en-segundo-plano')).toBeNull();
    } finally {
      consola.mockRestore();
    }
  });

  it('B6: si falló, vuelve a probar al volver la red', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      montajes.falla = true;
      sesion.pon({ user: { id: 'u-1' } });
      monta();
      await act(async () => {});
      expect(screen.queryByTestId('en-segundo-plano')).toBeNull();
      montajes.falla = false;
      await act(async () => {
        globalThis.dispatchEvent(new globalThis.Event('online'));
      });
      expect(await screen.findByTestId('en-segundo-plano')).toBeInTheDocument();
    } finally {
      consola.mockRestore();
    }
  });

  it('B6: si falló, otra cuenta empieza de cero', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      montajes.falla = true;
      sesion.pon({ user: { id: 'u-1' } });
      monta();
      await act(async () => {});
      montajes.falla = false;
      act(() => sesion.pon({ user: { id: 'u-2' } }));
      expect(await screen.findByTestId('en-segundo-plano')).toBeInTheDocument();
    } finally {
      consola.mockRestore();
    }
  });

  it('B6: volver la red sin haber fallado no lo vuelve a montar', async () => {
    sesion.pon({ user: { id: 'u-1' } });
    monta();
    await screen.findByTestId('en-segundo-plano');
    await act(async () => {
      globalThis.dispatchEvent(new globalThis.Event('online'));
    });
    expect(montajes.n).toBe(1);
  });

  it('#5: la descarga falla sin red; al volver la red se descarga de nuevo y se monta', async () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      fallos.n = 1;
      sesion.pon({ user: { id: 'u-1' } });
      monta();
      await act(async () => {});
      expect(screen.queryByTestId('en-segundo-plano')).toBeNull();
      expect(screen.getByText('pantalla')).toBeInTheDocument();
      await act(async () => {
        globalThis.dispatchEvent(new globalThis.Event('online'));
      });
      expect(await screen.findByTestId('en-segundo-plano')).toBeInTheDocument();
      expect(fallos.cargas).toBe(2);
    } finally {
      consola.mockRestore();
    }
  });

  it('#5: lo que ya cargó no se vuelve a descargar al volver la red', async () => {
    sesion.pon({ user: { id: 'u-1' } });
    monta();
    await screen.findByTestId('en-segundo-plano');
    await act(async () => {
      globalThis.dispatchEvent(new globalThis.Event('online'));
    });
    expect(fallos.cargas).toBe(1);
    expect(montajes.n).toBe(1);
  });
});
