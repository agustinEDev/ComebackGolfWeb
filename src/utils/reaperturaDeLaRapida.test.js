import { describe, expect, it, vi } from 'vitest';
import {
  cierreDeLaRapida,
  reaperturaDeLaRapida,
} from './estadoDeLaAnotacionRapida';
import {
  claveDeFallo,
  claveDeFalloAlCancelar,
  claveDeFalloAlReabrir,
} from './textosDePartidaRapida';
import { conElEstadoDe } from './colaDePartidaRapida';

/**
 * Reabrir una partida rápida terminada (web #146): quién ve el botón y qué
 * dice cada fallo. Lo decide el servidor (`can_reopen`, solo para el creador,
 * terminada, dentro de los 7 días, con reaperturas y sin papelera); aquí solo
 * se respeta, y además se esconde si la fecha límite que mandó ya pasó en este
 * reloj (una pantalla abierta días, o la copia guardada sin conexión).
 *
 *   caso                                                    | botón | línea
 *   --------------------------------------------------------|-------|-------------------------------
 *   R1 terminada, can_reopen, hasta en el futuro            | sí    | hasta {fecha} ({n} veces más)
 *   R2 can_reopen false (otro jugador, plazo, límite)       | no    |
 *   R3 can_reopen pero la fecha límite ya pasó aquí         | no    |
 *   R4 en juego o cancelada aunque diga can_reopen          | no    |
 *   R5 can_reopen sin fecha límite                          | sí    | sin fecha
 *   R6 sin partida                                          | no    |
 *
 *   fallo al reabrir                                  | clave
 *   --------------------------------------------------|-------------------------------------------
 *   E1 403 (no la creó)                               | scoring.reopen.errors.notCreator
 *   E2 409 REOPEN_WINDOW_CLOSED                       | scoring.reopen.errors.windowClosed
 *   E3 409 REOPEN_LIMIT_REACHED                       | scoring.reopen.errors.limitReached
 *   E4 409 QUICK_MATCH_NOT_COMPLETED (doble toque)    | null: sin aviso, se recarga
 *   E5 sin respuesta (sin cobertura)                  | scoring.reopen.errors.offline
 *   E6 404, 5xx, otro 409 o sin intento               | scoring.reopen.errors.failed
 *
 *   C1 cancelar una reabierta: 409 REOPENED_QUICK_MATCH_CANNOT_BE_CANCELLED → su texto; el resto, como hoy
 *   L1 al aplicar la respuesta de una acción, se toman también los campos de reabrir
 */
const AHORA = new Date('2026-12-09T10:00:00Z');
const terminada = (extra = {}) => ({
  status: 'COMPLETED',
  isCompleted: true,
  isInProgress: false,
  isCancelled: false,
  canReopen: true,
  reopenUntil: '2026-12-15T10:00:00.000Z',
  reopensLeft: 3,
  ...extra,
});

describe('reaperturaDeLaRapida', () => {
  it('R1: terminada y con permiso, se ofrece con su fecha y las que quedan', () => {
    expect(reaperturaDeLaRapida(terminada(), AHORA)).toEqual({
      visible: true,
      hasta: '2026-12-15T10:00:00.000Z',
      quedan: 3,
    });
  });

  it('R2: sin permiso del servidor, no', () => {
    expect(
      reaperturaDeLaRapida(terminada({ canReopen: false }), AHORA).visible,
    ).toBe(false);
    expect(
      reaperturaDeLaRapida(terminada({ canReopen: undefined }), AHORA).visible,
    ).toBe(false);
  });

  it('R3: si la fecha límite ya pasó en este reloj, no', () => {
    expect(
      reaperturaDeLaRapida(
        terminada({ reopenUntil: '2026-12-09T09:59:59.000Z' }),
        AHORA,
      ).visible,
    ).toBe(false);
    // Justo en el límite todavía vale (el servidor lo cuenta incluido)
    expect(
      reaperturaDeLaRapida(
        terminada({ reopenUntil: '2026-12-09T10:00:00.000Z' }),
        AHORA,
      ).visible,
    ).toBe(true);
  });

  it('R4: en juego o cancelada, no, aunque la copia diga que sí', () => {
    expect(
      reaperturaDeLaRapida(
        terminada({
          status: 'IN_PROGRESS',
          isCompleted: false,
          isInProgress: true,
        }),
        AHORA,
      ).visible,
    ).toBe(false);
    expect(
      reaperturaDeLaRapida(
        terminada({
          status: 'CANCELLED',
          isCompleted: false,
          isCancelled: true,
        }),
        AHORA,
      ).visible,
    ).toBe(false);
  });

  it('R5: con permiso y sin fecha límite (o ilegible), se ofrece sin fecha', () => {
    expect(
      reaperturaDeLaRapida(
        terminada({ reopenUntil: null, reopensLeft: null }),
        AHORA,
      ),
    ).toEqual({ visible: true, hasta: null, quedan: null });
    expect(
      reaperturaDeLaRapida(terminada({ reopenUntil: 'basura' }), AHORA),
    ).toMatchObject({ visible: true, hasta: null });
  });

  it('R6: sin partida, no', () => {
    expect(reaperturaDeLaRapida(null, AHORA).visible).toBe(false);
  });

  it('tras reabrir, la tarjeta vuelve a admitir anotaciones', () => {
    expect(
      cierreDeLaRapida(
        { status: 'IN_PROGRESS', isCompleted: false, isCancelled: false },
        true,
      ),
    ).toEqual({ isReadOnly: false, yaCerrada: false });
  });
});

