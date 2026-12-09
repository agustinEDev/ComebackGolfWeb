import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import ReabrirPartidaRapida from './ReabrirPartidaRapida';
import DialogoDeReabrirRapida from './DialogoDeReabrirRapida';
import { useReaperturaDeLaRapida } from '../../hooks/useReaperturaDeLaRapida';
import { violacionesDeAccesibilidad } from '../../pruebas/violacionesDeAccesibilidad';

/**
 * «Reabrir partida» en la pantalla de la partida terminada (web #146): el
 * botón con su línea, el aviso y su hook, montados como en la página (el hook
 * y el aviso arriba, el botón en Anotar). El foco tras reabrir y la pestaña que
 * se cierra con la petición en vuelo se prueban en la página.
 *
 *   caso                                                   | qué pasa
 *   -------------------------------------------------------|-----------------------------------------------
 *   B1 se puede reabrir                                    | botón y «Puedes reabrirla hasta el {fecha} ({n} veces más)»
 *   B2 queda una                                           | «1 vez más» (plural de i18next, count 1)
 *   B3 sin saber cuántas quedan                            | la línea sin el número
 *   B4 no se puede (no la creó, plazo, límite, en juego)   | ni botón ni línea
 *   M1 tocar el botón                                      | el aviso: título, texto, «Reabrir» y «Cancelar»
 *   M2 Cancelar, Escape o tocar fuera                      | se cierra sin pedir nada
 *   M3 Reabrir y sale bien                                 | se cierra; la pantalla la pinta en juego
 *   M4 403 / plazo / límite / otro                         | su texto dentro del aviso, y se recarga
 *   M5 ya no estaba terminada (doble toque)                | se cierra sin aviso y se recarga
 *   M6 sin cobertura                                       | «Sin conexión…», no se guarda para después ni se recarga
 *   M7 en vuelo                                            | Reabrir desactivado; la salida dice «Cerrar» y que se reabre igual
 *   M8 se cierra en vuelo y luego falla                    | el fallo sale en un aviso flotante
 *   M9 se cierra en vuelo y sale bien                      | ningún aviso flotante
 *   M10 se vuelve a abrir                                  | sin el fallo de la vez anterior
 *   M11 se sale de la pantalla en vuelo y luego falla      | ni aviso flotante ni recarga
 *   M12 quien no la creó, aunque la copia diga can_reopen  | ni botón ni línea
 *   M13 la pantalla pasa a otra partida (la ruta no lleva key) | el aviso se cierra; lo que conteste
 *                                                          | la anterior no sale en esta (ni aviso, ni flotante, ni recarga)
 *   M14 vence el plazo con el aviso abierto                | «Reabrir» desactivado y «Ya no se puede reabrir»; no se envía
 *   M14b el reloj ya pasó el plazo pero no se repintó      | al pulsar se mira otra vez: no se envía
 */
const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock('../../utils/toast', () => ({ customToast: toast }));

const t = (key, opts) =>
  opts && Object.keys(opts).length
    ? `${key} ${Object.values(opts).join(' ')}`
    : key;

const AHORA = new Date('2026-12-09T10:00:00Z');
const terminada = (extra = {}) => ({
  id: 'qm-1',
  status: 'COMPLETED',
  isCompleted: true,
  canReopen: true,
  reopenUntil: '2026-12-15T17:30:00.000Z',
  reopensLeft: 3,
  ...extra,
});

/** Como en la página: el hook y el aviso arriba, el botón en su pestaña. */
const Pantalla = ({
  quickMatch,
  onReabrir,
  onRecargar,
  isCreator,
  ahora = AHORA,
}) => {
  const reapertura = useReaperturaDeLaRapida({
    t,
    quickMatchId: quickMatch?.id,
    quickMatch,
    isCreator,
    reopenMatch: onReabrir,
    refetch: onRecargar,
    ahora,
  });
  return (
    <>
      <ReabrirPartidaRapida t={t} idioma="es" reapertura={reapertura} />
      <DialogoDeReabrirRapida t={t} reapertura={reapertura} />
    </>
  );
};