const fallo = (status, errorCode = null) =>
  Object.assign(new Error('x'), { status, errorCode });

describe('claveDeFalloAlReabrir', () => {
  it('E1: un 403 es que no la creó', () => {
    expect(claveDeFalloAlReabrir(fallo(403))).toBe(
      'scoring.reopen.errors.notCreator',
    );
  });

  it('E2: el plazo pasó (también sin fecha de fin)', () => {
    expect(claveDeFalloAlReabrir(fallo(409, 'REOPEN_WINDOW_CLOSED'))).toBe(
      'scoring.reopen.errors.windowClosed',
    );
  });

  it('E3: ya se reabrió tres veces', () => {
    expect(claveDeFalloAlReabrir(fallo(409, 'REOPEN_LIMIT_REACHED'))).toBe(
      'scoring.reopen.errors.limitReached',
    );
  });

  it('E4: ya no está terminada (doble toque): sin aviso', () => {
    expect(
      claveDeFalloAlReabrir(fallo(409, 'QUICK_MATCH_NOT_COMPLETED')),
    ).toBeNull();
  });

  it('E5: sin respuesta (lo que marca api.js), sin cobertura', () => {
    expect(
      claveDeFalloAlReabrir(
        Object.assign(new Error('x'), { sinConexion: true }),
      ),
    ).toBe('scoring.reopen.errors.offline');
  });

  it('E5b: un TypeError del código (p. ej. el mapper tras un POST bueno) no es falta de cobertura', () => {
    expect(claveDeFalloAlReabrir(new TypeError('x is undefined'))).toBe(
      'scoring.reopen.errors.failed',
    );
  });

  it('E5c: el navegador sin red, sin cobertura', () => {
    vi.stubGlobal('navigator', { onLine: false });
    try {
      expect(claveDeFalloAlReabrir(new Error('x'))).toBe(
        'scoring.reopen.errors.offline',
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('E6b: 429 (más de 20 por hora), el genérico', () => {
    expect(claveDeFalloAlReabrir(fallo(429))).toBe(
      'scoring.reopen.errors.failed',
    );
  });

  it('E6: lo demás, el genérico', () => {
    expect(claveDeFalloAlReabrir(fallo(404))).toBe(
      'scoring.reopen.errors.failed',
    );
    expect(claveDeFalloAlReabrir(fallo(500))).toBe(
      'scoring.reopen.errors.failed',
    );
    expect(claveDeFalloAlReabrir(fallo(409, 'OTRA_COSA'))).toBe(
      'scoring.reopen.errors.failed',
    );
    // Sin error no hubo intento: la guarda de creador, no la cobertura
    expect(claveDeFalloAlReabrir(undefined)).toBe(
      'scoring.reopen.errors.failed',
    );
  });
});

describe('claveDeFalloAlCancelar', () => {
  it('C1: una reabierta no se cancela: su texto', () => {
    expect(
      claveDeFalloAlCancelar(
        fallo(409, 'REOPENED_QUICK_MATCH_CANNOT_BE_CANCELLED'),
      ),
    ).toBe('scoring.cancelMatch.failedReopened');
  });

  it('C1: el resto, como hasta ahora', () => {
    for (const error of [
      fallo(409),
      fallo(500),
      new TypeError('x'),
      undefined,
    ]) {
      expect(claveDeFalloAlCancelar(error)).toBe(
        claveDeFallo('scoring.cancelMatch', error),
      );
    }
  });
});

describe('conElEstadoDe · los campos de reabrir', () => {
  it('L1: además del estado, toma los de reabrir y conserva los golpes', () => {
    const previa = {
      id: 'q',
      status: 'COMPLETED',
      isCompleted: true,
      canReopen: true,
      reopensLeft: 3,
      canCancel: null,
      holeScores: [{ holeNumber: 1 }],
    };
    const reabierta = {
      status: 'IN_PROGRESS',
      isPending: false,
      isInProgress: true,
      isCompleted: false,
      isCancelled: false,
      finishedAt: null,
      reopenedAt: '2026-12-09T10:00:00.000Z',
      reopenUntil: null,
      canReopen: false,
      reopensLeft: 2,
      canCancel: false,
      holeScores: [],
    };

    expect(conElEstadoDe(previa, reabierta)).toEqual({
      id: 'q',
      status: 'IN_PROGRESS',
      isPending: false,
      isInProgress: true,
      isCompleted: false,
      isCancelled: false,
      finishedAt: null,
      reopenedAt: '2026-12-09T10:00:00.000Z',
      reopenUntil: null,
      canReopen: false,
      reopensLeft: 2,
      canCancel: false,
      holeScores: [{ holeNumber: 1 }],
    });
  });
});