const pinta = ({
  quickMatch = terminada(),
  onReabrir = vi.fn().mockResolvedValue({ ok: true }),
  onRecargar = vi.fn(),
  isCreator = true,
} = {}) => {
  const vista = render(
    <Pantalla
      quickMatch={quickMatch}
      onReabrir={onReabrir}
      onRecargar={onRecargar}
      isCreator={isCreator}
    />,
  );
  return { ...vista, onReabrir, onRecargar };
};

const abre = () =>
  fireEvent.click(
    screen.getByRole('button', { name: 'scoring.reopen.button' }),
  );

const fallo = (status, errorCode = null) =>
  Object.assign(new Error('x'), { status, errorCode });

/** Una petición que se queda en vuelo hasta que se la conteste. */
const enVuelo = () => {
  let contesta;
  const onReabrir = vi.fn(
    () =>
      new Promise((res) => {
        contesta = res;
      }),
  );
  return { onReabrir, contesta: (r) => contesta(r) };
};

describe('ReabrirPartidaRapida', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('B1: se ofrece con la fecha local y las veces que quedan', () => {
    pinta();

    expect(
      screen.getByRole('button', { name: 'scoring.reopen.button' }),
    ).toBeInTheDocument();
    const linea = screen.getByTestId('quick-match-reopen-until');
    // La fecha, en el idioma de la app y en la hora de este dispositivo
    const fecha = new Date('2026-12-15T17:30:00.000Z').toLocaleString('es', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    });
    expect(linea).toHaveTextContent(`scoring.reopen.untilTimes ${fecha} 3`);
  });

  it('B2: queda una: count 1 (singular)', () => {
    pinta({ quickMatch: terminada({ reopensLeft: 1 }) });

    expect(screen.getByTestId('quick-match-reopen-until').textContent).toMatch(
      /^scoring\.reopen\.untilTimes .+ 1$/,
    );
  });

  it('B3: sin saber cuántas quedan, la línea sin el número', () => {
    pinta({ quickMatch: terminada({ reopensLeft: null }) });

    expect(screen.getByTestId('quick-match-reopen-until').textContent).toMatch(
      /^scoring\.reopen\.until /,
    );
  });

  it.each([
    ['no la creó o sin permiso', { canReopen: false }],
    ['el plazo pasó en este reloj', { reopenUntil: '2026-12-09T09:00:00Z' }],
    [
      'en juego',
      { status: 'IN_PROGRESS', isCompleted: false, isInProgress: true },
    ],
  ])('B4: %s: ni botón ni línea', (_, extra) => {
    pinta({ quickMatch: terminada(extra) });

    expect(
      screen.queryByRole('button', { name: 'scoring.reopen.button' }),
    ).toBeNull();
    expect(screen.queryByTestId('quick-match-reopen-until')).toBeNull();
  });

  it('M1: el aviso, con su título, su texto y sus dos botones', async () => {
    pinta();
    abre();

    const dialogo = screen.getByRole('dialog', {
      name: 'scoring.reopen.confirmTitle',
    });
    expect(dialogo).toHaveTextContent('scoring.reopen.confirmBody');
    expect(
      screen.getByRole('button', { name: 'scoring.reopen.confirm' }),
    ).toBeEnabled();
    expect(
      screen.getByRole('button', { name: 'scoring.reopen.cancel' }),
    ).toBeEnabled();
    expect(await violacionesDeAccesibilidad()).toEqual([]);
  });

  it.each([
    [
      'Cancelar',
      () =>
        fireEvent.click(
          screen.getByRole('button', { name: 'scoring.reopen.cancel' }),
        ),
    ],
    ['Escape', () => fireEvent.keyDown(document, { key: 'Escape' })],
    [
      'tocar fuera',
      () => {
        const fondo = screen.getByTestId('quick-match-reopen-dialog');
        fireEvent.mouseDown(fondo);
        fireEvent.mouseUp(fondo);
        fireEvent.click(fondo);
      },
    ],
  ])('M2: %s lo cierra sin pedir nada', (_, cierra) => {
    const { onReabrir } = pinta();
    abre();

    cierra();

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onReabrir).not.toHaveBeenCalled();
  });

  it('M3: Reabrir y sale bien: se cierra', async () => {
    const { onReabrir, onRecargar } = pinta();
    abre();

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'scoring.reopen.confirm' }),
      );
    });

    expect(onReabrir).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    // La recarga ya la hace el hook al reabrir
    expect(onRecargar).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it.each([
    [fallo(403), 'scoring.reopen.errors.notCreator'],
    [fallo(409, 'REOPEN_WINDOW_CLOSED'), 'scoring.reopen.errors.windowClosed'],
    [fallo(409, 'REOPEN_LIMIT_REACHED'), 'scoring.reopen.errors.limitReached'],
    [fallo(404), 'scoring.reopen.errors.failed'],
    [fallo(500), 'scoring.reopen.errors.failed'],
  ])('M4: %o: su texto en el aviso, y se recarga', async (error, clave) => {
    const { onRecargar } = pinta({
      onReabrir: vi.fn().mockResolvedValue({ ok: false, error }),
    });
    abre();

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'scoring.reopen.confirm' }),
      );
    });

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(clave);
    expect(onRecargar).toHaveBeenCalled();
  });

  it('M5: ya no estaba terminada (doble toque): se cierra sin aviso y se recarga', async () => {
    const { onRecargar } = pinta({
      onReabrir: vi.fn().mockResolvedValue({
        ok: false,
        error: fallo(409, 'QUICK_MATCH_NOT_COMPLETED'),
      }),
    });
    abre();

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'scoring.reopen.confirm' }),
      );
    });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(onRecargar).toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('M6: sin cobertura: «Sin conexión…», sin guardar ni recargar', async () => {
    const { onRecargar } = pinta({
      onReabrir: vi.fn().mockResolvedValue({
        ok: false,
        // Lo que marca api.js cuando no hay respuesta
        error: Object.assign(new TypeError('Failed to fetch'), {
          sinConexion: true,
        }),
      }),
    });
    abre();

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'scoring.reopen.confirm' }),
      );
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'scoring.reopen.errors.offline',
    );
    expect(onRecargar).not.toHaveBeenCalled();
  });

  it('M7: en vuelo, Reabrir no se puede pulsar otra vez y la salida dice «Cerrar»', async () => {
    const { onReabrir, contesta } = enVuelo();
    pinta({ onReabrir });
    abre();

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'scoring.reopen.confirm' }),
      );
    });
    const reabrir = screen.getByRole('button', {
      name: 'scoring.reopen.confirm',
    });
    expect(reabrir).toBeDisabled();
    fireEvent.click(reabrir);
    expect(onReabrir).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('button', { name: 'scoring.reopen.close' }),
    ).toBeEnabled();
    expect(screen.getByRole('dialog')).toHaveTextContent(
      'scoring.reopen.stillReopens',
    );

    await act(async () => contesta({ ok: true }));
  });

  it('M8: cerrado en vuelo, el fallo sale flotando', async () => {
    const { onReabrir, contesta } = enVuelo();
    pinta({ onReabrir });
    abre();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'scoring.reopen.confirm' }),
      );
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'scoring.reopen.close' }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();

    await act(async () =>
      contesta({ ok: false, error: fallo(409, 'REOPEN_LIMIT_REACHED') }),
    );

    expect(toast.error).toHaveBeenCalledWith(
      'scoring.reopen.errors.limitReached',
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('M9: cerrado en vuelo y sale bien: nada flotando', async () => {
    const { onReabrir, contesta } = enVuelo();
    pinta({ onReabrir });
    abre();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'scoring.reopen.confirm' }),
      );
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'scoring.reopen.close' }),
    );

    await act(async () => contesta({ ok: true }));

    expect(toast.error).not.toHaveBeenCalled();
  });

  it('M11: se sale de la pantalla en vuelo: ni aviso flotante ni recarga', async () => {
    const { onReabrir, contesta } = enVuelo();
    const { unmount, onRecargar } = pinta({ onReabrir });
    abre();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'scoring.reopen.confirm' }),
      );
    });

    unmount();
    await act(async () => contesta({ ok: false, error: fallo(500) }));

    expect(toast.error).not.toHaveBeenCalled();
    expect(onRecargar).not.toHaveBeenCalled();
  });

  it('M12: quien no la creó no lo ve, diga lo que diga la copia', () => {
    pinta({ isCreator: false });

    expect(
      screen.queryByRole('button', { name: 'scoring.reopen.button' }),
    ).toBeNull();
    expect(screen.queryByTestId('quick-match-reopen-until')).toBeNull();
  });

  it('M10: al volver a abrirlo, sin el fallo de la vez anterior', async () => {
    pinta({
      onReabrir: vi.fn().mockResolvedValue({ ok: false, error: fallo(500) }),
    });
    abre();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'scoring.reopen.confirm' }),
      );
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'scoring.reopen.cancel' }),
    );

    abre();

    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('M13: la pantalla pasa a otra partida: se cierra, y lo de la anterior no sale aquí', async () => {
    const { onReabrir, contesta } = enVuelo();
    const onRecargar = vi.fn();
    const { rerender } = render(
      <Pantalla
        quickMatch={terminada()}
        onReabrir={onReabrir}
        onRecargar={onRecargar}
        isCreator
      />,
    );
    abre();
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'scoring.reopen.confirm' }),
      );
    });

    rerender(
      <Pantalla
        quickMatch={terminada({ id: 'qm-2' })}
        onReabrir={onReabrir}
        onRecargar={onRecargar}
        isCreator
      />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();

    await act(async () =>
      contesta({ ok: false, error: fallo(409, 'REOPEN_LIMIT_REACHED') }),
    );
    expect(toast.error).not.toHaveBeenCalled();
    expect(onRecargar).not.toHaveBeenCalled();
    abre();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'scoring.reopen.confirm' }),
    ).toBeEnabled();
  });

  describe('con el reloj de verdad', () => {
    // Un segundo antes del límite (incluido) que manda el servidor
    const LIMITE = '2026-12-15T17:30:00.000Z';
    beforeEach(() => {
      vi.useFakeTimers({
        toFake: ['Date', 'setTimeout', 'clearTimeout'],
        shouldAdvanceTime: true,
      });
      vi.setSystemTime(new Date(new Date(LIMITE).getTime() - 1000));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    const montaSinAhora = (onReabrir) =>
      render(
        <Pantalla
          quickMatch={terminada({ reopenUntil: LIMITE })}
          onReabrir={onReabrir}
          onRecargar={vi.fn()}
          isCreator
          ahora={null}
        />,
      );

    it('M14: vence con el aviso abierto: Reabrir desactivado, su texto, y no se envía', async () => {
      const onReabrir = vi.fn().mockResolvedValue({ ok: true });
      montaSinAhora(onReabrir);
      abre();
      expect(
        screen.getByRole('button', { name: 'scoring.reopen.confirm' }),
      ).toBeEnabled();

      await act(() => vi.advanceTimersByTimeAsync(1500));

      const reabrir = screen.getByRole('button', {
        name: 'scoring.reopen.confirm',
      });
      expect(reabrir).toBeDisabled();
      expect(screen.getByRole('alert')).toHaveTextContent(
        'scoring.reopen.errors.windowClosed',
      );
      fireEvent.click(reabrir);
      expect(onReabrir).not.toHaveBeenCalled();
      // Y al cerrarlo, el botón ya no está
      fireEvent.click(
        screen.getByRole('button', { name: 'scoring.reopen.cancel' }),
      );
      expect(
        screen.queryByRole('button', { name: 'scoring.reopen.button' }),
      ).toBeNull();
    });

    it('M14b: el reloj ya pasó el plazo sin repintar: al pulsar se mira otra vez', async () => {
      const onReabrir = vi.fn().mockResolvedValue({ ok: true });
      montaSinAhora(onReabrir);
      abre();
      // El reloj avanza sin que corra ningún temporizador
      vi.setSystemTime(new Date(new Date(LIMITE).getTime() + 1000));

      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'scoring.reopen.confirm' }),
        );
      });

      expect(onReabrir).not.toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent(
        'scoring.reopen.errors.windowClosed',
      );
    });
  });
});
