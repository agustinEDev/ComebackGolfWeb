import { describe, it, expect, vi, beforeEach } from 'vitest';

// Este entorno no trae `localStorage`, y ahí vive el aviso de «no se pudo
// guardar» que ahora sobrevive a salir de la pantalla. Se define arriba del
// todo: en un `beforeEach` los módulos ya importados leerían otro objeto
const elDisco = (() => {
  let datos = {};
  return {
    getItem: (clave) => datos[clave] ?? null,
    setItem: (clave, valor) => {
      datos[clave] = String(valor);
    },
    removeItem: (clave) => {
      delete datos[clave];
    },
    clear: () => {
      datos = {};
    },
  };
})();
Object.defineProperty(globalThis, 'localStorage', {
  value: elDisco,
  writable: true,
});
import { renderHook, waitFor, act } from '@testing-library/react';
import { useQuickMatchScoring } from './useQuickMatchScoring';

vi.mock('../utils/scoringOfflineQueue', () => ({
  enqueue: vi.fn(),
  // Lo guardado de estos tests es reciente: no caduca (FS-03, sus tests en
  // services/caducidadDeLoGuardado.test.js)
  estaCaducada: vi.fn(() => false),
  // Devuelve `true` como el de verdad: con `undefined`, el vaciado creía que
  // no había podido borrar y cortaba tras el primer envío, así que la mitad de
  // las ramas de estos tests no se ejecutaba nunca
  remove: vi.fn(() => true),
  getByMatch: vi.fn(() => []),
  deQuien: vi.fn(() => []),
  ponleNombre: vi.fn(() => true),
  marcaDesaparecida: vi.fn(() => true),
  olvidaLasDe: vi.fn(() => true),
  size: vi.fn(() => 0),
  clear: vi.fn(),
}));

vi.mock('../composition', () => ({
  getQuickMatchUseCase: { execute: vi.fn() },
  getGolfCourseUseCase: { execute: vi.fn() },
  submitQuickMatchHoleScoreUseCase: { execute: vi.fn() },
  submitQuickMatchProxyHoleScoreUseCase: { execute: vi.fn() },
  completeQuickMatchUseCase: { execute: vi.fn() },
  cancelQuickMatchUseCase: { execute: vi.fn() },
  reopenQuickMatchUseCase: { execute: vi.fn() },
}));

import {
  getQuickMatchUseCase,
  getGolfCourseUseCase,
  cancelQuickMatchUseCase,
  completeQuickMatchUseCase,
  reopenQuickMatchUseCase,
  submitQuickMatchHoleScoreUseCase,
  submitQuickMatchProxyHoleScoreUseCase,
} from '../composition';
import * as golpesPerdidos from '../utils/golpesPerdidos';
import * as offlineQueue from '../utils/scoringOfflineQueue';
import {
  olvidaTodo,
  recuerda,
  loQueSeSupo,
} from '../services/loUltimoConocido';

// El disco se vacía para TODOS los bloques de este fichero, no solo el
// primero: los avisos de golpes perdidos viven ahí, y colgados de un solo
// `describe` se filtraban a los demás y hacían pasar tests que no probaban
// nada
beforeEach(() => {
  elDisco.clear();
  // Y se deshacen los espías: `clearAllMocks` borra las llamadas pero NO la
  // implementación, así que el que simula el disco lleno se quedaba puesto
  // para todos los bloques siguientes y los hacía pasar por el motivo que no
  vi.restoreAllMocks();
});

const mockQuickMatch = {
  id: 'qm-1',
  creatorId: 'user-1',
  golfCourseId: 'course-1',
  matchFormat: 'SINGLES',
  status: 'IN_PROGRESS',
  isCompleted: false,
  participants: [
    {
      participantId: 'user-1',
      userId: 'user-1',
      name: 'Alice',
      handicap: null,
      team: null,
      isGuest: false,
    },
    {
      participantId: 'user-2',
      userId: 'user-2',
      name: 'Bob',
      handicap: null,
      team: null,
      isGuest: false,
    },
  ],
  scorerIds: ['user-1', 'user-2'],
  holeScores: [],
  standing: null,
  // Real backend shape: each scorer's assignment already includes themselves
  // in covered_participant_ids (self-coverage), not just delegated others.
  scoringAssignments: [
    {
      scorerParticipantId: 'user-1',
      scorerName: 'Alice',
      coveredParticipantIds: ['user-1'],
    },
    {
      scorerParticipantId: 'user-2',
      scorerName: 'Bob',
      coveredParticipantIds: ['user-2'],
    },
  ],
};

describe('useQuickMatchScoring', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);
    getGolfCourseUseCase.execute.mockResolvedValue({ holes: [] });
  });

  it('should not duplicate the current scorer in coveredParticipantIds (regression)', async () => {
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.isScorer).toBe(true);
    expect(result.current.coveredParticipantIds).toEqual(['user-1']);
  });

  it('should include delegated non-scorers alongside self-coverage', async () => {
    getQuickMatchUseCase.execute.mockResolvedValue({
      ...mockQuickMatch,
      participants: [
        ...mockQuickMatch.participants,
        {
          participantId: 'guest-1',
          userId: null,
          name: 'Guest',
          handicap: 10,
          team: null,
          isGuest: true,
        },
      ],
      scoringAssignments: [
        {
          scorerParticipantId: 'user-1',
          scorerName: 'Alice',
          coveredParticipantIds: ['user-1', 'guest-1'],
        },
        {
          scorerParticipantId: 'user-2',
          scorerName: 'Bob',
          coveredParticipantIds: ['user-2'],
        },
      ],
    });

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.coveredParticipantIds).toEqual(['user-1', 'guest-1']);
  });

  it('should return an empty coveredParticipantIds when the user is not a scorer', async () => {
    getQuickMatchUseCase.execute.mockResolvedValue({
      ...mockQuickMatch,
      participants: [
        ...mockQuickMatch.participants,
        {
          participantId: 'user-3',
          userId: 'user-3',
          name: 'Carol',
          handicap: null,
          team: null,
          isGuest: false,
        },
      ],
    });

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-3'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.isScorer).toBe(false);
    expect(result.current.coveredParticipantIds).toEqual([]);
  });

  it('should fetch golf course holes once using the quick match golfCourseId', async () => {
    renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));

    await waitFor(() =>
      expect(getGolfCourseUseCase.execute).toHaveBeenCalledWith('course-1'),
    );
  });
});

describe('useQuickMatchScoring · cancelar la partida', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);
    getGolfCourseUseCase.execute.mockResolvedValue({
      id: 'course-1',
      name: 'Club',
      tees: [],
    });
  });

  it('dice que si cuando se cancela, y recarga la partida', async () => {
    // El aviso del dialogo se cierra o no segun este valor: sin contrato, un
    // `return` sin valor lo dejaria abierto para siempre y ningun test lo veria.
    cancelQuickMatchUseCase.execute.mockResolvedValue({});

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    getQuickMatchUseCase.execute.mockClear();

    let resultado;
    await act(async () => {
      resultado = await result.current.cancelMatch();
    });

    expect(resultado.ok).toBe(true);
    expect(cancelQuickMatchUseCase.execute).toHaveBeenCalledWith('qm-1');
    expect(getQuickMatchUseCase.execute).toHaveBeenCalled();
  });

  it('un sondeo viejo no resucita una partida ya cancelada', async () => {
    // El sondeo cada 10 s puede salir ANTES del POST y contestar DESPUES: si se
    // aplicara, devolveria la partida a IN_PROGRESS, la pantalla dejaria anotar
    // otra vez y cada guardado se estrellaria contra un 409.
    let contestarSondeo;
    getQuickMatchUseCase.execute
      .mockResolvedValueOnce(mockQuickMatch)
      .mockImplementationOnce(
        () =>
          new Promise((res) => {
            contestarSondeo = res;
          }),
      );

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // El sondeo sale y se queda en vuelo
    await act(async () => {
      result.current.refetch();
    });

    cancelQuickMatchUseCase.execute.mockResolvedValue({
      ...mockQuickMatch,
      status: 'CANCELLED',
      isCancelled: true,
      isInProgress: false,
    });
    getQuickMatchUseCase.execute.mockResolvedValue({
      ...mockQuickMatch,
      status: 'CANCELLED',
      isCancelled: true,
      isInProgress: false,
    });

    await act(async () => {
      await result.current.cancelMatch();
    });
    expect(result.current.quickMatch.isCancelled).toBe(true);

    // Y ahora contesta el sondeo viejo, con la foto de antes
    await act(async () => {
      contestarSondeo(mockQuickMatch);
      await Promise.resolve();
    });

    expect(result.current.quickMatch.isCancelled).toBe(true);
  });

  it('dice que no cuando el servidor lo rechaza, sin ensuciar el aviso de anotar', async () => {
    // El fallo lo cuenta el dialogo. Si acabara en `saveError`, la pantalla
    // pintaria «no se ha podido guardar el resultado» —que no es lo que ha
    // pasado— y ademas se quedaria pegado hasta el siguiente guardado bueno.
    const fallo = new Error('conflicto');
    fallo.status = 409;
    cancelQuickMatchUseCase.execute.mockRejectedValue(fallo);

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let resultado;
    await act(async () => {
      resultado = await result.current.cancelMatch();
    });

    expect(resultado.ok).toBe(false);
    // Y devuelve el error, para que el dialogo pueda distinguir un 409 —ya
    // estaba cerrada— de haberse quedado sin cobertura
    expect(resultado.error).toBe(fallo);
    expect(result.current.saveError).toBeNull();
  });

  it('no llama al servidor si no es quien creo la partida', async () => {
    // El backend lo rechaza con NotQuickMatchCreatorError; pedirselo igual solo
    // sirve para gastar una peticion y pintar un error.
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-2'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let resultado;
    await act(async () => {
      resultado = await result.current.cancelMatch();
    });

    expect(resultado.ok).toBe(false);
    expect(cancelQuickMatchUseCase.execute).not.toHaveBeenCalled();
  });
});

describe('useQuickMatchScoring · reabrir la partida (web #146)', () => {
  /**
   *   H1 la creadora reabre: pide, aplica el estado y los campos de reabrir sin
   *      perder la tarjeta, recarga y dice que sí
   *   H2 quien no la creó: no pide nada y dice que no
   *   H3 el servidor dice que no: devuelve el error, sin tocar el aviso de anotar
   *   H4 un sondeo que salió antes no la vuelve a dar por terminada
   */
  const terminada = {
    ...mockQuickMatch,
    status: 'COMPLETED',
    isCompleted: true,
    isInProgress: false,
    canReopen: true,
    reopensLeft: 3,
    holeScores: [{ holeNumber: 1, participantId: 'user-1', score: 4 }],
  };
  const reabierta = {
    ...mockQuickMatch,
    status: 'IN_PROGRESS',
    isCompleted: false,
    isInProgress: true,
    canReopen: false,
    reopensLeft: 2,
    canCancel: false,
    reopenedAt: '2026-12-09T10:00:00.000Z',
    // El DTO base de una acción viene sin golpes
    holeScores: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    getQuickMatchUseCase.execute.mockResolvedValue(terminada);
    getGolfCourseUseCase.execute.mockResolvedValue({
      id: 'course-1',
      name: 'Club',
      tees: [],
    });
  });

  it('H1: la creadora reabre: en juego, con la tarjeta, y recarga', async () => {
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    reopenQuickMatchUseCase.execute.mockResolvedValue(reabierta);
    getQuickMatchUseCase.execute.mockClear();
    getQuickMatchUseCase.execute.mockResolvedValue({
      ...reabierta,
      holeScores: terminada.holeScores,
    });

    let resultado;
    await act(async () => {
      resultado = await result.current.reopenMatch();
    });

    expect(reopenQuickMatchUseCase.execute).toHaveBeenCalledWith('qm-1');
    expect(resultado.ok).toBe(true);
    expect(getQuickMatchUseCase.execute).toHaveBeenCalled();
    expect(result.current.quickMatch).toMatchObject({
      isCompleted: false,
      isInProgress: true,
      canReopen: false,
      canCancel: false,
    });
    expect(result.current.quickMatch.holeScores).toHaveLength(1);
  });

  it('H1b: lo aplicado en local, antes de la recarga, conserva la tarjeta', async () => {
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    reopenQuickMatchUseCase.execute.mockResolvedValue(reabierta);
    getQuickMatchUseCase.execute.mockImplementation(
      () => new Promise(() => {}),
    );

    await act(async () => {
      result.current.reopenMatch();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.quickMatch).toMatchObject({
      isInProgress: true,
      canReopen: false,
      reopensLeft: 2,
    });
    expect(result.current.quickMatch.holeScores).toHaveLength(1);
  });

  it('H5: reabierta y sin cobertura para recargar: la copia del móvil ya la tiene en juego', async () => {
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await waitFor(() => expect(loQueSeSupo('qm-1')?.partida).toBeTruthy());
    reopenQuickMatchUseCase.execute.mockResolvedValue(reabierta);
    getQuickMatchUseCase.execute.mockRejectedValue(
      Object.assign(new TypeError('Failed to fetch'), { sinConexion: true }),
    );

    await act(async () => {
      await result.current.reopenMatch();
    });

    const copia = loQueSeSupo('qm-1').partida;
    expect(copia).toMatchObject({
      isCompleted: false,
      isInProgress: true,
      canReopen: false,
      canCancel: false,
    });
    // Sin perder la tarjeta: de la respuesta solo se toma el estado
    expect(copia.holeScores).toHaveLength(1);
  });

  it('H6: reabierta antes de que llegue el campo de la primera carga: al llegar, la copia sigue en juego', async () => {
    let llegaElCampo;
    getGolfCourseUseCase.execute.mockImplementation(
      () =>
        new Promise((res) => {
          llegaElCampo = res;
        }),
    );
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    // La partida, sí; el campo de la primera carga sigue en camino
    await waitFor(() => expect(result.current.quickMatch).toBeTruthy());
    reopenQuickMatchUseCase.execute.mockResolvedValue(reabierta);
    getQuickMatchUseCase.execute.mockRejectedValue(
      Object.assign(new TypeError('Failed to fetch'), { sinConexion: true }),
    );
    await act(async () => {
      await result.current.reopenMatch();
    });

    await act(async () => {
      llegaElCampo({ id: 'course-1', name: 'Club', holes: [], tees: [] });
    });

    const copia = loQueSeSupo('qm-1');
    expect(copia.partida).toMatchObject({
      isInProgress: true,
      canReopen: false,
    });
    expect(copia.partida.holeScores).toHaveLength(1);
    // Con el campo que llegó después
    expect(copia.campo).toMatchObject({ id: 'course-1' });
  });

  it('H5b: el gemelo, terminar sin cobertura para recargar: la copia ya la tiene terminada', async () => {
    getQuickMatchUseCase.execute.mockResolvedValue(reabierta);
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await waitFor(() => expect(loQueSeSupo('qm-1')?.partida).toBeTruthy());
    completeQuickMatchUseCase.execute.mockResolvedValue({
      ...terminada,
      holeScores: [],
    });
    getQuickMatchUseCase.execute.mockRejectedValue(
      Object.assign(new TypeError('Failed to fetch'), { sinConexion: true }),
    );

    await act(async () => {
      await result.current.completeMatch();
    });

    expect(loQueSeSupo('qm-1').partida).toMatchObject({
      isCompleted: true,
      canReopen: true,
    });
  });

  it('H2: quien no la creó no pide nada', async () => {
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-2'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let resultado;
    await act(async () => {
      resultado = await result.current.reopenMatch();
    });

    expect(resultado.ok).toBe(false);
    expect(reopenQuickMatchUseCase.execute).not.toHaveBeenCalled();
  });

  it('H3: si el servidor dice que no, devuelve el error y no ensucia el aviso de anotar', async () => {
    const error = Object.assign(new Error('x'), {
      status: 409,
      errorCode: 'REOPEN_WINDOW_CLOSED',
    });
    reopenQuickMatchUseCase.execute.mockRejectedValue(error);
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let resultado;
    await act(async () => {
      resultado = await result.current.reopenMatch();
    });

    expect(resultado).toEqual({ ok: false, error });
    expect(result.current.saveError).toBeNull();
    expect(result.current.quickMatch.isCompleted).toBe(true);
  });

  it('H4: un sondeo que salió antes no la vuelve a dar por terminada', async () => {
    let contestarSondeo;
    getQuickMatchUseCase.execute
      .mockResolvedValueOnce(terminada)
      .mockImplementationOnce(
        () =>
          new Promise((res) => {
            contestarSondeo = res;
          }),
      );
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => {
      result.current.refetch();
    });
    reopenQuickMatchUseCase.execute.mockResolvedValue(reabierta);
    getQuickMatchUseCase.execute.mockResolvedValue({
      ...terminada,
      ...reabierta,
      holeScores: terminada.holeScores,
    });

    await act(async () => {
      await result.current.reopenMatch();
    });
    await act(async () => {
      contestarSondeo(terminada);
      await Promise.resolve();
    });

    expect(result.current.quickMatch.isInProgress).toBe(true);
  });
});

/**
 * LA TABLA A — qué pasa al anotar un golpe, según cómo termine SU envío.
 *
 * Se decide por el resultado del envío y no por lo que crea el estado de
 * conexión: así no hay ninguna ventana en la que la aplicación se crea
 * conectada y pierda el golpe en silencio.
 *
 *   cómo termina el envío        | qué pasa
 *   -----------------------------|------------------------------------------
 *   llega bien                   | guardado en el servidor; nada pendiente
 *   no llega respuesta (red)     | se guarda en el móvil
 *   401 la sesión no vale        | se guarda: el problema no es el golpe
 *   5xx el servidor falla        | se guarda: ahora está mal, luego quizá no
 *   404 / 403 / 409 / 400        | NO se guarda; se dice por qué. Reintentar
 *                                | no cambiaría nada
 *
 * Y una regla que atraviesa la tabla: **guardar no es un error**. Para el
 * jugador el golpe está anotado, solo que todavía no ha salido del móvil, así
 * que no se le enseña el recuadro rojo; eso se reserva para lo que de verdad no
 * se pudo guardar.
 */
describe('useQuickMatchScoring · anotar sin conexión (FE #515, tabla A)', () => {
  const rechazo = (status) =>
    Object.assign(new Error(`HTTP ${status}`), { status });

  beforeEach(() => {
    vi.clearAllMocks();
    offlineQueue.enqueue.mockClear();
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);
    getGolfCourseUseCase.execute.mockResolvedValue({
      holes: [],
      tees: [],
      name: 'Campo',
    });
  });

  // Una cola de verdad, en memoria: desde FE #561 el golpe se guarda ANTES de
  // enviarlo y se retira si el envío sale bien, así que lo que hay que mirar
  // es QUÉ QUEDA guardado, no si se llamó a `enqueue`
  let cola;
  const guardaEnMemoria = () => {
    cola = [];
    const fuera = (e, holeNumber, participantId) =>
      !(e.holeNumber === holeNumber && e.participantId === participantId);
    // Reemplaza solo lo del MISMO dueño, como el de verdad: el dueño es parte
    // de la identidad de una anotación, así que una huérfana del mismo hoyo
    // convive con la nueva en vez de ser sustituida por ella
    offlineQueue.enqueue.mockImplementation(
      (matchId, holeNumber, scoreData, participantId, userId) => {
        cola = cola.filter(
          (e) =>
            fuera(e, holeNumber, participantId) ||
            (e.userId ?? null) !== (userId ?? null),
        );
        cola.push({
          matchId,
          holeNumber,
          scoreData,
          participantId,
          userId,
          timestamp: Date.now(),
        });
        return true;
      },
    );
    offlineQueue.getByMatch.mockImplementation(() => cola);
    // Con el DUEÑO, como el de verdad: sin él, borrar con el dueño equivocado
    // no borra nada —y su JSDoc avisa de que esa anotación se reenvía en cada
    // reconexión para siempre—, así que el doble tapaba justo ese fallo
    offlineQueue.remove.mockImplementation(
      (matchId, holeNumber, participantId, userId = null) => {
        cola = cola.filter(
          (e) =>
            fuera(e, holeNumber, participantId) ||
            (e.userId ?? null) !== (userId ?? null),
        );
        return true;
      },
    );
    offlineQueue.size.mockImplementation(() => cola.length);
  };

  const anota = async (fallo) => {
    guardaEnMemoria();
    if (fallo)
      submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(fallo);
    else submitQuickMatchHoleScoreUseCase.execute.mockResolvedValue({});

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => {
      await result.current.submitScore(7, 'user-1', 5);
    });
    return result;
  };

  it('llega bien: no queda nada guardado en el móvil', async () => {
    await anota(null);

    // Se guardó antes de enviar —para que la casilla se pinte al momento— y
    // se retiró al confirmarse: dejarlo haría que el siguiente vaciado
    // comparase lo viejo con lo que acaba de entrar
    expect(offlineQueue.enqueue).toHaveBeenCalled();
    expect(cola).toEqual([]);
  });

  it('se guarda ANTES de enviar, no después de que el envío falle', async () => {
    // Lo que se ve en la casilla sale de la cola: esperando al fallo, sin
    // cobertura la casilla decía «Anotar» los diez segundos que el móvil tarda
    // en rendirse (FE #561)
    guardaEnMemoria();
    let dejaFallar;
    submitQuickMatchHoleScoreUseCase.execute.mockImplementation(
      () =>
        new Promise((_r, reject) => {
          dejaFallar = () => reject(new TypeError('Failed to fetch'));
        }),
    );
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let anotando;
    await act(async () => {
      anotando = result.current.submitScore(7, 'user-1', 5);
      await Promise.resolve();
    });

    // Con la petición todavía en vuelo, el golpe ya está guardado y visible
    expect(cola).toHaveLength(1);
    expect(
      result.current.holeScoresVisibles.find((h) => h.holeNumber === 7)?.score,
    ).toBe(5);

    await act(async () => {
      dejaFallar();
      await anotando;
    });
    expect(cola).toHaveLength(1);
  });

  it('el golpe que el servidor rechaza queda apuntado, no solo en el recuadro rojo', async () => {
    // Ahora existe en el disco, así que borrarlo sin dejar constancia lo haría
    // desaparecer en cuanto la siguiente anotación buena limpie el aviso
    const result = await anota(rechazo(409));

    expect(golpesPerdidos.pendientes('user-1')).toEqual([
      expect.objectContaining({
        matchId: 'qm-1',
        holeNumber: 7,
        participantId: 'user-1',
      }),
    ]);
    expect(result.current.perdidos).toEqual([
      { holeNumber: 7, participantId: 'user-1' },
    ]);
    expect(cola).toEqual([]);
  });

  it('si el aviso no se puede escribir, el golpe rechazado NO se borra', async () => {
    // Mejor reintentado mil veces que desaparecido sin que nadie lo sepa
    guardaEnMemoria();
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(rechazo(409));
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    // El disco solo se niega para los avisos: la cola ya está en memoria
    vi.spyOn(elDisco, 'setItem').mockImplementation(() => {
      throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
    });

    await act(async () => {
      await result.current.submitScore(7, 'user-1', 5);
    });

    expect(cola).toHaveLength(1);
  });

  it('quitar lo guardado de un hoyo se lleva también la anotación huérfana', async () => {
    // El dueño es parte de la identidad, así que una huérfana —de antes de que
    // la cola guardara dueño— y la de ahora son entradas distintas. Borrando
    // solo la primera quedaba la otra viva, y la pantalla decía «1 golpe
    // guardado» justo después de un envío que sí había llegado
    guardaEnMemoria();
    cola.push({
      matchId: 'qm-1',
      holeNumber: 7,
      participantId: 'user-1',
      scoreData: { score: 9 },
      userId: null,
    });
    cola.push({
      matchId: 'qm-1',
      holeNumber: 7,
      participantId: 'user-1',
      scoreData: { score: 5 },
      userId: 'user-1',
    });
    // Sin esto, el vaciado del montaje envía las dos y las borra, y el test
    // pasaría sin llegar a probar el borrado
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(rechazo(503));
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // Por esta puerta, que usa el mismo borrado y no dispara ningún sondeo
    await act(async () => {
      result.current.resuelveDiscrepancia(7, 'user-1', 'elQueHay');
    });

    expect(cola).toEqual([]);
  });

  it('una corrección hecha con el golpe en vuelo no se pierde al confirmarse el envío', async () => {
    // Desde que la pantalla no se bloquea mientras el golpe va de camino
    // (FE #564), esto es posible: borrar «lo de ese hoyo» sin mirar cuándo se
    // guardó se llevaba la corrección y en el servidor quedaba el número viejo
    guardaEnMemoria();
    let dejaLlegar;
    submitQuickMatchHoleScoreUseCase.execute.mockImplementation(
      () =>
        new Promise((resolve) => {
          dejaLlegar = () => resolve({});
        }),
    );
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // Con el reloj clavado: dos anotaciones seguidas caen en el mismo
    // milisegundo más a menudo de lo que parece, y así el test lo vigila
    // siempre y no cuando la máquina quiera —el CI lo cazó, esta máquina no—
    const reloj = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    let primera;
    await act(async () => {
      primera = result.current.submitScore(7, 'user-1', 5);
      await Promise.resolve();
    });
    // El jugador se corrige con la petición todavía en vuelo
    await act(async () => {
      await result.current.submitScore(7, 'user-1', 6);
    });
    await act(async () => {
      dejaLlegar();
      await primera;
    });
    reloj.mockRestore();

    expect(cola).toEqual([
      expect.objectContaining({ holeNumber: 7, scoreData: { score: 6 } }),
    ]);
  });

  it('una anotación vieja del mismo hoyo sí se va, o pisaría lo que acaba de entrar', async () => {
    guardaEnMemoria();
    cola.push({
      matchId: 'qm-1',
      holeNumber: 7,
      participantId: 'user-1',
      scoreData: { score: 9 },
      userId: null,
      timestamp: 1,
    });
    submitQuickMatchHoleScoreUseCase.execute.mockResolvedValue({});
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.submitScore(7, 'user-1', 5);
    });

    expect(cola).toEqual([]);
  });

  it('con cobertura buena, el contador de pendientes no parpadea', async () => {
    // Se guarda antes de enviar, pero eso no puede enseñar «1 golpe guardado
    // en el móvil» en cada anotación que sale bien
    guardaEnMemoria();
    let dejaLlegar;
    submitQuickMatchHoleScoreUseCase.execute.mockImplementation(
      () =>
        new Promise((resolve) => {
          dejaLlegar = () => resolve({});
        }),
    );
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let anotando;
    await act(async () => {
      anotando = result.current.submitScore(7, 'user-1', 5);
      await Promise.resolve();
    });
    expect(result.current.pendientes).toBe(0);

    await act(async () => {
      dejaLlegar();
      await anotando;
    });
    expect(result.current.pendientes).toBe(0);
  });

  it('no llega respuesta: el golpe se queda guardado y el contador lo dice', async () => {
    const result = await anota(new TypeError('Failed to fetch'));

    expect(offlineQueue.enqueue).toHaveBeenCalledWith(
      'qm-1',
      7,
      { score: 5 },
      'user-1',
      'user-1',
      { matchName: null, matchNumber: null },
    );
    expect(cola).toHaveLength(1);
    // Y se dice en pantalla: es lo que sostiene el «1 golpe guardado en el
    // móvil» de la cabecera
    expect(result.current.pendientes).toBe(1);
  });

  it('401: se queda guardado, porque el problema es la sesión y no el golpe', async () => {
    await anota(rechazo(401));

    expect(cola).toHaveLength(1);
  });

  it('5xx: se queda guardado, porque el servidor puede ir bien después', async () => {
    await anota(rechazo(503));

    expect(cola).toHaveLength(1);
  });

  it.each([404, 403, 409, 400])(
    '%i: NO se queda guardado, reintentarlo no cambiaría nada',
    async (status) => {
      const result = await anota(rechazo(status));

      // Se guardó para pintarlo, y sale de la cola al saberse que no hay nada
      // que reintentar: dentro, el vaciado lo reenviaría en cada sondeo
      expect(cola).toEqual([]);
      expect(result.current.saveError).not.toBeNull();
    },
  );

  it('guardar para después no es un error: no sale el recuadro rojo', async () => {
    // Para el jugador el golpe está anotado. Enseñarle un error diría lo
    // contrario de lo que ha pasado
    const result = await anota(new TypeError('Failed to fetch'));

    expect(cola).toHaveLength(1);
    expect(result.current.saveError).toBeNull();
  });

  it('la partida ya cerrada (409) dice qué hoyo no se pudo guardar', async () => {
    // Es el caso realista de perder un golpe: anotas sin cobertura y alguien
    // termina la partida mientras tanto. Al menos hay que decir cuál era
    const result = await anota(rechazo(409));

    expect(result.current.saveError?.holeNumber).toBe(7);
  });

  it('el golpe de otro jugador se guarda a su nombre, no al mío', async () => {
    // Cada participante va por separado: sin eso, anotar al segundo del hoyo
    // borraba al primero
    submitQuickMatchProxyHoleScoreUseCase.execute.mockRejectedValue(
      new TypeError('Failed to fetch'),
    );

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => {
      await result.current.submitScore(7, 'user-2', 4);
    });

    expect(offlineQueue.enqueue).toHaveBeenCalledWith(
      'qm-1',
      7,
      { score: 4 },
      'user-2',
      'user-1',
      { matchName: null, matchNumber: null },
    );
  });

  it('la bola recogida se guarda: es una anotación, no la ausencia de una', async () => {
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(
      new TypeError('Failed to fetch'),
    );

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => {
      await result.current.submitScore(7, 'user-1', null);
    });

    expect(offlineQueue.enqueue).toHaveBeenCalledWith(
      'qm-1',
      7,
      { score: null },
      'user-1',
      'user-1',
      { matchName: null, matchNumber: null },
    );
  });
  it('un 422 no se guarda para luego: es el resultado el que no vale', async () => {
    // Es el código real de Pydantic, y el que la pantalla traduce por «ese
    // resultado no es válido». Guardarlo dejaría una entrada imposible a la
    // cabeza de la cola bloqueando todo lo que viene detrás, en cada sondeo.
    const result = await anota(rechazo(422));
    expect(cola).toEqual([]);
    expect(result.current.saveError).toBeTruthy();
  });

  it.each([[401], [408], [429], [500]])(
    'un %i sí se queda guardado: el golpe no tiene la culpa',
    async (status) => {
      await anota(rechazo(status));
      expect(cola).toHaveLength(1);
    },
  );
});

/**
 * LA TABLA B — vaciar los golpes guardados.
 *
 * Se dispara cuando el sondeo de la pantalla responde: si responde, hay
 * conexión. No hace falta deducir un estado global de la red — el propio
 * tráfico de esta pantalla ya es la señal, y es la más fiable que hay.
 *
 *   situación                          | qué pasa
 *   hay pendientes y el sondeo responde| se envían en orden; el que llega se borra
 *   uno no llega, o 401, o 5xx         | se para ahí; los demás esperan al siguiente
 *   uno da 404/403/409/400             | se descarta ESE, sigue con los demás
 *   el hoyo ya tiene anotación DISTINTA| no se envía: se aparta como discrepancia
 *   el hoyo tiene la MISMA anotación   | se envía; no hay nada que contar
 *   ya se estaba vaciando              | no se empieza otra vez
 *
 * LA TABLA C — resolver una discrepancia. La app no sabe quién tiene razón, así
 * que no elige: lo hace el jugador después de hablar con su compañero.
 *
 *   elige el suyo   | se envía y sale de la lista
 *   elige el que hay| se descarta el suyo y sale de la lista
 */
describe('useQuickMatchScoring · vaciar lo guardado (FE #515, tablas B y C)', () => {
  const rechazo = (status) =>
    Object.assign(new Error(`HTTP ${status}`), { status });
  const conAnotacionDe = (score) => ({
    ...mockQuickMatch,
    holeScores: [
      {
        holeNumber: 7,
        participantId: 'user-1',
        score,
        recordedByParticipantId: 'user-2',
      },
    ],
  });

  const pendiente = (holeNumber, score, participantId = 'user-1') => ({
    matchId: 'qm-1',
    holeNumber,
    participantId,
    scoreData: { score },
  });

  beforeEach(() => {
    vi.clearAllMocks();
    getGolfCourseUseCase.execute.mockResolvedValue({
      holes: [],
      tees: [],
      name: 'Campo',
    });
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);
    offlineQueue.getByMatch.mockReturnValue([]);
    submitQuickMatchHoleScoreUseCase.execute.mockResolvedValue({});
    // `clearAllMocks` borra las llamadas, no la implementación: sin esto llega
    // rechazando desde el test de proxy de la tabla A
    submitQuickMatchProxyHoleScoreUseCase.execute.mockResolvedValue({});
  });

  const montaCon = async (pendientes, partida = mockQuickMatch) => {
    offlineQueue.getByMatch.mockReturnValue(pendientes);
    getQuickMatchUseCase.execute.mockResolvedValue(partida);
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    return result;
  };

  it('envía lo guardado en cuanto el sondeo responde, y lo borra', async () => {
    await montaCon([pendiente(7, 5)]);

    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledWith(
        'qm-1',
        7,
        5,
        { annotatedAt: null },
      ),
    );
    await waitFor(() =>
      expect(offlineQueue.remove).toHaveBeenCalledWith(
        'qm-1',
        7,
        'user-1',
        null,
        null,
      ),
    );
  });

  it('al volver a anotar bien un hoyo perdido, el aviso rojo se retira', async () => {
    // El aviso pide volver a anotarlo. Si al hacerlo siguiera ahí, estaría
    // pidiendo algo que ya está hecho, y el jugador no sabría cuándo parar.
    submitQuickMatchHoleScoreUseCase.execute
      .mockRejectedValueOnce(rechazo(409))
      .mockResolvedValueOnce({});

    const result = await montaCon([pendiente(7, 5)]);
    await waitFor(() =>
      expect(result.current.perdidos).toContainEqual(
        expect.objectContaining({ holeNumber: 7 }),
      ),
    );

    await act(async () => {
      await result.current.submitScore(7, 'user-1', 6);
    });

    expect(result.current.perdidos).toEqual([]);
  });

  it('al abrir la pantalla ya sin cobertura, cuenta lo que quedó de antes', async () => {
    // El caso que originó todo: el jugador vuelve a la app en el campo. Si el
    // contador empezara en cero, el aviso no saldría hasta el primer vaciado
    // —que sin cobertura no llega— y sus golpes parecerían no existir.
    offlineQueue.getByMatch.mockReturnValue([pendiente(7, 5), pendiente(8, 4)]);
    offlineQueue.size.mockReturnValue(2);
    getQuickMatchUseCase.execute.mockRejectedValue(
      new TypeError('Failed to fetch'),
    );

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.pendientes).toBe(2);
  });

  it('un golpe de otro jugador sale por la ruta de proxy, no por la propia', async () => {
    // Un anotador cubre a invitados —y en foursomes, a los cuatro—, así que en
    // la cola hay golpes que no son suyos. Y el vaciado del primer sondeo corre
    // cuando `quickMatch` todavía es null: si el participante saliera del
    // estado, TODO iría por proxy, incluido lo propio.
    await montaCon([pendiente(7, 5, 'guest-1'), pendiente(8, 4, 'user-1')]);

    await waitFor(() =>
      expect(
        submitQuickMatchProxyHoleScoreUseCase.execute,
      ).toHaveBeenCalledWith('qm-1', 'guest-1', 7, 5, { annotatedAt: null }),
    );
    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledWith(
        'qm-1',
        8,
        4,
        { annotatedAt: null },
      ),
    );
    expect(submitQuickMatchProxyHoleScoreUseCase.execute).toHaveBeenCalledTimes(
      1,
    );
  });

  it('si uno no llega, para ahí y no toca los demás', async () => {
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValueOnce(
      new TypeError('Failed to fetch'),
    );

    await montaCon([pendiente(7, 5), pendiente(8, 4)]);

    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledTimes(1),
    );
    expect(offlineQueue.remove).not.toHaveBeenCalled();
  });

  it.each([[401], [503]])(
    'con %i tampoco sigue: no es culpa del golpe',
    async (status) => {
      submitQuickMatchHoleScoreUseCase.execute.mockRejectedValueOnce(
        rechazo(status),
      );

      await montaCon([pendiente(7, 5), pendiente(8, 4)]);

      await waitFor(() =>
        expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledTimes(
          1,
        ),
      );
      expect(offlineQueue.remove).not.toHaveBeenCalled();
    },
  );

  it('descarta el que el servidor rechaza y sigue con el resto', async () => {
    submitQuickMatchHoleScoreUseCase.execute
      .mockRejectedValueOnce(rechazo(409))
      .mockResolvedValueOnce({});

    const result = await montaCon([pendiente(7, 5), pendiente(8, 4)]);

    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledTimes(2),
    );
    expect(offlineQueue.remove).toHaveBeenCalledWith(
      'qm-1',
      7,
      'user-1',
      null,
      null,
    );
    expect(result.current.perdidos).toContainEqual(
      expect.objectContaining({ holeNumber: 7 }),
    );
  });

  it('un hoyo corregido mientras se enviaba no se apunta como perdido', async () => {
    // El aviso pediría repetir un hoyo que el jugador ya corrigió, y nada lo
    // retira: se queda pidiéndolo para siempre. Aquí la cola devuelve un
    // resultado DISTINTO del que se envió, que es lo que ve el vaciado cuando
    // el jugador reanota mientras la petición está en vuelo
    // La cola devuelve 5 hasta que el envío sale, y 4 a partir de ahí: es lo
    // que ve el vaciado cuando el jugador reanota con la petición en vuelo
    let yaSeEnvio = false;
    submitQuickMatchHoleScoreUseCase.execute.mockImplementation(async () => {
      yaSeEnvio = true;
      throw rechazo(409);
    });
    offlineQueue.getByMatch.mockImplementation(() => [
      pendiente(7, yaSeEnvio ? 4 : 5),
    ]);
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);

    renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));

    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalled(),
    );
    expect(golpesPerdidos.pendientes('user-1')).toEqual([]);
    expect(offlineQueue.remove).not.toHaveBeenCalled();
  });

  it('sin sitio para el aviso, al menos se ve en la pantalla', async () => {
    // El móvil lleno es justo cuando más falta hace decir qué hoyo repetir. El
    // aviso de pantalla vive en memoria y no necesita disco: dejarlo fuera del
    // guardado quitaba la única señal que no dependía de él
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(rechazo(409));
    vi.spyOn(elDisco, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    const result = await montaCon([pendiente(7, 5)]);

    await waitFor(() =>
      expect(result.current.perdidos).toContainEqual(
        expect.objectContaining({ holeNumber: 7 }),
      ),
    );
    // Y el golpe sigue en la cola, porque el aviso duradero no se pudo escribir
    expect(offlineQueue.remove).not.toHaveBeenCalledWith(
      'qm-1',
      7,
      'user-1',
      null,
    );
  });

  it('y lo apunta donde sobrevive a salir de esta pantalla', async () => {
    // En la pantalla se enseña para poder repetir el hoyo, pero eso vive en
    // memoria: navegar, o cerrar la aplicación, se lo llevaba. Y el golpe ya
    // se había borrado de la cola, así que no quedaba ni el aviso ni el golpe
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValueOnce(
      rechazo(409),
    );

    await montaCon([pendiente(7, 5)]);

    await waitFor(() =>
      expect(golpesPerdidos.pendientes('user-1')).toContainEqual(
        expect.objectContaining({ matchId: 'qm-1', holeNumber: 7 }),
      ),
    );
  });

  it('y si ese apunte no cabe, el golpe NO se borra de la cola', async () => {
    // Preferible reintentarlo mil veces a que desaparezca sin dejar rastro
    // Rechazo SIEMPRE: con `Once`, el siguiente sondeo lo enviaba bien y lo
    // borraba, y el test dejaba de mirar lo que venía a mirar
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(rechazo(409));
    vi.spyOn(elDisco, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    await montaCon([pendiente(7, 5)]);

    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalled(),
    );
    expect(offlineQueue.remove).not.toHaveBeenCalledWith(
      'qm-1',
      7,
      'user-1',
      null,
    );
  });

  it('un hoyo con anotación DISTINTA no se envía: se aparta', async () => {
    // La app no sabe quién tiene razón, así que no elige
    const conAnotacion = {
      ...mockQuickMatch,
      holeScores: [
        {
          holeNumber: 7,
          participantId: 'user-1',
          score: 6,
          recordedByParticipantId: 'user-2',
        },
      ],
    };

    const result = await montaCon([pendiente(7, 5)], conAnotacion);

    expect(submitQuickMatchHoleScoreUseCase.execute).not.toHaveBeenCalled();
    expect(result.current.discrepancias).toContainEqual(
      expect.objectContaining({ holeNumber: 7, mio: 5, enElServidor: 6 }),
    );
  });

  it('con un solo anotador no hay a quién preguntar: se envía', async () => {
    // «Habla con tu compañero y decidid cuál vale» en una partida que anota una
    // sola persona: el compañero era el propio jugador (FE #528)
    const unSoloAnotador = {
      ...mockQuickMatch,
      scorerIds: ['user-1'],
      holeScores: [
        {
          holeNumber: 7,
          participantId: 'user-1',
          score: 6,
          recordedByParticipantId: 'user-1',
        },
      ],
    };

    const result = await montaCon([pendiente(7, 5)], unSoloAnotador);

    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledWith(
        'qm-1',
        7,
        5,
        { annotatedAt: null },
      ),
    );
    expect(result.current.discrepancias).toHaveLength(0);
  });

  it('corregir lo que uno mismo anotó tampoco se pregunta', async () => {
    // Aunque la anotación se comparta: cambiar el 6 que puse por el 5 que jugué
    // es corregir, no discrepar. Nadie con quien hablarlo
    const loAnoteYo = {
      ...mockQuickMatch,
      holeScores: [
        {
          holeNumber: 7,
          participantId: 'user-1',
          score: 6,
          recordedByParticipantId: 'user-1',
        },
      ],
    };

    const result = await montaCon([pendiente(7, 5)], loAnoteYo);

    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledWith(
        'qm-1',
        7,
        5,
        { annotatedAt: null },
      ),
    );
    expect(result.current.discrepancias).toHaveLength(0);
  });

  it('pero si lo anotó otro, se sigue preguntando', async () => {
    // Lo que no cambia: ahí sí hay dos opiniones y una tiene que ganar
    const loAnotoOtro = {
      ...mockQuickMatch,
      holeScores: [
        {
          holeNumber: 7,
          participantId: 'user-1',
          score: 6,
          recordedByParticipantId: 'user-2',
        },
      ],
    };

    const result = await montaCon([pendiente(7, 5)], loAnotoOtro);

    expect(submitQuickMatchHoleScoreUseCase.execute).not.toHaveBeenCalled();
    expect(result.current.discrepancias).toHaveLength(1);
  });

  it('sin cobertura, la casilla enseña lo que se acaba de anotar', async () => {
    // El golpe se guardaba y el aviso lo decía, pero la casilla seguía con el
    // número de antes: para el jugador no había pasado nada, y lo anotaba otra
    // vez (FE #530)
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(
      new TypeError('Failed to fetch'),
    );
    const conLoViejo = {
      ...mockQuickMatch,
      scorerIds: ['user-1'],
      holeScores: [
        {
          holeNumber: 7,
          participantId: 'user-1',
          score: 3,
          recordedByParticipantId: 'user-1',
        },
      ],
    };

    const result = await montaCon([pendiente(7, 5)], conLoViejo);

    expect(result.current.holeScoresVisibles).toContainEqual(
      expect.objectContaining({
        holeNumber: 7,
        participantId: 'user-1',
        score: 5,
      }),
    );
  });

  it('y compartiendo anotación, si lo del servidor lo puse yo, manda lo mío', async () => {
    // La rama que FE #530 describe de verdad: con DOS anotadores, corregir un
    // hoyo que anoté yo. Los otros dos casos de la tarjeta se van por el atajo
    // del anotador único y dejaban esto sin vigilar
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(
      new TypeError('Failed to fetch'),
    );
    const loMioEnCompartida = {
      ...mockQuickMatch,
      holeScores: [
        {
          holeNumber: 7,
          participantId: 'user-1',
          score: 3,
          recordedByParticipantId: 'user-1',
        },
      ],
    };

    const result = await montaCon([pendiente(7, 5)], loMioEnCompartida);

    expect(result.current.holeScoresVisibles).toContainEqual(
      expect.objectContaining({
        holeNumber: 7,
        participantId: 'user-1',
        score: 5,
      }),
    );
  });

  it('sin saber quién soy no se da por propio: se pregunta', async () => {
    // Dos `undefined` se daban por iguales, y lo desconocido pasaba por propio:
    // el golpe se enviaba encima del de otro anotador sin preguntar nada
    const sinRecordedBy = {
      ...mockQuickMatch,
      participants: [
        {
          participantId: 'p-otro',
          userId: 'user-9',
          name: 'Otro',
          isGuest: false,
        },
      ],
      holeScores: [{ holeNumber: 7, participantId: 'user-1', score: 3 }],
    };

    const result = await montaCon([pendiente(7, 5)], sinRecordedBy);

    expect(result.current.discrepancias).toHaveLength(1);
  });

  it('y en un desacuerdo de verdad sigue mandando el del servidor', async () => {
    // Hasta que el jugador decida: lo suyo está en cuestión, y elegirlo por él
    // es justo lo que no se hace
    const desacuerdo = {
      ...mockQuickMatch,
      holeScores: [
        {
          holeNumber: 7,
          participantId: 'user-1',
          score: 3,
          recordedByParticipantId: 'user-2',
        },
      ],
    };

    const result = await montaCon([pendiente(7, 5)], desacuerdo);

    expect(result.current.holeScoresVisibles).toContainEqual(
      expect.objectContaining({
        holeNumber: 7,
        participantId: 'user-1',
        score: 3,
      }),
    );
  });

  it('una bola recogida frente a un número es una discrepancia', async () => {
    // Los dos llegan sin número y significan lo contrario, así que el valor
    // cuenta: `null` no es «no hay anotación»
    const conNumero = {
      ...mockQuickMatch,
      holeScores: [
        {
          holeNumber: 7,
          participantId: 'user-1',
          score: 5,
          recordedByParticipantId: 'user-2',
        },
      ],
    };

    const result = await montaCon([pendiente(7, null)], conNumero);

    expect(result.current.discrepancias).toHaveLength(1);
    expect(submitQuickMatchHoleScoreUseCase.execute).not.toHaveBeenCalled();
  });

  it('no se vacía dos veces a la vez', async () => {
    let suelta;
    submitQuickMatchHoleScoreUseCase.execute.mockImplementation(
      () =>
        new Promise((resolve) => {
          suelta = resolve;
        }),
    );

    const result = await montaCon([pendiente(7, 5)]);
    await act(async () => {
      await result.current.refetch();
    });

    expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledTimes(1);
    suelta?.({});
  });

  it('lo que ya coincide se quita de la cola sin volver a enviarlo', async () => {
    // Reenviarlo no añade nada y sí puede restar: si entre medias alguien
    // termina la partida, el 409 lo daría por perdido y le pediría al jugador
    // que volviera a anotar un hoyo que el servidor ya tiene, con ese resultado
    const igual = {
      ...mockQuickMatch,
      holeScores: [
        {
          holeNumber: 7,
          participantId: 'user-1',
          score: 5,
          recordedByParticipantId: 'user-2',
        },
      ],
    };

    const result = await montaCon([pendiente(7, 5)], igual);

    await waitFor(() =>
      expect(offlineQueue.remove).toHaveBeenCalledWith(
        'qm-1',
        7,
        'user-1',
        null,
      ),
    );
    expect(submitQuickMatchHoleScoreUseCase.execute).not.toHaveBeenCalled();
    expect(result.current.discrepancias).toHaveLength(0);
    expect(result.current.perdidos).toEqual([]);
  });

  it('resolver a mi favor no envía en el acto: deja la decisión tomada', async () => {
    // Enviar aquí mismo abría tres agujeros: si no llega no se entera nadie, el
    // sondeo puede estar vaciando a la vez y mandarlo dos veces, y la decisión
    // se perdía al cerrar la app. Guardada en la entrada, la envía el vaciado.
    const result = await montaCon([pendiente(7, 5)], conAnotacionDe(6));

    await act(async () => {
      await result.current.resuelveDiscrepancia(7, 'user-1', 'mio');
    });

    expect(offlineQueue.enqueue).toHaveBeenCalledWith(
      'qm-1',
      7,
      expect.objectContaining({ score: 5, decidido: true }),
      'user-1',
      'user-1',
      { matchName: null, matchNumber: null },
    );
    expect(result.current.discrepancias).toHaveLength(0);
  });

  // CodeRabbit (PR #169): al adoptar la entrada elegida se conserva SU hora de
  // anotación, también si no la tenía, aunque sea huérfana (sin dueño) y la
  // cola la reencole a nombre de quien decide
  it.each([
    ['con hora', Date.parse('2026-12-12T09:30:00Z')],
    ['sin hora (de la versión anterior)', undefined],
  ])(
    'decidir «mío» conserva la hora de la entrada elegida: %s',
    async (_caso, anotadoEn) => {
      const huerfana = {
        ...pendiente(7, 5),
        userId: null,
        ...(anotadoEn === undefined ? {} : { anotadoEn }),
      };
      const result = await montaCon([huerfana], conAnotacionDe(6));

      await act(async () => {
        await result.current.resuelveDiscrepancia(7, 'user-1', 'mio');
      });

      const laPartida = offlineQueue.enqueue.mock.calls.at(-1)[5];
      expect(laPartida).toHaveProperty('anotadoEn');
      expect(laPartida.anotadoEn).toBe(anotadoEn);
    },
  );

  it('lo ya decidido se envía sin volver a preguntar', async () => {
    const decidida = {
      ...pendiente(7, 5),
      scoreData: { score: 5, decidido: true },
    };

    const result = await montaCon([decidida], conAnotacionDe(6));

    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledWith(
        'qm-1',
        7,
        5,
        { annotatedAt: null },
      ),
    );
    expect(result.current.discrepancias).toHaveLength(0);
  });

  it('resolver a favor del que hay descarta el mío sin enviarlo', async () => {
    const result = await montaCon([pendiente(7, 5)], conAnotacionDe(6));

    await act(async () => {
      await result.current.resuelveDiscrepancia(7, 'user-1', 'elQueHay');
    });

    expect(submitQuickMatchHoleScoreUseCase.execute).not.toHaveBeenCalled();
    expect(offlineQueue.remove).toHaveBeenCalledWith('qm-1', 7, 'user-1', null);
    expect(result.current.discrepancias).toHaveLength(0);
  });

  it('con un valor que no es ninguno de los dos no toca nada', async () => {
    // Las dos ramas hacen cosas opuestas y una de ellas descarta la anotación
    // del jugador: si un tercer valor cayera en cualquiera de ellas, un error
    // de escritura en quien llame borraría un golpe sin decir nada
    const result = await montaCon([pendiente(7, 5)], conAnotacionDe(6));
    await waitFor(() => expect(result.current.discrepancias).toHaveLength(1));

    await act(async () => {
      await result.current.resuelveDiscrepancia(7, 'user-1', 'servidor');
    });

    expect(offlineQueue.remove).not.toHaveBeenCalled();
    expect(offlineQueue.enqueue).not.toHaveBeenCalled();
    expect(result.current.discrepancias).toHaveLength(1);
  });
});

/**
 * LA TABLA E — lo guardado en el móvil se VE.
 *
 * Sin esto la función engaña: el jugador anota, no sale ningún error porque
 * para él está anotado, y la casilla sigue diciendo «Anotar». Lo natural es
 * volver a pulsar. La tarjeta, el selector de hoyo y la clasificación salen
 * todos de la misma lista, y la clasificación se calcula aquí, así que basta
 * con sumar la cola a esa lista para que las tres lo vean.
 *
 * Y «no coincide» no basta para hablar de disputa: para eso hace falta alguien
 * con quien discrepar. Con un solo anotador no lo hay, y lo que uno mismo anotó
 * tampoco se discute consigo mismo — ahí lo nuevo es una corrección, y
 * esconderla era FE #530.
 *
 *   caso                                   | qué se ve en la casilla
 *   ---------------------------------------|--------------------------------
 *   el servidor no tiene el hoyo           | lo guardado en el móvil
 *   el servidor lo tiene y coincide        | lo del servidor (da igual)
 *   no coincide, y anota UNO SOLO          | lo guardado: es una corrección
 *   no coincide, y lo del servidor lo      | lo guardado: es una corrección
 *     anoté YO                             |
 *   no coincide, y lo anotó OTRO           | lo del SERVIDOR: está en disputa
 *                                          | y la aplicación no elige
 *   no coincide y no se sabe quién lo      | lo del SERVIDOR: se pregunta, que
 *     anotó (o quién soy)                  | es lo que no rompe nada de nadie
 *   ...y el jugador ya decidió que el suyo | lo suyo, en cuanto lo decide
 */
/**
 * LA TABLA F — los huecos entre el móvil y el servidor.
 *
 * Todo lo de aquí sale de mirar qué pasa MIENTRAS: mientras un envío está en
 * vuelo, mientras el jugador decide, mientras se cambia de partida. Son los
 * casos que no se ven leyendo el camino feliz de arriba abajo.
 */
const rechazoF = (status) =>
  Object.assign(new Error(`HTTP ${status}`), { status });

describe('useQuickMatchScoring · lo que pasa mientras (FE #515, tabla F)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getGolfCourseUseCase.execute.mockResolvedValue({
      holes: [],
      tees: [],
      name: 'Campo',
    });
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);
    offlineQueue.getByMatch.mockReturnValue([]);
    offlineQueue.size.mockReturnValue(0);
    submitQuickMatchHoleScoreUseCase.execute.mockResolvedValue({});
    submitQuickMatchProxyHoleScoreUseCase.execute.mockResolvedValue({});
  });

  const pendiente = (holeNumber, score, participantId = 'user-1') => ({
    matchId: 'qm-1',
    holeNumber,
    participantId,
    scoreData: { score },
  });

  const conAnotacionDe = (score, holeNumber = 7) => ({
    ...mockQuickMatch,
    holeScores: [
      {
        holeNumber,
        participantId: 'user-1',
        score,
        recordedByParticipantId: 'user-2',
      },
    ],
  });

  const montaCon = async (pendientes, partida = mockQuickMatch) => {
    offlineQueue.getByMatch.mockReturnValue(pendientes);
    getQuickMatchUseCase.execute.mockResolvedValue(partida);
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    return result;
  };

  it('al enviar lo guardado vuelve a pedir la partida, para que el golpe no se esfume', async () => {
    // Se quita de la cola, pero la foto que hay en memoria es de ANTES del
    // envío y no lo trae: sin volver a pedirla, la casilla vuelve a decir
    // «Anotar» durante diez segundos y el jugador anota el mismo hoyo dos veces
    await montaCon([pendiente(7, 5)]);

    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalled(),
    );
    await waitFor(() =>
      expect(getQuickMatchUseCase.execute).toHaveBeenCalledTimes(2),
    );
  });

  it('y no se queda dando vueltas: pedir la partida no vuelve a vaciar', async () => {
    // El vaciado lo dispara el sondeo, y aquí el vaciado pide otro sondeo: sin
    // el cerrojo puesto, cada envío pediría otra partida, sin fin
    await montaCon([pendiente(7, 5)]);

    await waitFor(() =>
      expect(getQuickMatchUseCase.execute).toHaveBeenCalledTimes(2),
    );
    await new Promise((r) => setTimeout(r, 60));
    expect(getQuickMatchUseCase.execute).toHaveBeenCalledTimes(2);
    expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledTimes(1);
  });

  it('si no se envió nada, no pide la partida otra vez', async () => {
    // Un vaciado que solo encuentra conflictos no ha cambiado nada en el
    // servidor: volver a pedirla es una petición de más en cada sondeo
    await montaCon([pendiente(7, 5)], conAnotacionDe(6));

    await new Promise((r) => setTimeout(r, 60));
    expect(getQuickMatchUseCase.execute).toHaveBeenCalledTimes(1);
  });

  it('un envío atascado no se lleva por delante el conflicto de otro hoyo', async () => {
    // El aviso está abierto y el jugador leyéndolo. Si los conflictos se
    // calcularan sobre la marcha, cortar el bucle antes de llegar al hoyo en
    // disputa lo borraría de la lista y el aviso se cerraría solo
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(rechazoF(429));

    const result = await montaCon(
      [pendiente(1, 4), pendiente(7, 5)],
      conAnotacionDe(6),
    );

    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalled(),
    );
    expect(result.current.discrepancias).toHaveLength(1);
    expect(result.current.discrepancias[0].holeNumber).toBe(7);
  });

  it('lo que el jugador resuelve mientras se envía otra cosa no se deshace', async () => {
    // El bucle trabaja sobre la foto de la cola de cuando empezó. Si no la
    // relee, manda un golpe que el jugador acaba de descartar
    let suelta;
    submitQuickMatchHoleScoreUseCase.execute.mockImplementationOnce(
      () =>
        new Promise((r) => {
          suelta = r;
        }),
    );

    const result = await montaCon([pendiente(1, 4), pendiente(7, 5)]);
    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledTimes(1),
    );

    // El jugador descarta el hoyo 7 mientras el 1 sigue en vuelo
    offlineQueue.getByMatch.mockReturnValue([pendiente(1, 4)]);
    await act(async () => {
      result.current.resuelveDiscrepancia(7, 'user-1', 'elQueHay');
      suelta?.({});
    });

    expect(submitQuickMatchHoleScoreUseCase.execute).not.toHaveBeenCalledWith(
      'qm-1',
      7,
      5,
    );
  });

  it('el aviso de un hoyo perdido no se repite dos veces', async () => {
    // «Los hoyos 7, 7 no se pudieron guardar» es lo que sale si se apila sin
    // mirar si ya estaba
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(rechazoF(409));

    const result = await montaCon([pendiente(7, 5)]);
    await waitFor(() => expect(result.current.perdidos).toHaveLength(1));

    await act(async () => {
      await result.current.refetch();
    });

    expect(result.current.perdidos).toHaveLength(1);
  });

  it('al reanotar un hoyo perdido, el aviso se va aunque tampoco llegue', async () => {
    // El aviso pide volver a anotarlo. Si al hacerlo el golpe se queda otra vez
    // en el móvil, sigue habiendo anotación: lo que ya no hay es nada perdido
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValueOnce(
      rechazoF(409),
    );

    const result = await montaCon([pendiente(7, 5)]);
    await waitFor(() => expect(result.current.perdidos).toHaveLength(1));

    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(
      new TypeError('Failed to fetch'),
    );
    await act(async () => {
      await result.current.submitScore(7, 'user-1', 6);
    });

    expect(result.current.perdidos).toEqual([]);
  });

  it('al cambiar de partida no se queda en pantalla la anterior', async () => {
    // Si la nueva no llega a cargar y no hay nada guardado de ella, antes se
    // quedaba la partida ANTERIOR con sus hoyos y su campo, lista para anotar
    // encima como si fuera esta
    offlineQueue.getByMatch.mockReturnValue([]);
    // Un campo de fuera de España: su país tampoco puede quedarse (19 oct)
    getGolfCourseUseCase.execute.mockResolvedValue({
      holes: [],
      tees: [],
      name: 'Campo',
      countryCode: 'PT',
    });
    const { result, rerender } = renderHook(
      ({ id }) => useQuickMatchScoring(id, 'user-1'),
      {
        initialProps: { id: 'qm-1' },
      },
    );
    await waitFor(() => expect(result.current.courseCountryCode).toBe('PT'));

    getQuickMatchUseCase.execute.mockRejectedValue(
      new TypeError('Failed to fetch'),
    );
    rerender({ id: 'qm-2' });

    await waitFor(() => expect(result.current.quickMatch).toBeNull());
    expect(result.current.holes).toEqual([]);
    expect(result.current.courseName).toBeNull();
    expect(result.current.courseCountryCode).toBeNull();
  });

  it('el campo de la partida anterior no cae sobre la nueva', async () => {
    // El campo tarda mas que la partida, y `holes` no se vuelve a escribir
    // nunca: la nueva se quedaba con los pares y los indices de la anterior el
    // resto de la sesion, y el siguiente sondeo los guardaba dentro de SU
    // entrada, con lo que sin cobertura el neto salia con el par equivocado
    offlineQueue.getByMatch.mockReturnValue([]);
    let sueltaElCampo;
    getGolfCourseUseCase.execute.mockImplementation(
      () =>
        new Promise((r) => {
          sueltaElCampo = () =>
            r({
              holes: [{ holeNumber: 1, par: 3 }],
              tees: [],
              name: 'El de antes',
            });
        }),
    );

    const { result, rerender } = renderHook(
      ({ id }) => useQuickMatchScoring(id, 'user-1'),
      {
        initialProps: { id: 'qm-1' },
      },
    );
    await waitFor(() =>
      expect(getGolfCourseUseCase.execute).toHaveBeenCalled(),
    );

    rerender({ id: 'qm-2' });
    await act(async () => {
      sueltaElCampo();
    });

    expect(result.current.holes).toEqual([]);
    expect(result.current.courseName).toBeNull();
  });

  it('una respuesta rezagada no quita la espera de la partida nueva', async () => {
    // Sin esto la pantalla pasa de largo por sus dos guardas y pinta la tarjeta
    // vacia: sin nombre, sin jugadores y con dieciocho casillas diciendo «Anotar»
    offlineQueue.getByMatch.mockReturnValue([]);
    let sueltaLaVieja;
    getQuickMatchUseCase.execute.mockImplementation(
      () =>
        new Promise((_, rechaza) => {
          sueltaLaVieja = () => rechaza(new TypeError('Failed to fetch'));
        }),
    );

    const { result, rerender } = renderHook(
      ({ id }) => useQuickMatchScoring(id, 'user-1'),
      {
        initialProps: { id: 'qm-1' },
      },
    );
    await waitFor(() =>
      expect(getQuickMatchUseCase.execute).toHaveBeenCalledWith('qm-1'),
    );

    const laDeAntes = sueltaLaVieja;
    rerender({ id: 'qm-2' });
    await act(async () => {
      laDeAntes();
    });

    expect(result.current.isLoading).toBe(true);
    expect(result.current.loadError).toBeNull();
  });

  it('al cambiar de partida no se arrastra lo de la anterior', async () => {
    // La ruta no lleva `key`, así que ir de una partida a otra reutiliza el
    // hook: sin limpiar, el aviso rojo y el conflicto de la partida de antes se
    // quedan en pantalla contra los hoyos de la nueva
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(rechazoF(409));
    offlineQueue.getByMatch.mockReturnValue([pendiente(7, 5)]);

    const { result, rerender } = renderHook(
      ({ id }) => useQuickMatchScoring(id, 'user-1'),
      {
        initialProps: { id: 'qm-1' },
      },
    );
    await waitFor(() => expect(result.current.perdidos).toHaveLength(1));

    offlineQueue.getByMatch.mockReturnValue([]);
    offlineQueue.size.mockReturnValue(0);
    rerender({ id: 'qm-2' });

    await waitFor(() => expect(result.current.perdidos).toEqual([]));
    expect(result.current.discrepancias).toEqual([]);
    expect(result.current.pendientes).toBe(0);
  });
});

describe('useQuickMatchScoring · lo guardado se ve (FE #515, tabla E)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getGolfCourseUseCase.execute.mockResolvedValue({
      holes: [],
      tees: [],
      name: 'Campo',
    });
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);
    offlineQueue.getByMatch.mockReturnValue([]);
    submitQuickMatchHoleScoreUseCase.execute.mockResolvedValue({});
    submitQuickMatchProxyHoleScoreUseCase.execute.mockResolvedValue({});
  });

  const conAnotacionDe = (score) => ({
    ...mockQuickMatch,
    holeScores: [
      {
        holeNumber: 7,
        participantId: 'user-1',
        score,
        recordedByParticipantId: 'user-2',
      },
    ],
  });

  const pendiente = (holeNumber, score, participantId = 'user-1') => ({
    matchId: 'qm-1',
    holeNumber,
    participantId,
    scoreData: { score },
  });

  const montaCon = async (pendientes, partida = mockQuickMatch) => {
    offlineQueue.getByMatch.mockReturnValue(pendientes);
    getQuickMatchUseCase.execute.mockResolvedValue(partida);
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    return result;
  };

  it('un hoyo que solo está en el móvil sale en la lista que se pinta', async () => {
    // Aquí el envío no llega: la entrada se queda en la cola, que es el caso
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(
      new TypeError('Failed to fetch'),
    );

    const result = await montaCon([pendiente(7, 5)]);

    expect(result.current.holeScoresVisibles).toContainEqual(
      expect.objectContaining({
        holeNumber: 7,
        participantId: 'user-1',
        score: 5,
      }),
    );
  });

  it('una bola recogida guardada en el móvil también se ve', async () => {
    // `null` no es «no hay anotación»: es la raya, y significa lo contrario
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(
      new TypeError('Failed to fetch'),
    );

    const result = await montaCon([pendiente(7, null)]);

    expect(result.current.holeScoresVisibles).toContainEqual(
      expect.objectContaining({
        holeNumber: 7,
        participantId: 'user-1',
        score: null,
      }),
    );
  });

  it('en disputa manda el del servidor hasta que el jugador decida', async () => {
    const result = await montaCon([pendiente(7, 5)], conAnotacionDe(6));

    const fila = result.current.holeScoresVisibles.find(
      (hs) => hs.holeNumber === 7,
    );
    expect(fila.score).toBe(6);
    expect(
      result.current.holeScoresVisibles.filter((hs) => hs.holeNumber === 7),
    ).toHaveLength(1);
  });

  it('en cuanto decide que vale el suyo, es el suyo el que se ve', async () => {
    const decidida = {
      ...pendiente(7, 5),
      scoreData: { score: 5, decidido: true },
    };
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(
      new TypeError('Failed to fetch'),
    );

    const result = await montaCon([decidida], conAnotacionDe(6));

    expect(
      result.current.holeScoresVisibles.find((hs) => hs.holeNumber === 7).score,
    ).toBe(5);
  });

  it('sin nada guardado, es exactamente lo que dice el servidor', async () => {
    const result = await montaCon([], conAnotacionDe(6));
    expect(result.current.holeScoresVisibles).toEqual(
      conAnotacionDe(6).holeScores,
    );
  });
});

/**
 * LA TABLA G — cuando lo guardado y lo enviado hablan del MISMO hoyo.
 *
 * La cola guarda una anotación por hoyo y jugador, y el envío directo escribe
 * sobre ese mismo hoyo. Cuando los dos caminos se cruzan, gana el último que
 * el jugador hizo: cualquier otra cosa le devuelve un resultado que ya había
 * corregido, y encima preguntándoselo con su propio nombre.
 *
 *   caso                                    | qué pasa
 *   ----------------------------------------|-------------------------------
 *   corrijo un hoyo que tenía guardado y     | lo guardado sobra y se tira: el
 *   esta vez sí llega                        | servidor ya tiene lo bueno
 *   lo reanoto mientras se envía lo de antes | al acabar el envío viejo no se
 *                                            | borra lo nuevo
 *   el móvil no puede guardar                | se dice en rojo; el golpe no
 *                                            | desaparece en silencio
 *   resuelvo y la entrada ya no está         | el aviso se cierra igual
 */
describe('useQuickMatchScoring · lo guardado y lo enviado, mismo hoyo (FE #515, tabla G)', () => {
  // Aquí la cola guarda de verdad. Con los mocks inertes de los otros bloques,
  // un `remove` que no quita nada deja pasar justo los defectos de este grupo:
  // el efecto que se comprueba es que lo borrado deje de salir
  let cola;
  const mismo = (e, hoyo, quien) =>
    e.holeNumber === hoyo && e.participantId === quien;

  beforeEach(() => {
    vi.clearAllMocks();
    cola = [];
    offlineQueue.getByMatch.mockImplementation(() => cola);
    offlineQueue.size.mockImplementation(() => cola.length);
    offlineQueue.enqueue.mockImplementation(
      (matchId, holeNumber, scoreData, participantId) => {
        cola = cola.filter((e) => !mismo(e, holeNumber, participantId));
        cola.push({ matchId, holeNumber, participantId, scoreData });
        return true;
      },
    );
    offlineQueue.remove.mockImplementation(
      (matchId, holeNumber, participantId) => {
        cola = cola.filter((e) => !mismo(e, holeNumber, participantId));
        return true;
      },
    );
    getGolfCourseUseCase.execute.mockResolvedValue({
      holes: [],
      tees: [],
      name: 'Campo',
    });
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);
    submitQuickMatchHoleScoreUseCase.execute.mockResolvedValue({});
    submitQuickMatchProxyHoleScoreUseCase.execute.mockResolvedValue({});
  });

  const pendiente = (holeNumber, score, participantId = 'user-1') => ({
    matchId: 'qm-1',
    holeNumber,
    participantId,
    scoreData: { score },
  });

  const monta = async () => {
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    return result;
  };

  it('corregir un hoyo que estaba guardado tira lo guardado', async () => {
    // Tal y como pasa: el jugador ya está en la pantalla, anota sin cobertura
    // —el golpe se queda en el móvil— y corrige ese mismo hoyo cuando vuelve.
    // Si lo viejo no se tira, el siguiente vaciado lo manda y PISA la
    // corrección en el servidor; y si el servidor ya la tuviera, le preguntaría
    // al jugador si quiere recuperar el resultado que él mismo corrigió, con su
    // propio nombre al lado
    const result = await monta();

    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValueOnce(
      new TypeError('Failed to fetch'),
    );
    await act(async () => {
      await result.current.submitScore(5, 'user-1', 4);
    });
    expect(cola).toHaveLength(1);
    // El intento de antes también fue con un 4, y era legítimo: lo que no
    // puede volver a salir es el reenvío de lo guardado
    submitQuickMatchHoleScoreUseCase.execute.mockClear();

    await act(async () => {
      await result.current.submitScore(5, 'user-1', 6);
    });

    await waitFor(() => expect(cola).toHaveLength(0));
    expect(submitQuickMatchHoleScoreUseCase.execute).not.toHaveBeenCalledWith(
      'qm-1',
      5,
      4,
    );
    expect(result.current.discrepancias).toHaveLength(0);
  });

  it('el envío que acaba no borra una anotación más nueva del mismo hoyo', async () => {
    // Mientras el golpe viejo está en vuelo, el jugador reanota ese hoyo y
    // tampoco llega: lo nuevo entra en la cola. Borrar «el hoyo 5» a secas se
    // lleva por delante la corrección, y el servidor se queda con lo viejo
    let suelta;
    submitQuickMatchHoleScoreUseCase.execute.mockImplementationOnce(
      () =>
        new Promise((r) => {
          suelta = r;
        }),
    );
    cola = [pendiente(5, 4)];

    await monta();
    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledTimes(1),
    );

    cola = [pendiente(5, 6)];
    await act(async () => {
      suelta?.({});
    });

    expect(cola).toContainEqual(
      expect.objectContaining({ holeNumber: 5, scoreData: { score: 6 } }),
    );
  });

  it('si el móvil no puede guardar el golpe, se dice', async () => {
    // En un iPhone sin espacio, o en una ventana privada, `localStorage` se
    // niega. Callarlo es lo peor de todo: ni recuadro rojo ni aviso ámbar, y
    // el golpe desaparecido
    offlineQueue.enqueue.mockReturnValue(false);
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(
      new TypeError('Failed to fetch'),
    );

    const result = await monta();
    await act(async () => {
      await result.current.submitScore(5, 'user-1', 4);
    });

    expect(result.current.saveError).toBeTruthy();
  });

  it('resolver un conflicto cuya entrada ya no está cierra el aviso igual', async () => {
    // Si no, el velo se queda encima para siempre: no se puede anotar, ni
    // terminar, ni cancelar, y recargar devuelve al mismo sitio
    const conAnotacion = {
      ...mockQuickMatch,
      holeScores: [
        {
          holeNumber: 7,
          participantId: 'user-1',
          score: 6,
          recordedByParticipantId: 'user-2',
        },
      ],
    };
    getQuickMatchUseCase.execute.mockResolvedValue(conAnotacion);
    cola = [pendiente(7, 5)];

    const result = await monta();
    await waitFor(() => expect(result.current.discrepancias).toHaveLength(1));

    cola = [];
    await act(async () => {
      result.current.resuelveDiscrepancia(7, 'user-1', 'mio');
    });

    expect(result.current.discrepancias).toHaveLength(0);
  });
});

/**
 * LA TABLA H — nunca dos escrituras a la vez sobre el mismo hoyo.
 *
 * El vaciado y el envío directo escriben en el mismo sitio, y el orden de
 * llegada no lo decide nadie: si el golpe viejo sale primero y llega el
 * último, el servidor se queda con el viejo y la corrección no está en ninguna
 * parte —ni en la cola, que ya se vació, ni en el servidor—. Con un solo
 * cerrojo para las dos, el orden deja de importar porque no se solapan.
 *
 *   caso                          | qué pasa
 *   ------------------------------|-----------------------------------------
 *   anoto mientras se vacía       | el golpe se guarda; sale en el siguiente
 *                                 | sondeo, detrás de lo que ya iba
 *   llega un sondeo mientras       | el vaciado no arranca; lo hará el
 *   estoy anotando                | siguiente
 */
describe('useQuickMatchScoring · una escritura cada vez (FE #515, tabla H)', () => {
  let cola;
  const mismo = (e, hoyo, quien) =>
    e.holeNumber === hoyo && e.participantId === quien;

  beforeEach(() => {
    vi.clearAllMocks();
    cola = [];
    offlineQueue.getByMatch.mockImplementation(() => cola);
    offlineQueue.size.mockImplementation(() => cola.length);
    offlineQueue.enqueue.mockImplementation(
      (matchId, holeNumber, scoreData, participantId) => {
        cola = cola.filter((e) => !mismo(e, holeNumber, participantId));
        cola.push({ matchId, holeNumber, participantId, scoreData });
        return true;
      },
    );
    offlineQueue.remove.mockImplementation(
      (matchId, holeNumber, participantId) => {
        cola = cola.filter((e) => !mismo(e, holeNumber, participantId));
        return true;
      },
    );
    getGolfCourseUseCase.execute.mockResolvedValue({
      holes: [],
      tees: [],
      name: 'Campo',
    });
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);
    submitQuickMatchHoleScoreUseCase.execute.mockResolvedValue({});
    submitQuickMatchProxyHoleScoreUseCase.execute.mockResolvedValue({});
  });

  it('anotar mientras se vacía guarda el golpe en vez de mandarlo', async () => {
    // Mandarlo abre justo la carrera: el 4 ya está en vuelo, y si el 6 llega
    // antes, el servidor se queda con el 4 y del 6 no queda ni rastro
    let suelta;
    submitQuickMatchHoleScoreUseCase.execute.mockImplementationOnce(
      () =>
        new Promise((r) => {
          suelta = r;
        }),
    );
    cola = [
      {
        matchId: 'qm-1',
        holeNumber: 5,
        participantId: 'user-1',
        scoreData: { score: 4 },
      },
    ];

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledTimes(1),
    );

    await act(async () => {
      await result.current.submitScore(5, 'user-1', 6);
    });

    expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledTimes(1);
    expect(cola).toContainEqual(
      expect.objectContaining({ holeNumber: 5, scoreData: { score: 6 } }),
    );
    expect(result.current.saveError).toBeNull();

    suelta?.({});
  });

  it('el vaciado no arranca si hay un golpe en vuelo', async () => {
    let suelta;
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    submitQuickMatchHoleScoreUseCase.execute.mockImplementationOnce(
      () =>
        new Promise((r) => {
          suelta = r;
        }),
    );
    let anotando;
    act(() => {
      anotando = result.current.submitScore(5, 'user-1', 6);
    });

    // Con el golpe en vuelo entra un sondeo y encuentra otra cosa guardada
    cola = [
      {
        matchId: 'qm-1',
        holeNumber: 8,
        participantId: 'user-1',
        scoreData: { score: 3 },
      },
    ];
    await act(async () => {
      await result.current.refetch();
    });

    expect(submitQuickMatchHoleScoreUseCase.execute).not.toHaveBeenCalledWith(
      'qm-1',
      8,
      3,
    );

    await act(async () => {
      suelta?.({});
      await anotando;
    });
  });
});

/**
 * LA TABLA N — poder anotar tras volver a abrir la aplicación sin cobertura.
 *
 * Es la finalidad de todo esto. Guardar los golpes no basta: si al abrir no se
 * puede pintar la partida —ni hoyos, ni pares, ni quién juega— no hay nada que
 * anotar. Y el service worker no ayuda a propósito: las llamadas a la API son
 * `NetworkOnly` para no dar por buenos datos rancios sin decirlo.
 *
 *   caso                                | qué pasa
 *   ------------------------------------|-----------------------------------
 *   carga bien                          | se guarda la partida y su campo
 *   sin señal, con lo guardado          | se pinta, y se puede anotar
 *   sin señal, sin nada guardado        | como antes: no hay nada que pintar
 *   el servidor dice 404 o 403          | NO se usa lo guardado: esa partida
 *                                       | ya no está, o no es nuestra
 *   vuelve la señal                     | manda el servidor
 */
describe('useQuickMatchScoring · volver a abrir sin cobertura (FE #524, tabla N)', () => {
  beforeEach(() => {
    // Este fichero corre sin almacenamiento, y el módulo lo envuelve en
    // try/catch: sin esto los tests pasarían por no haber dónde guardar
    const guardado = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k) => (guardado.has(k) ? guardado.get(k) : null),
      setItem: (k, v) => guardado.set(k, String(v)),
      removeItem: (k) => guardado.delete(k),
    });
    vi.clearAllMocks();
    olvidaTodo();
    offlineQueue.getByMatch.mockReturnValue([]);
    offlineQueue.size.mockReturnValue(0);
    getGolfCourseUseCase.execute.mockResolvedValue({
      id: 'course-1',
      name: 'Son Parc',
      holes: [{ holeNumber: 1, par: 4 }],
      tees: [],
    });
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);
  });

  const monta = async () => {
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    return result;
  };

  const sinSenal = () =>
    getQuickMatchUseCase.execute.mockRejectedValue(
      new TypeError('Failed to fetch'),
    );

  it('el país del campo, para el botón del mapa (19 oct); antes de llegar, null', async () => {
    getGolfCourseUseCase.execute.mockResolvedValue({
      id: 'course-1',
      name: 'Ponte de Lima',
      countryCode: 'PT',
      holes: [{ holeNumber: 1, par: 4 }],
      tees: [],
    });
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    expect(result.current.courseCountryCode).toBeNull();

    await waitFor(() => expect(result.current.courseCountryCode).toBe('PT'));
  });

  it('sin señal, el país del campo guardado', async () => {
    recuerda('qm-1', {
      partida: mockQuickMatch,
      campo: {
        holes: [{ holeNumber: 1, par: 4 }],
        tees: [],
        name: 'Ponte de Lima',
        countryCode: 'PT',
      },
    });
    sinSenal();

    const result = await monta();

    expect(result.current.courseCountryCode).toBe('PT');
  });

  it('al cargarla se guarda la partida y su campo', async () => {
    await monta();

    await waitFor(() => expect(loQueSeSupo('qm-1')).not.toBeNull());
    expect(loQueSeSupo('qm-1').partida.id).toBe('qm-1');
    expect(loQueSeSupo('qm-1').campo.holes).toHaveLength(1);
  });

  it('sin señal se pinta lo guardado, y se puede anotar', async () => {
    // Lo que se busca: el jugador vuelve a la aplicación en el campo. Sin esto
    // se encuentra una pantalla vacía y ahí ya no hay nada que anotar
    recuerda('qm-1', {
      partida: mockQuickMatch,
      campo: { holes: [{ holeNumber: 1, par: 4 }], tees: [], name: 'Son Parc' },
    });
    sinSenal();

    const result = await monta();

    expect(result.current.quickMatch?.id).toBe('qm-1');
    expect(result.current.holes).toHaveLength(1);
    expect(result.current.isScorer).toBe(true);
    expect(result.current.courseName).toBe('Son Parc');
  });

  it('y se dice que puede no estar al día', async () => {
    // La pantalla lo pinta en ámbar mirando este error: sin él se leería como
    // si fuera lo que hay ahora mismo en el servidor
    recuerda('qm-1', {
      partida: mockQuickMatch,
      campo: { holes: [], tees: [] },
    });
    sinSenal();

    const result = await monta();

    expect(result.current.loadError).toBeTruthy();
  });

  it('sin señal y sin nada guardado, no hay nada que pintar', async () => {
    sinSenal();

    const result = await monta();

    expect(result.current.quickMatch).toBeNull();
  });

  it('si el servidor dice que ya no está, no se resucita', async () => {
    // Un 404 es una respuesta: esa partida se borró. Pintarla desde el móvil
    // sería enseñar algo que ya no existe, y dejar anotar sobre ello
    recuerda('qm-1', {
      partida: mockQuickMatch,
      campo: { holes: [], tees: [] },
    });
    getQuickMatchUseCase.execute.mockRejectedValue(
      Object.assign(new Error('no está'), { status: 404 }),
    );

    const result = await monta();

    expect(result.current.quickMatch).toBeNull();
    expect(loQueSeSupo('qm-1')).toBeNull();
  });

  it('con la sesión caducada no se pinta lo guardado', async () => {
    // Un 401 sí desmiente: no hemos entrado, y enseñar la partida de todas
    // formas dejaría anotar a quien la aplicación no sabe quién es
    recuerda('qm-1', {
      partida: mockQuickMatch,
      campo: { holes: [], tees: [] },
    });
    getQuickMatchUseCase.execute.mockRejectedValue(
      Object.assign(new Error('fuera'), { status: 401 }),
    );

    const result = await monta();

    expect(result.current.quickMatch).toBeNull();
  });

  it('con el servidor caído sí se pinta: un 5xx no desmiente nada', async () => {
    // La partida sigue ahí, es el backend el que está mal. Y así tampoco se
    // puede anotar, que es justo lo que esto viene a evitar
    recuerda('qm-1', {
      partida: mockQuickMatch,
      campo: { holes: [{ holeNumber: 1, par: 4 }], tees: [] },
    });
    getQuickMatchUseCase.execute.mockRejectedValue(
      Object.assign(new Error('boom'), { status: 500 }),
    );

    const result = await monta();

    expect(result.current.quickMatch?.id).toBe('qm-1');
    expect(result.current.isScorer).toBe(true);
  });

  it('cuando vuelve la señal manda el servidor', async () => {
    recuerda('qm-1', {
      partida: {
        ...mockQuickMatch,
        holeScores: [{ holeNumber: 1, participantId: 'user-1', score: 9 }],
      },
      campo: { holes: [], tees: [] },
    });

    const result = await monta();

    expect(result.current.quickMatch.holeScores).toHaveLength(0);
  });
});

/**
 * LA TABLA P — lo guardado no puede pisar lo que ya hay en pantalla.
 *
 * Salió de la revisión, y es lo contrario de lo que la tabla N buscaba: lo
 * guardado sirve para ARRANCAR sin señal, no para corregir a la pantalla que
 * ya está funcionando. Cerrar la partida se aplica en local a propósito —para
 * que un corte justo después del POST no la deje viva—, y restaurar en cada
 * sondeo fallido devolvía esa partida a «en curso».
 *
 *   caso                                   | qué pasa
 *   ---------------------------------------|-------------------------------
 *   no hay nada en pantalla y falla        | se pinta lo guardado
 *   YA hay partida en pantalla y falla     | no se toca: manda la pantalla
 *   se cierra la partida y se cae la red   | sigue cerrada
 *   se pinta de memoria                    | se dice, sea cual sea el fallo
 */
describe('useQuickMatchScoring · lo guardado no pisa la pantalla (FE #524, tabla P)', () => {
  beforeEach(() => {
    const almacen = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k) => (almacen.has(k) ? almacen.get(k) : null),
      setItem: (k, v) => almacen.set(k, String(v)),
      removeItem: (k) => almacen.delete(k),
    });
    vi.clearAllMocks();
    olvidaTodo();
    offlineQueue.getByMatch.mockReturnValue([]);
    offlineQueue.size.mockReturnValue(0);
    getGolfCourseUseCase.execute.mockResolvedValue({
      id: 'course-1',
      name: 'Son Parc',
      holes: [{ holeNumber: 1, par: 4 }],
      tees: [],
    });
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);
  });

  const monta = async () => {
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    return result;
  };

  it('cerrar la partida y perder la red la deja cerrada', async () => {
    // El cierre se aplica en local justo para esto. Si al fallar el sondeo se
    // repusiera la foto guardada —de cuando estaba en curso— la pantalla
    // volvería a dejar anotar y cada guardado se estrellaría contra un 409
    const result = await monta();
    completeQuickMatchUseCase.execute.mockResolvedValue({
      ...mockQuickMatch,
      status: 'COMPLETED',
      isCompleted: true,
    });
    getQuickMatchUseCase.execute.mockRejectedValue(
      new TypeError('Failed to fetch'),
    );

    await act(async () => {
      await result.current.completeMatch();
    });

    expect(result.current.quickMatch.status).toBe('COMPLETED');
  });

  it('con la partida ya en pantalla, un sondeo que falla no la retrasa', async () => {
    const result = await monta();
    const antes = result.current.quickMatch;
    getQuickMatchUseCase.execute.mockRejectedValue(
      new TypeError('Failed to fetch'),
    );

    await act(async () => {
      await result.current.refetch();
    });

    expect(result.current.quickMatch).toBe(antes);
  });

  it('dice cuándo lo que se ve sale de la memoria del móvil', async () => {
    // Y no según el código del fallo: con un 5xx también se pinta de memoria, y
    // ahí salía la pantalla entera bajo un error rojo, sin avisar de nada
    recuerda('qm-1', {
      partida: mockQuickMatch,
      campo: { holes: [], tees: [] },
    });
    getQuickMatchUseCase.execute.mockRejectedValue(
      Object.assign(new Error('boom'), { status: 500 }),
    );

    const result = await monta();

    expect(result.current.pintadoDeMemoria).toBe(true);
  });

  it('con la partida recién traída del servidor, no se dice nada de memoria', async () => {
    const result = await monta();

    expect(result.current.pintadoDeMemoria).toBe(false);
  });

  it('el sondeo no degrada el campo que ya tenía guardado', async () => {
    // Cada sondeo reescribe la entrada. Releyendo lo que está a punto de
    // sobrescribir, si se hubiera desalojado escribía `campo: null` y la
    // siguiente vez sin señal no había hoyos con los que pintar la tarjeta
    const result = await monta();
    // Como si la entrada se hubiera desalojado para dejar sitio a otra partida
    olvidaTodo();

    await act(async () => {
      await result.current.refetch();
    });

    expect(loQueSeSupo('qm-1')?.campo?.holes).toHaveLength(1);
  });
});

/**
 * LA TABLA Q — cuándo se pregunta al servidor.
 *
 * Esto es golf: entre hoyo y hoyo pasan minutos, y preguntar cada diez
 * segundos gasta batería y datos para nada. Pero el sondeo hace DOS trabajos y
 * solo uno tolera esperar: traer lo que anotan otros aguanta un minuto; enviar
 * lo que quedó guardado en el móvil, no —esa es la razón de ser de todo esto—.
 *
 * Así que se pregunta cada minuto, y además en los dos momentos en los que de
 * verdad importa: cuando el navegador dice que vuelve la red, y cuando el
 * jugador vuelve a la aplicación —saca el móvil del bolsillo al llegar al
 * hoyo—. `navigator.onLine` no vale como verdad, pero como excusa para probar
 * sí: si el intento sale, había red.
 *
 *   caso                          | qué pasa
 *   ------------------------------|-------------------------------------
 *   nadie toca nada               | se pregunta cada minuto
 *   vuelve la red                 | se pregunta en el acto
 *   se vuelve a la aplicación     | se pregunta en el acto
 *   la aplicación se va al fondo  | no se pregunta por eso
 */
describe('useQuickMatchScoring · cuándo se pregunta (FE #524, tabla Q)', () => {
  beforeEach(() => {
    const almacen = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k) => (almacen.has(k) ? almacen.get(k) : null),
      setItem: (k, v) => almacen.set(k, String(v)),
      removeItem: (k) => almacen.delete(k),
    });
    vi.clearAllMocks();
    olvidaTodo();
    offlineQueue.getByMatch.mockReturnValue([]);
    offlineQueue.size.mockReturnValue(0);
    getGolfCourseUseCase.execute.mockResolvedValue({ holes: [], tees: [] });
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);
  });

  const monta = async () => {
    const { result, unmount } = renderHook(() =>
      useQuickMatchScoring('qm-1', 'user-1'),
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    getQuickMatchUseCase.execute.mockClear();
    return { result, unmount };
  };

  const conVisibilidad = (estado) => {
    Object.defineProperty(document, 'visibilityState', {
      value: estado,
      configurable: true,
    });
    document.dispatchEvent(new window.Event('visibilitychange'));
  };

  it('cuando vuelve la red se pregunta sin esperar al reloj', async () => {
    await monta();

    await act(async () => {
      window.dispatchEvent(new window.Event('online'));
    });

    expect(getQuickMatchUseCase.execute).toHaveBeenCalledTimes(1);
  });

  it('al volver a la aplicación se pregunta', async () => {
    // El gesto de siempre: llegas al hoyo y sacas el móvil del bolsillo
    await monta();

    await act(async () => {
      conVisibilidad('visible');
    });

    expect(getQuickMatchUseCase.execute).toHaveBeenCalledTimes(1);
  });

  it('la vuelta de la red se aprovecha aunque no se esté mirando', async () => {
    // Es una ocasión de sacar del móvil lo que quedó guardado. Perderla porque
    // la pantalla esté en segundo plano no le ahorra nada a nadie
    await monta();
    conVisibilidad('hidden');
    getQuickMatchUseCase.execute.mockClear();

    await act(async () => {
      window.dispatchEvent(new window.Event('online'));
    });

    expect(getQuickMatchUseCase.execute).toHaveBeenCalledTimes(1);
  });

  it('irse al fondo no dispara ninguna pregunta', async () => {
    await monta();

    await act(async () => {
      conVisibilidad('hidden');
    });

    expect(getQuickMatchUseCase.execute).not.toHaveBeenCalled();
  });

  it('al salir de la pantalla se dejan de escuchar los avisos', async () => {
    // Si no, cada partida abierta deja su oyente colgado y una vuelta a la
    // aplicación dispara tantas peticiones como pantallas se hayan visitado
    const { unmount } = await monta();

    unmount();
    await act(async () => {
      window.dispatchEvent(new window.Event('online'));
    });

    expect(getQuickMatchUseCase.execute).not.toHaveBeenCalled();
  });
});

describe('useQuickMatchScoring · un móvil compartido (FE #521)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getGolfCourseUseCase.execute.mockResolvedValue({
      holes: [],
      tees: [],
      name: 'Campo',
    });
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);
    submitQuickMatchHoleScoreUseCase.execute.mockResolvedValue({});
  });

  it('pide la cola con su propio identificador, no la entera', async () => {
    // La cola real filtra por dueño. Si el hook no le dice quién es, recibe
    // también lo que anotó la persona anterior en ese móvil — y lo envía con
    // ESTA sesión, pisando la tarjeta de quien esté dentro ahora
    offlineQueue.getByMatch.mockReturnValue([]);

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(offlineQueue.getByMatch).toHaveBeenCalledWith('qm-1', 'user-1');
    // Nunca a secas: eso traería lo de todo el mundo
    expect(offlineQueue.getByMatch).not.toHaveBeenCalledWith('qm-1');
  });

  it('cuenta como pendientes solo las suyas', async () => {
    offlineQueue.getByMatch.mockReturnValue([]);
    offlineQueue.size.mockReturnValue(0);

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(offlineQueue.size).toHaveBeenCalledWith('qm-1', 'user-1');
  });
});

describe('useQuickMatchScoring · borrar lo guardado sin dueño (FE #521)', () => {
  const pendienteHuerfana = (holeNumber, score, participantId = 'user-1') => ({
    matchId: 'qm-1',
    holeNumber,
    participantId,
    scoreData: { score },
  });

  beforeEach(() => {
    vi.clearAllMocks();
    getGolfCourseUseCase.execute.mockResolvedValue({
      holes: [],
      tees: [],
      name: 'Campo',
    });
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);
    submitQuickMatchHoleScoreUseCase.execute.mockResolvedValue({});
    offlineQueue.enqueue.mockReturnValue(true);
  });

  it('borra la entrada con el dueño que tiene, no con el de quien mira', async () => {
    // Una guardada por una versión anterior no tiene dueño. Borrarla a nombre
    // de quien está anotando no la borraría, y el siguiente vaciado
    // preguntaría si quiere recuperar el resultado que él mismo corrigió
    offlineQueue.getByMatch.mockReturnValue([pendienteHuerfana(7, 5)]);

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    offlineQueue.remove.mockClear();

    await act(async () => {
      await result.current.submitScore(7, 'user-1', 4);
    });

    await waitFor(() =>
      expect(offlineQueue.remove).toHaveBeenCalledWith(
        'qm-1',
        7,
        'user-1',
        null,
      ),
    );
  });
});

describe('useQuickMatchScoring · la partida ya no está (FE #551)', () => {
  const pendiente = (matchId, holeNumber, score, participantId = 'user-1') => ({
    matchId,
    holeNumber,
    participantId,
    scoreData: { score },
    userId: 'user-1',
  });

  beforeEach(() => {
    vi.clearAllMocks();
    getGolfCourseUseCase.execute.mockResolvedValue({
      holes: [],
      tees: [],
      name: 'Campo',
    });
    offlineQueue.getByMatch.mockReturnValue([]);
    offlineQueue.deQuien.mockReturnValue([]);
    offlineQueue.size.mockReturnValue(0);
    offlineQueue.remove.mockReturnValue(true);
  });

  // Hubo aquí una limpieza que, ante un 404, apartaba lo guardado con aviso.
  // Se quitó: el 404 de este cliente no distingue «la partida se borró» de un
  // despliegue a medias o de un proxy que contesta por él, y borrar golpes por
  // una respuesta que puede ser transitoria es peor que dejar el aviso del
  // panel de más. Ningún estado del sondeo toca la cola; solo el vaciado, y
  // solo cuando el servidor rechaza ESA anotación
  it.each([404, 403, 500])(
    'un %i del sondeo no toca la cola ni apunta perdidos',
    async (status) => {
      const matchId = `qm-${status}`;
      offlineQueue.deQuien.mockReturnValue([pendiente(matchId, 7, 5)]);
      getQuickMatchUseCase.execute.mockRejectedValue(
        Object.assign(new Error(`HTTP ${status}`), { status }),
      );

      const { unmount } = renderHook(() =>
        useQuickMatchScoring(matchId, 'user-1'),
      );

      await waitFor(() =>
        expect(getQuickMatchUseCase.execute).toHaveBeenCalled(),
      );
      expect(offlineQueue.remove).not.toHaveBeenCalled();
      expect(
        golpesPerdidos
          .pendientes('user-1')
          .filter((a) => a.matchId === matchId),
      ).toEqual([]);
      // Se desmonta: el sondeo sigue vivo si no, y su siguiente vuelta pisa el
      // test de al lado
      unmount();
    },
  );
});

describe('useQuickMatchScoring · cuando el vaciado se para (FE #551)', () => {
  const pendiente = (holeNumber, score, participantId = 'user-1') => ({
    matchId: 'qm-1',
    holeNumber,
    participantId,
    scoreData: { score },
    userId: 'user-1',
  });

  beforeEach(() => {
    vi.clearAllMocks();
    getGolfCourseUseCase.execute.mockResolvedValue({
      holes: [],
      tees: [],
      name: 'Campo',
    });
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);
    offlineQueue.deQuien.mockReturnValue([]);
    offlineQueue.size.mockReturnValue(0);
    offlineQueue.remove.mockReturnValue(true);
    submitQuickMatchHoleScoreUseCase.execute.mockResolvedValue({});
  });

  const montaCon = async (pendientes) => {
    offlineQueue.getByMatch.mockReturnValue(pendientes);
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    return result;
  };

  it('si no se pudo borrar, lo dice en su propio aviso y vuelve a pedir la partida', async () => {
    // El golpe LLEGÓ y sigue en la cola: sin aviso el contador no baja y nadie
    // sabe por qué; sin la foto nueva, la casilla dice «Anotar» y se anota dos
    // veces
    offlineQueue.remove.mockReturnValue(false);

    const result = await montaCon([pendiente(7, 5)]);

    await waitFor(() =>
      expect(result.current.avisoDelVaciado).toBe('no-se-pudo-borrar'),
    );
    // No va en `saveError`: ese lo pisa la siguiente anotación
    expect(result.current.saveError).toBeNull();
    // Y solo se envió una vez: el móvil lleno no se arregla reintentando
    expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledTimes(1);
    // La foto se pidió de nuevo tras el envío
    await waitFor(() =>
      expect(getQuickMatchUseCase.execute).toHaveBeenCalledTimes(2),
    );
  });

  it('el aviso sobrevive a una anotación que sale bien y a una pasada que para por la red', async () => {
    offlineQueue.remove.mockReturnValue(false);
    const result = await montaCon([pendiente(7, 5)]);
    await waitFor(() =>
      expect(result.current.avisoDelVaciado).toBe('no-se-pudo-borrar'),
    );

    // Una anotación que llega limpia el error de guardado, no este aviso: el
    // disco sigue sin admitir escrituras
    await act(async () => {
      await result.current.submitScore(8, 'user-1', 4);
    });
    expect(result.current.saveError).toBeNull();
    expect(result.current.avisoDelVaciado).toBe('no-se-pudo-borrar');

    // Una pasada que para por la red no ha tocado el disco: no sabe nada nuevo
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(
      Object.assign(new Error('HTTP 503'), { status: 503 }),
    );
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.avisoDelVaciado).toBe('no-se-pudo-borrar');

    // Una que termina sin pararse sí lo retira
    offlineQueue.remove.mockReturnValue(true);
    submitQuickMatchHoleScoreUseCase.execute.mockResolvedValue({});
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.avisoDelVaciado).toBeNull();
  });

  it('si no puede borrar lo que ya está igual en el servidor, avisa y no manda el resto', async () => {
    // Mandar el resto con un disco que no borra lo enviaría y lo dejaría en
    // la cola, para volver a enviarlo en el siguiente sondeo
    offlineQueue.remove.mockReturnValue(false);
    getQuickMatchUseCase.execute.mockResolvedValue({
      ...mockQuickMatch,
      holeScores: [
        {
          holeNumber: 7,
          participantId: 'user-1',
          score: 5,
          recordedByParticipantId: 'user-1',
        },
      ],
    });

    const result = await montaCon([pendiente(7, 5), pendiente(9, 4)]);

    await waitFor(() =>
      expect(result.current.avisoDelVaciado).toBe('no-se-pudo-borrar'),
    );
    expect(submitQuickMatchHoleScoreUseCase.execute).not.toHaveBeenCalled();
    // Nada llegó: la foto no se vuelve a pedir
    expect(getQuickMatchUseCase.execute).toHaveBeenCalledTimes(1);
  });

  it('un paro por red o servidor no es un error de guardado: se calla y se espera', async () => {
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(
      Object.assign(new Error('HTTP 503'), { status: 503 }),
    );

    const result = await montaCon([pendiente(7, 5)]);

    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalled(),
    );
    expect(result.current.saveError).toBeNull();
    expect(result.current.avisoDelVaciado).toBeNull();
    // Nada llegó: la foto no se vuelve a pedir
    expect(getQuickMatchUseCase.execute).toHaveBeenCalledTimes(1);
  });

  it('lo que quedó del vaciado de la partida anterior no se pinta en la nueva', async () => {
    // El envío tarda, y en ese rato se cambia de partida: el contador y el
    // aviso de la vieja aterrizaban encima de la nueva
    let dejaPasar;
    submitQuickMatchHoleScoreUseCase.execute.mockImplementation(
      () =>
        new Promise((resolve) => {
          dejaPasar = () => resolve({});
        }),
    );
    offlineQueue.getByMatch.mockReturnValue([pendiente(7, 5)]);
    // Solo la vieja tiene cola: así se ve de cuál salió el contador
    offlineQueue.size.mockImplementation((id) => (id === 'qm-1' ? 9 : 0));
    const { result, rerender } = renderHook(
      ({ id }) => useQuickMatchScoring(id, 'user-1'),
      {
        initialProps: { id: 'qm-1' },
      },
    );
    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalled(),
    );

    // Se cambia de partida con el golpe en vuelo, y entonces responde
    rerender({ id: 'qm-2' });
    await act(async () => {
      dejaPasar();
      await Promise.resolve();
    });

    expect(result.current.pendientes).toBe(0);
  });

  it('no pone a la partida nueva el nombre de la anterior', async () => {
    // Al cambiar de ruta, `quickMatch` todavía es la vieja durante un render
    getQuickMatchUseCase.execute.mockResolvedValue({
      ...mockQuickMatch,
      id: 'qm-1',
      name: 'La vieja',
    });
    const { result, rerender } = renderHook(
      ({ id }) => useQuickMatchScoring(id, 'user-1'),
      {
        initialProps: { id: 'qm-1' },
      },
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(offlineQueue.ponleNombre).toHaveBeenCalledWith('qm-1', {
      matchName: 'La vieja',
    });
    offlineQueue.ponleNombre.mockClear();
    // La nueva no llega nunca: sin cobertura
    getQuickMatchUseCase.execute.mockRejectedValue(
      new TypeError('Failed to fetch'),
    );

    rerender({ id: 'qm-2' });

    await waitFor(() =>
      expect(getQuickMatchUseCase.execute).toHaveBeenCalledWith('qm-2'),
    );
    expect(offlineQueue.ponleNombre).not.toHaveBeenCalledWith(
      'qm-2',
      expect.anything(),
    );
  });
});

describe('useQuickMatchScoring · la partida que ya no existe (FE #557)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getGolfCourseUseCase.execute.mockResolvedValue({
      holes: [],
      tees: [],
      name: 'Campo',
    });
    offlineQueue.getByMatch.mockReturnValue([]);
    offlineQueue.size.mockReturnValue(0);
  });

  it('un 404 la marca, y no borra nada', async () => {
    // Esta pantalla es la ÚNICA que sabe enviar anotaciones de partida rápida:
    // si no carga, lo suyo se queda en la cola para siempre y el panel avisa de
    // golpes que nadie puede mandar
    getQuickMatchUseCase.execute.mockRejectedValue(
      Object.assign(new Error('HTTP 404'), { status: 404 }),
    );

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(offlineQueue.marcaDesaparecida).toHaveBeenCalledWith(
      'qm-1',
      'user-1',
      true,
    );
    // Borrar por un 404 perdería un golpe bueno: eso lo decide el jugador
    expect(offlineQueue.olvidaLasDe).not.toHaveBeenCalled();
    expect(offlineQueue.clear).not.toHaveBeenCalled();
  });

  it.each([
    ['un 503', 503, 'eso no es una negativa sobre la partida'],
    // El 403 dice que la partida EXISTE y no es nuestra —o que ha sido un
    // tropiezo de CSRF—: marcarla ofrecía tirar golpes perfectamente enviables
    ['un 403', 403, 'la partida existe, y esos golpes se pueden enviar'],
  ])('%s no la marca: %s', async (_, estado) => {
    getQuickMatchUseCase.execute.mockRejectedValue(
      Object.assign(new Error(`HTTP ${estado}`), { status: estado }),
    );

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(offlineQueue.marcaDesaparecida).not.toHaveBeenCalledWith(
      'qm-1',
      expect.anything(),
      true,
    );
  });

  it('un 404 que llega tarde no vuelve a marcar la partida ya cargada', async () => {
    // Un portal cautivo responde 404 despacio; mientras, el sondeo siguiente
    // carga bien y quita la marca. Sin la guarda, el rechazo lento la repone y
    // el panel ofrece tirar los golpes de una partida viva
    let fallaTarde;
    getQuickMatchUseCase.execute
      .mockImplementationOnce(
        () =>
          new Promise((_r, reject) => {
            fallaTarde = () =>
              reject(Object.assign(new Error('HTTP 404'), { status: 404 }));
          }),
      )
      .mockResolvedValue(mockQuickMatch);
    const { result, rerender } = renderHook(
      ({ id }) => useQuickMatchScoring(id, 'user-1'),
      {
        initialProps: { id: 'qm-1' },
      },
    );
    // Otra partida entra en pantalla y carga bien
    rerender({ id: 'qm-2' });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      fallaTarde();
      await Promise.resolve();
    });

    expect(offlineQueue.marcaDesaparecida).not.toHaveBeenCalledWith(
      'qm-1',
      expect.anything(),
      true,
    );
  });

  it('un 404 que llega tarde tampoco borra la foto guardada ni pisa el error', async () => {
    // Esa foto es lo que deja seguir anotando sin señal: una petición vieja no
    // puede deshacer lo que hizo la que sí cargó
    let fallaTarde;
    getQuickMatchUseCase.execute
      .mockImplementationOnce(
        () =>
          new Promise((_r, reject) => {
            fallaTarde = () =>
              reject(Object.assign(new Error('HTTP 404'), { status: 404 }));
          }),
      )
      .mockResolvedValue(mockQuickMatch);
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    // Un segundo sondeo del MISMO id adelanta al primero y guarda la foto
    await act(async () => {
      await result.current.refetch();
    });
    await waitFor(() => expect(loQueSeSupo('qm-1')?.partida).toBeTruthy());

    await act(async () => {
      fallaTarde();
      await Promise.resolve();
    });

    expect(loQueSeSupo('qm-1')?.partida).toBeTruthy();
    expect(result.current.loadError).toBeNull();
  });

  it('si vuelve a cargar, la marca se retira: aquel 404 era mentira', async () => {
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(offlineQueue.marcaDesaparecida).toHaveBeenCalledWith(
      'qm-1',
      'user-1',
      false,
    );
  });
});

/**
 * LA TABLA — un guardado que falla no deja salir lo que sustituía (FE #605).
 *
 * El gemelo de competición: si la corrección no se puede guardar, el golpe
 * viejo de ese hoyo sigue en la cola y un vaciado lo manda después.
 *
 *   #   camino                                   | qué pasa con el 4
 *   ----|----------------------------------------|---------------------------------
 *   5   con un vaciado en marcha                 | sale de la cola; se avisa
 *   5b  se vuelve a guardar el MISMO golpe       | se queda: no sustituye nada
 *   5c  el envío del 4 acaba, llegue o no        | el aviso del 5 SIGUE
 *   6   envío directo que llega                  | sale de la cola
 *   6b  y además no se pudo quitar al fallar     | sale al llegar: la hora de lo
 *       |                                        | enviado no es la del 4 (gemelo
 *       |                                        | del 6b de la #604)
 *   7   envío directo que no llega               | sale de la cola; se avisa
 *   8   resolver un desacuerdo, y el reencolado  | SE QUEDA: quitarlo perdería el
 *       falla                                    | golpe que el jugador eligió
 */
describe('useQuickMatchScoring · un guardado que falla no deja salir lo sustituido (FE #605)', () => {
  let cola;
  let reloj;
  let fallaEnHoyo;
  let quitarFalla;

  const mismo = (e, hoyo, quien, userId = null) =>
    e.holeNumber === hoyo &&
    e.participantId === quien &&
    (e.userId ?? null) === (userId ?? null);
  const guardada = (holeNumber, score, timestamp = 1) => ({
    matchId: 'qm-1',
    holeNumber,
    participantId: 'user-1',
    scoreData: { score },
    timestamp,
    userId: 'user-1',
  });

  beforeEach(() => {
    vi.clearAllMocks();
    cola = [];
    reloj = 1000;
    fallaEnHoyo = null;
    quitarFalla = false;
    offlineQueue.getByMatch.mockImplementation(() =>
      cola.map((e) => ({ ...e })),
    );
    offlineQueue.size.mockImplementation(() => cola.length);
    offlineQueue.enqueue.mockImplementation(
      (matchId, holeNumber, scoreData, participantId, userId = null) => {
        if (holeNumber === fallaEnHoyo) return false;
        cola = cola.filter((e) => !mismo(e, holeNumber, participantId, userId));
        cola.push({
          matchId,
          holeNumber,
          participantId,
          scoreData,
          timestamp: reloj++,
          userId,
        });
        return true;
      },
    );
    offlineQueue.remove.mockImplementation(
      (matchId, holeNumber, participantId, userId = null) => {
        if (quitarFalla) {
          quitarFalla = false;
          return false;
        }
        cola = cola.filter((e) => !mismo(e, holeNumber, participantId, userId));
        return true;
      },
    );
    getGolfCourseUseCase.execute.mockResolvedValue({
      holes: [],
      tees: [],
      name: 'Campo',
    });
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);
    submitQuickMatchHoleScoreUseCase.execute.mockResolvedValue({});
    submitQuickMatchProxyHoleScoreUseCase.execute.mockResolvedValue({});
  });

  const monta = async () => {
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    return result;
  };

  it('5 · con un vaciado en marcha: el 4 sale de la cola, no se manda, y se avisa', async () => {
    // El vaciado va por el hoyo 3; el 4 del hoyo 5 espera detrás
    let suelta;
    submitQuickMatchHoleScoreUseCase.execute.mockImplementationOnce(
      () =>
        new Promise((r) => {
          suelta = r;
        }),
    );
    cola = [{ ...guardada(3, 5), timestamp: 1 }, guardada(5, 4, 2)];
    const result = await monta();
    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledTimes(1),
    );
    fallaEnHoyo = 5;

    await act(async () => {
      await result.current.submitScore(5, 'user-1', 5);
    });

    expect(cola.filter((e) => e.holeNumber === 5)).toEqual([]);
    expect(result.current.saveError).toBeTruthy();
    // Y el contador lo dice ya, no en el siguiente sondeo (CodeRabbit, PR #620)
    expect(result.current.pendientes).toBe(cola.length);
    await act(async () => {
      suelta?.({});
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(submitQuickMatchHoleScoreUseCase.execute).not.toHaveBeenCalledWith(
      'qm-1',
      5,
      4,
    );
  });

  it('5b · volver a guardar el MISMO golpe sin sitio no quita el que ya estaba', async () => {
    // No sustituye nada: quitarlo perdería un golpe que el jugador no cambió
    const result = await monta();
    cola = [guardada(5, 4)];
    fallaEnHoyo = 5;
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValueOnce(
      new TypeError('Failed to fetch'),
    );

    await act(async () => {
      await result.current.submitScore(5, 'user-1', 4);
    });

    expect(cola).toEqual([guardada(5, 4)]);
  });

  it.each([
    ['no llega', (r) => r.falla(new TypeError('Failed to fetch'))],
    ['llega', (r) => r.suelta({})],
  ])(
    '5c · el envío del 4 que %s no retira el aviso del 5 que no se pudo guardar',
    async (_, acaba) => {
      const result = await monta();
      let suelta;
      let falla;
      submitQuickMatchHoleScoreUseCase.execute.mockImplementationOnce(
        () =>
          new Promise((res, rej) => {
            suelta = res;
            falla = rej;
          }),
      );
      let primero;
      act(() => {
        primero = result.current.submitScore(5, 'user-1', 4);
      });
      await waitFor(() =>
        expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledTimes(
          1,
        ),
      );
      fallaEnHoyo = 5;

      await act(async () => {
        await result.current.submitScore(5, 'user-1', 5);
      });
      await act(async () => {
        acaba({ suelta, falla });
        await primero;
      });

      expect(result.current.saveError).toBeTruthy();
    },
  );

  it('6 · envío directo que llega: el 4 no se queda en la cola', async () => {
    const result = await monta();
    cola = [guardada(5, 4)];
    fallaEnHoyo = 5;

    await act(async () => {
      await result.current.submitScore(5, 'user-1', 5);
    });

    expect(cola).toEqual([]);
  });

  it('6b · si al fallar no se pudo quitar, sale al llegar el envío', async () => {
    // La hora que se toma para decidir qué está superado no puede ser la del 4:
    // si lo fuera, el 4 pasaría por lo recién enviado y se quedaría
    const result = await monta();
    cola = [guardada(5, 4)];
    fallaEnHoyo = 5;
    quitarFalla = true;

    await act(async () => {
      await result.current.submitScore(5, 'user-1', 5);
    });

    expect(cola).toEqual([]);
  });

  it('7 · envío directo que no llega: el 4 sale de la cola y se avisa', async () => {
    cola = [guardada(5, 4)];
    // Montada con el 4 en la cola, para que el contador parta de 1; sin
    // cobertura en el vaciado de entrada, que si no lo mandaría
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValueOnce(
      new TypeError('Failed to fetch'),
    );
    const result = await monta();
    await waitFor(() => expect(result.current.pendientes).toBe(1));
    fallaEnHoyo = 5;
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(
      new TypeError('Failed to fetch'),
    );

    await act(async () => {
      await result.current.submitScore(5, 'user-1', 5);
    });

    expect(cola).toEqual([]);
    expect(result.current.saveError).toBeTruthy();
    expect(result.current.pendientes).toBe(0);
  });

  it('8 · resolver un desacuerdo con el reencolado fallido deja la entrada: es el golpe elegido', async () => {
    getQuickMatchUseCase.execute.mockResolvedValue({
      ...mockQuickMatch,
      holeScores: [
        {
          holeNumber: 7,
          participantId: 'user-1',
          score: 6,
          recordedByParticipantId: 'user-2',
        },
      ],
    });
    cola = [guardada(7, 5)];
    const result = await monta();
    await waitFor(() => expect(result.current.discrepancias).toHaveLength(1));
    fallaEnHoyo = 7;

    await act(async () => {
      result.current.resuelveDiscrepancia(7, 'user-1', 'mio');
    });

    expect(cola).toEqual([guardada(7, 5)]);
  });
});

/**
 * LA TABLA — una respuesta lenta no se tira solo porque salió otra después (FE #607).
 *
 * Se descarta lo que es más viejo que algo YA aplicado —otra respuesta, cerrar
 * la partida o un golpe que acaba de llegar—, no lo que salió antes de que
 * saliera otra: con mala cobertura cada respuesta llega con otra en camino, y
 * la pantalla no se movía nunca.
 *
 *   #   situación                                    | debe
 *   ----|--------------------------------------------|---------------------------------
 *   1   dos solapadas, la vieja llega antes          | se aplica
 *   2   llega la nueva y luego la vieja              | la vieja se descarta
 *   3   carga buena aplicada y luego un 404 viejo    | se descarta: no marca ni borra
 *   4   terminar o cancelar, y luego un sondeo viejo | se descarta
 *   5   respuesta de la partida anterior            | no se pinta en la nueva
 *   5b  y un golpe de la anterior que llega tarde    | no hace descartar la vista nueva
 *   6   error viejo tras un éxito más nuevo          | se descarta
 *   7   todas lentas y solapadas, una tras otra      | la vista avanza con cada una
 *   8   una sola en vuelo, lenta                     | se aplica
 *   9   vaciado: el primero llega, el segundo no     | el primero sigue viéndose
 *   10  envío directo que llega, vista en camino     | se ve el golpe enviado
 *   11  y luego llega un sondeo que salió antes      | no deshace el golpe
 *   11b lo mismo con un golpe del vaciado            | no deshace el golpe
 *   12  al abrir, un golpe del vaciado llega antes   | la espera se quita igual: la
 *       que el campo                                 | partida ya estaba pintada
 *   12b y si mientras llega el campo se cambia de    | la nueva sigue esperando
 *       partida                                      |
 *   13  terminar la anterior contesta con la nueva   | la nueva carga, y no se pinta
 *       ya en pantalla                               | la anterior encima (CodeRabbit)
 *   13b lo mismo con cancelar                        | igual
 */
describe('useQuickMatchScoring · una respuesta lenta no se tira por salir otra después (FE #607)', () => {
  let cola;
  let reloj;

  const mismo = (e, hoyo, quien, userId = null) =>
    e.holeNumber === hoyo &&
    e.participantId === quien &&
    (e.userId ?? null) === (userId ?? null);
  const guardada = (holeNumber, score, timestamp) => ({
    matchId: 'qm-1',
    holeNumber,
    participantId: 'user-1',
    scoreData: { score },
    timestamp,
    userId: 'user-1',
  });
  const hoyo = (holeNumber, score) => ({
    holeNumber,
    participantId: 'user-1',
    score,
    recordedByParticipantId: 'user-1',
  });
  const conHoyos = (holeScores, extra = {}) => ({
    ...mockQuickMatch,
    holeScores,
    ...extra,
  });
  const enVuelo = () => {
    let suelta;
    let falla;
    const promesa = new Promise((res, rej) => {
      suelta = res;
      falla = rej;
    });
    return { promesa, suelta: (v) => suelta(v), falla: (e) => falla(e) };
  };
  const visible = (result, holeNumber) =>
    result.current.holeScoresVisibles.find(
      (hs) => hs.holeNumber === holeNumber && hs.participantId === 'user-1',
    );

  beforeEach(() => {
    vi.clearAllMocks();
    cola = [];
    reloj = 1000;
    offlineQueue.getByMatch.mockImplementation(() =>
      cola.map((e) => ({ ...e })),
    );
    offlineQueue.size.mockImplementation(() => cola.length);
    offlineQueue.enqueue.mockImplementation(
      (matchId, holeNumber, scoreData, participantId, userId = null) => {
        cola = cola.filter((e) => !mismo(e, holeNumber, participantId, userId));
        cola.push({
          matchId,
          holeNumber,
          participantId,
          scoreData,
          timestamp: reloj++,
          userId,
        });
        return true;
      },
    );
    offlineQueue.remove.mockImplementation(
      (matchId, holeNumber, participantId, userId = null) => {
        cola = cola.filter((e) => !mismo(e, holeNumber, participantId, userId));
        return true;
      },
    );
    getGolfCourseUseCase.execute.mockResolvedValue({
      holes: [],
      tees: [],
      name: 'Campo',
    });
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);
    submitQuickMatchHoleScoreUseCase.execute.mockResolvedValue({});
    submitQuickMatchProxyHoleScoreUseCase.execute.mockResolvedValue({});
  });

  const monta = async () => {
    const app = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(app.result.current.isLoading).toBe(false));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    return app;
  };

  // Deja salir una petición de la partida que se queda en vuelo
  const sale = (app) => {
    const peticion = enVuelo();
    getQuickMatchUseCase.execute.mockReturnValueOnce(peticion.promesa);
    let pedida;
    act(() => {
      pedida = app.result.current.refetch();
    });
    return { ...peticion, pedida: () => pedida };
  };

  it('1 · dos solapadas y la vieja llega antes: se aplica', async () => {
    const app = await monta();
    const vieja = sale(app);
    sale(app);

    await act(async () => {
      vieja.suelta(conHoyos([hoyo(2, 3)]));
      await vieja.pedida();
    });

    expect(app.result.current.quickMatch.holeScores).toEqual([hoyo(2, 3)]);
  });

  it('2 · llega la nueva y luego la vieja: la vieja se descarta', async () => {
    const app = await monta();
    const vieja = sale(app);
    const nueva = sale(app);
    await act(async () => {
      nueva.suelta(conHoyos([hoyo(2, 4)]));
      await nueva.pedida();
    });

    await act(async () => {
      vieja.suelta(conHoyos([]));
      await vieja.pedida();
    });

    expect(app.result.current.quickMatch.holeScores).toEqual([hoyo(2, 4)]);
  });

  it('3 · un 404 de una petición anterior a una carga buena ya aplicada no marca ni borra', async () => {
    const app = await monta();
    const vieja = sale(app);
    const nueva = sale(app);
    await act(async () => {
      nueva.suelta(mockQuickMatch);
      await nueva.pedida();
    });
    offlineQueue.marcaDesaparecida.mockClear();

    await act(async () => {
      vieja.falla(Object.assign(new Error('HTTP 404'), { status: 404 }));
      await vieja.pedida();
    });

    expect(offlineQueue.marcaDesaparecida).not.toHaveBeenCalledWith(
      'qm-1',
      expect.anything(),
      true,
    );
    expect(loQueSeSupo('qm-1')?.partida).toBeTruthy();
    expect(app.result.current.loadError).toBeNull();
  });

  // La partida que se pide después del cierre se queda en camino: si llegara,
  // ella misma haría descartar el sondeo viejo y taparía que el cierre no marca
  it.each([
    [
      'terminar',
      'completeMatch',
      completeQuickMatchUseCase,
      { status: 'COMPLETED', isCompleted: true },
      'isCompleted',
    ],
    [
      'cancelar',
      'cancelMatch',
      cancelQuickMatchUseCase,
      { status: 'CANCELLED', isCancelled: true },
      'isCancelled',
    ],
  ])(
    '4 · %s aplicado en local y luego un sondeo que salió antes: se descarta',
    async (_, accion, casoDeUso, cierre, marca) => {
      const app = await monta();
      const vieja = sale(app);
      casoDeUso.execute.mockResolvedValue({
        ...mockQuickMatch,
        ...cierre,
        isInProgress: false,
      });
      getQuickMatchUseCase.execute.mockReturnValueOnce(new Promise(() => {}));
      act(() => {
        app.result.current[accion]();
      });
      await waitFor(() =>
        expect(app.result.current.quickMatch[marca]).toBe(true),
      );

      await act(async () => {
        vieja.suelta(mockQuickMatch);
        await vieja.pedida();
      });

      expect(app.result.current.quickMatch[marca]).toBe(true);
    },
  );

  it('5 · la respuesta de la partida anterior no se pinta en la nueva', async () => {
    const vieja = enVuelo();
    const nueva = enVuelo();
    getQuickMatchUseCase.execute.mockImplementation((id) =>
      id === 'qm-1' ? vieja.promesa : nueva.promesa,
    );
    const app = renderHook(({ id }) => useQuickMatchScoring(id, 'user-1'), {
      initialProps: { id: 'qm-1' },
    });
    app.rerender({ id: 'qm-2' });

    await act(async () => {
      vieja.suelta(mockQuickMatch);
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(app.result.current.quickMatch).toBeNull();
    expect(app.result.current.isLoading).toBe(true);

    await act(async () => {
      nueva.suelta({ ...mockQuickMatch, id: 'qm-2' });
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(app.result.current.quickMatch.id).toBe('qm-2');
  });

  it('5b · un golpe de la partida anterior que llega tarde no hace descartar la vista de la nueva', async () => {
    cola = [guardada(3, 4, 1)];
    const envio = enVuelo();
    submitQuickMatchHoleScoreUseCase.execute.mockReturnValueOnce(envio.promesa);
    const app = renderHook(({ id }) => useQuickMatchScoring(id, 'user-1'), {
      initialProps: { id: 'qm-1' },
    });
    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalled(),
    );
    const nueva = enVuelo();
    getQuickMatchUseCase.execute.mockReturnValue(nueva.promesa);
    app.rerender({ id: 'qm-2' });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    await act(async () => {
      envio.suelta(hoyo(3, 4));
      await new Promise((r) => setTimeout(r, 20));
    });
    await act(async () => {
      nueva.suelta({ ...mockQuickMatch, id: 'qm-2' });
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(app.result.current.quickMatch?.id).toBe('qm-2');
    expect(app.result.current.quickMatch.holeScores).toEqual([]);
  });

  it('6 · un error viejo tras un éxito más nuevo se descarta', async () => {
    const app = await monta();
    const vieja = sale(app);
    const nueva = sale(app);
    await act(async () => {
      nueva.suelta(conHoyos([hoyo(2, 4)]));
      await nueva.pedida();
    });

    await act(async () => {
      vieja.falla(Object.assign(new Error('HTTP 503'), { status: 503 }));
      await vieja.pedida();
    });

    expect(app.result.current.loadError).toBeNull();
    expect(app.result.current.pintadoDeMemoria).toBe(false);
  });

  it('7 · todas lentas y solapadas: la vista avanza con cada una que llega', async () => {
    const app = await monta();
    const primera = sale(app);
    const segunda = sale(app);

    await act(async () => {
      primera.suelta(conHoyos([hoyo(1, 4)]));
      await primera.pedida();
    });
    expect(app.result.current.quickMatch.holeScores).toEqual([hoyo(1, 4)]);

    const tercera = sale(app);
    await act(async () => {
      segunda.suelta(conHoyos([hoyo(1, 4), hoyo(2, 5)]));
      await segunda.pedida();
    });
    expect(app.result.current.quickMatch.holeScores).toEqual([
      hoyo(1, 4),
      hoyo(2, 5),
    ]);

    sale(app);
    await act(async () => {
      tercera.suelta(conHoyos([hoyo(1, 4), hoyo(2, 5), hoyo(3, 3)]));
      await tercera.pedida();
    });
    expect(app.result.current.quickMatch.holeScores).toEqual([
      hoyo(1, 4),
      hoyo(2, 5),
      hoyo(3, 3),
    ]);
  });

  it('8 · una sola en vuelo, lenta: se aplica', async () => {
    const app = await monta();
    const unica = sale(app);

    await act(async () => {
      unica.suelta(conHoyos([hoyo(5, 6)]));
      await unica.pedida();
    });

    expect(app.result.current.quickMatch.holeScores).toEqual([hoyo(5, 6)]);
  });

  it('9 · en un vaciado, el golpe que ya llegó se ve aunque la pasada siga', async () => {
    cola = [guardada(3, 4, 1), guardada(4, 5, 2)];
    submitQuickMatchHoleScoreUseCase.execute
      .mockResolvedValueOnce(hoyo(3, 4))
      .mockReturnValueOnce(new Promise(() => {}));
    const app = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    // El 3 ya llegó y salió de la cola; el 4 sigue en camino
    await waitFor(() => expect(cola.map((e) => e.holeNumber)).toEqual([4]));
    app.rerender();

    expect(visible(app.result, 3)).toEqual(
      expect.objectContaining({ score: 4 }),
    );
  });

  it('10 · envío directo que llega con la vista en camino: se ve el golpe enviado', async () => {
    getQuickMatchUseCase.execute.mockResolvedValue(conHoyos([hoyo(3, 5)]));
    const app = await monta();
    submitQuickMatchHoleScoreUseCase.execute.mockResolvedValueOnce(hoyo(3, 4));
    getQuickMatchUseCase.execute.mockReturnValueOnce(new Promise(() => {}));

    act(() => {
      app.result.current.submitScore(3, 'user-1', 4);
    });
    await waitFor(() =>
      expect(getQuickMatchUseCase.execute).toHaveBeenCalledTimes(2),
    );
    expect(cola).toEqual([]);
    app.rerender();

    expect(visible(app.result, 3)).toEqual(
      expect.objectContaining({ score: 4 }),
    );
  });

  it('11 · y un sondeo que salió antes del envío no deshace el golpe', async () => {
    getQuickMatchUseCase.execute.mockResolvedValue(conHoyos([hoyo(3, 5)]));
    const app = await monta();
    const vieja = sale(app);
    submitQuickMatchHoleScoreUseCase.execute.mockResolvedValueOnce(hoyo(3, 4));
    getQuickMatchUseCase.execute.mockReturnValueOnce(new Promise(() => {}));
    act(() => {
      app.result.current.submitScore(3, 'user-1', 4);
    });
    await waitFor(() =>
      expect(getQuickMatchUseCase.execute).toHaveBeenCalledTimes(3),
    );

    await act(async () => {
      vieja.suelta(conHoyos([hoyo(3, 5)]));
      await vieja.pedida();
    });

    expect(visible(app.result, 3)).toEqual(
      expect.objectContaining({ score: 4 }),
    );
  });

  it('11b · ni uno que salió antes de que llegara un golpe del vaciado', async () => {
    const app = await monta();
    const vieja = sale(app);
    cola = [guardada(3, 4, 1), guardada(4, 5, 2)];
    submitQuickMatchHoleScoreUseCase.execute
      .mockResolvedValueOnce(hoyo(3, 4))
      .mockReturnValueOnce(new Promise(() => {}));
    getQuickMatchUseCase.execute.mockResolvedValueOnce(mockQuickMatch);
    // Otra petición que llega bien dispara el vaciado
    await act(async () => {
      await app.result.current.refetch();
    });
    await waitFor(() => expect(cola.map((e) => e.holeNumber)).toEqual([4]));

    await act(async () => {
      vieja.suelta(conHoyos([]));
      await vieja.pedida();
    });
    app.rerender();

    expect(visible(app.result, 3)).toEqual(
      expect.objectContaining({ score: 4 }),
    );
  });

  it('12 · al abrir, un golpe del vaciado que llega antes que el campo no deja la espera puesta', async () => {
    // La primera carga pinta la partida, lanza el vaciado sin esperarlo y
    // espera al campo: si el golpe llega en ese rato cuenta como lo último
    // aplicado, y la carga que ya pintó no puede quedar por vieja
    cola = [guardada(3, 4, 1), guardada(4, 5, 2)];
    const campo = enVuelo();
    getGolfCourseUseCase.execute.mockReturnValueOnce(campo.promesa);
    submitQuickMatchHoleScoreUseCase.execute
      .mockResolvedValueOnce(hoyo(3, 4))
      .mockReturnValueOnce(new Promise(() => {}));
    const app = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(cola.map((e) => e.holeNumber)).toEqual([4]));

    await act(async () => {
      campo.suelta({ holes: [], tees: [], name: 'Campo' });
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(app.result.current.isLoading).toBe(false);
  });

  it('12b · pero si mientras llega el campo se cambia de partida, la nueva sigue esperando', async () => {
    const campo = enVuelo();
    getGolfCourseUseCase.execute.mockReturnValueOnce(campo.promesa);
    getQuickMatchUseCase.execute.mockImplementation((id) =>
      id === 'qm-1' ? Promise.resolve(mockQuickMatch) : new Promise(() => {}),
    );
    const app = renderHook(({ id }) => useQuickMatchScoring(id, 'user-1'), {
      initialProps: { id: 'qm-1' },
    });
    await waitFor(() =>
      expect(getGolfCourseUseCase.execute).toHaveBeenCalled(),
    );
    app.rerender({ id: 'qm-2' });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    await act(async () => {
      campo.suelta({ holes: [], tees: [], name: 'Campo' });
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(app.result.current.isLoading).toBe(true);
  });

  // La ruta no lleva `key`: el diálogo de cerrar la partida puede contestar con
  // otra ya en pantalla, cuya vista está a `null` y su carga en camino
  it.each([
    [
      '13',
      'terminar',
      'completeMatch',
      completeQuickMatchUseCase,
      { status: 'COMPLETED', isCompleted: true },
    ],
    [
      '13b',
      'cancelar',
      'cancelMatch',
      cancelQuickMatchUseCase,
      { status: 'CANCELLED', isCancelled: true },
    ],
  ])(
    '%s · %s la anterior que contesta con la nueva en pantalla no la deja esperando ni se pinta encima',
    async (_, __, accion, casoDeUso, cierre) => {
      const cierra = enVuelo();
      casoDeUso.execute.mockReturnValueOnce(cierra.promesa);
      const nueva = enVuelo();
      getQuickMatchUseCase.execute.mockImplementation((id) =>
        id === 'qm-1' ? Promise.resolve(mockQuickMatch) : nueva.promesa,
      );
      const app = renderHook(({ id }) => useQuickMatchScoring(id, 'user-1'), {
        initialProps: { id: 'qm-1' },
      });
      await waitFor(() => expect(app.result.current.isLoading).toBe(false));
      let resultado;
      act(() => {
        resultado = app.result.current[accion]();
      });
      app.rerender({ id: 'qm-2' });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });

      await act(async () => {
        cierra.suelta({ ...mockQuickMatch, ...cierre, isInProgress: false });
        await resultado;
      });
      expect(app.result.current.quickMatch).toBeNull();

      await act(async () => {
        nueva.suelta({ ...mockQuickMatch, id: 'qm-2' });
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(app.result.current.isLoading).toBe(false);
      expect(app.result.current.quickMatch).toEqual(
        expect.objectContaining({ id: 'qm-2', status: 'IN_PROGRESS' }),
      );
    },
  );
});

describe('useQuickMatchScoring · lo que llega tarde no atrasa la copia sin conexión (CodeRabbit, FE #1108)', () => {
  const conGolpeEnEl1 = {
    ...mockQuickMatch,
    holeScores: [{ holeNumber: 1, participantId: 'user-1', strokes: 4 }],
  };
  const campo = {
    holes: [{ holeNumber: 1, par: 4 }],
    tees: [],
    name: 'El campo',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    olvidaTodo();
    getQuickMatchUseCase.execute.mockReset();
    getGolfCourseUseCase.execute.mockReset();
  });

  it.each([
    ['llega', (r) => r.llega(campo)],
    ['falla', (r) => r.falla(new TypeError('Failed to fetch'))],
  ])(
    'Q1: el campo %s después de una partida más nueva y la copia guarda la más nueva',
    async (_como, suelta) => {
      const campoEnVuelo = {};
      getGolfCourseUseCase.execute.mockImplementation(
        () =>
          new Promise((llega, falla) =>
            Object.assign(campoEnVuelo, { llega, falla }),
          ),
      );
      getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);

      const { result } = renderHook(() =>
        useQuickMatchScoring('qm-1', 'user-1'),
      );
      await waitFor(() =>
        expect(getGolfCourseUseCase.execute).toHaveBeenCalled(),
      );

      // Mientras el campo sigue en camino, un sondeo trae la partida con un golpe más
      getQuickMatchUseCase.execute.mockResolvedValue(conGolpeEnEl1);
      await act(async () => {
        await result.current.refetch();
      });
      expect(result.current.quickMatch.holeScores).toHaveLength(1);

      await act(async () => {
        suelta(campoEnVuelo);
      });

      expect(loQueSeSupo('qm-1')?.partida?.holeScores).toHaveLength(1);
    },
  );

  it('Q3: el campo que llega después de un 404 aceptado no vuelve a guardar la partida', async () => {
    const campoEnVuelo = {};
    getGolfCourseUseCase.execute.mockImplementation(
      () => new Promise((llega) => Object.assign(campoEnVuelo, { llega })),
    );
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() =>
      expect(getGolfCourseUseCase.execute).toHaveBeenCalled(),
    );

    getQuickMatchUseCase.execute.mockRejectedValueOnce(rechazoF(404));
    await act(async () => {
      await result.current.refetch();
    });
    expect(loQueSeSupo('qm-1')).toBeNull();

    await act(async () => {
      campoEnVuelo.llega(campo);
    });

    expect(loQueSeSupo('qm-1')).toBeNull();
  });

  it('Q2: un sondeo viejo que llega después de un 404 aceptado no resucita la partida', async () => {
    let sueltaElViejo;
    getGolfCourseUseCase.execute.mockResolvedValue(campo);
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);

    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await waitFor(() => expect(loQueSeSupo('qm-1')).not.toBeNull());

    // Sale un sondeo que se queda en vuelo; sale otro y el servidor dice 404
    getQuickMatchUseCase.execute.mockImplementationOnce(
      () =>
        new Promise((llega) => {
          sueltaElViejo = () => llega(mockQuickMatch);
        }),
    );
    await act(async () => {
      result.current.refetch();
    });
    getQuickMatchUseCase.execute.mockRejectedValueOnce(rechazoF(404));
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.loadError?.status).toBe(404);
    expect(loQueSeSupo('qm-1')).toBeNull();

    // Y ahora contesta el viejo, con la partida de antes del 404
    await act(async () => {
      sueltaElViejo();
    });

    expect(result.current.loadError?.status).toBe(404);
    expect(loQueSeSupo('qm-1')).toBeNull();
    expect(offlineQueue.marcaDesaparecida).not.toHaveBeenLastCalledWith(
      'qm-1',
      'user-1',
      false,
    );
  });
});

// T6: lo que el reinicio al cambiar de partida y la carga con sondeo hacen hoy
// (sus disables se quedan con motivo): que la siguiente tanda no lo rompa
describe('useQuickMatchScoring · cambiar de partida y cada cuánto se pregunta (T6)', () => {
  const enVuelo = () => {
    let suelta;
    let falla;
    const promesa = new Promise((res, rej) => {
      suelta = res;
      falla = rej;
    });
    return { promesa, suelta: (v) => suelta(v), falla: (e) => falla(e) };
  };
  const esperaUnPoco = () =>
    act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
  const campo = (name, n) => ({
    id: `c-${name}`,
    name,
    holes: Array.from({ length: n }, (_, i) => ({ holeNumber: i + 1, par: 4 })),
    tees: [],
  });

  beforeEach(() => {
    const guardado = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k) => (guardado.has(k) ? guardado.get(k) : null),
      setItem: (k, v) => guardado.set(k, String(v)),
      removeItem: (k) => guardado.delete(k),
    });
    vi.clearAllMocks();
    olvidaTodo();
    offlineQueue.getByMatch.mockReturnValue([]);
    offlineQueue.size.mockImplementation((id) => (id === 'qm-2' ? 3 : 0));
    getGolfCourseUseCase.execute.mockResolvedValue(campo('Campo Uno', 9));
    getQuickMatchUseCase.execute.mockResolvedValue(mockQuickMatch);
  });

  it('T6-7 · de qm-1 a qm-2 sin red, con copia de qm-2: se pinta la de qm-2 en ámbar y nada de qm-1', async () => {
    const app = renderHook(({ id }) => useQuickMatchScoring(id, 'user-1'), {
      initialProps: { id: 'qm-1' },
    });
    await waitFor(() =>
      expect(app.result.current.courseName).toBe('Campo Uno'),
    );
    expect(app.result.current.pendientes).toBe(0);

    recuerda('qm-2', {
      partida: { ...mockQuickMatch, id: 'qm-2' },
      campo: campo('Campo Dos', 2),
    });
    getQuickMatchUseCase.execute.mockRejectedValue(
      new TypeError('Failed to fetch'),
    );
    app.rerender({ id: 'qm-2' });
    await waitFor(() => expect(app.result.current.isLoading).toBe(false));

    expect(app.result.current.quickMatch.id).toBe('qm-2');
    expect(app.result.current.pintadoDeMemoria).toBe(true);
    expect(app.result.current.courseName).toBe('Campo Dos');
    expect(app.result.current.holes).toHaveLength(2);
    expect(app.result.current.perdidos).toEqual([]);
    expect(app.result.current.pendientes).toBe(3);
  });

  it('T6-8 · lo de qm-1 que llega tarde, tras pasar a qm-2 y fallar esta sin copia, no se pinta', async () => {
    const vieja = enVuelo();
    getQuickMatchUseCase.execute.mockImplementation((id) =>
      id === 'qm-1'
        ? vieja.promesa
        : Promise.reject(new TypeError('Failed to fetch')),
    );
    const app = renderHook(({ id }) => useQuickMatchScoring(id, 'user-1'), {
      initialProps: { id: 'qm-1' },
    });

    app.rerender({ id: 'qm-2' });
    await waitFor(() => expect(app.result.current.isLoading).toBe(false));
    await act(async () => {
      vieja.suelta(mockQuickMatch);
    });
    await esperaUnPoco();

    expect(app.result.current.quickMatch).toBeNull();
    expect(app.result.current.holes).toEqual([]);
    expect(app.result.current.courseName).toBeNull();
    expect(app.result.current.isLoading).toBe(false);
    expect(app.result.current.loadError).toBeTruthy();
  });

  it('T6-9 · cargada, a los 59 s no pregunta y a los 60 s sí, una vez; la red y volver a la app, en el acto', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      // Sin `waitFor`: sondea con un setInterval, que aquí es de mentira
      const app = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
      await esperaUnPoco();
      await esperaUnPoco();
      expect(app.result.current.isLoading).toBe(false);
      getQuickMatchUseCase.execute.mockClear();

      await act(async () => {
        vi.advanceTimersByTime(59000);
      });
      expect(getQuickMatchUseCase.execute).not.toHaveBeenCalled();
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
      expect(getQuickMatchUseCase.execute).toHaveBeenCalledTimes(1);

      await act(async () => {
        globalThis.dispatchEvent(new globalThis.Event('online'));
      });
      expect(getQuickMatchUseCase.execute).toHaveBeenCalledTimes(2);
      Object.defineProperty(globalThis.document, 'visibilityState', {
        value: 'visible',
        configurable: true,
      });
      await act(async () => {
        globalThis.document.dispatchEvent(
          new globalThis.Event('visibilitychange'),
        );
      });
      expect(getQuickMatchUseCase.execute).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });
});

// Un hueco que cambia de manos con golpes sin enviar (API #164): la cola manda
// la hora a la que se anotó cada uno, y el servidor decide si entra
describe('useQuickMatchScoring · la cola cuando un hueco cambia de manos', () => {
  const ANOTADO = Date.parse('2026-12-12T09:30:00Z');
  const conCodigo = (status, errorCode) =>
    Object.assign(new Error(`HTTP ${status}`), { status, errorCode });

  // Ana (user-1) anotaba a Dani, un hueco (slot-dani). Dani lo ocupó antes de
  // que volviera la cobertura: ahora es user-3, con otro id
  const conDaniDentro = {
    ...mockQuickMatch,
    participants: [
      mockQuickMatch.participants[0],
      {
        participantId: 'user-3',
        userId: 'user-3',
        name: 'Dani',
        handicap: null,
        team: null,
        isGuest: false,
        claimed: true,
      },
    ],
    scorerIds: ['user-1', 'user-3'],
    scoringAssignments: [
      {
        scorerParticipantId: 'user-1',
        scorerName: 'Ana',
        coveredParticipantIds: ['user-1'],
      },
      {
        scorerParticipantId: 'user-3',
        scorerName: 'Dani',
        coveredParticipantIds: ['user-3'],
      },
    ],
  };

  const guardado = (holeNumber, score, participantId, conHora = true) => ({
    matchId: 'qm-1',
    holeNumber,
    participantId,
    scoreData: { score },
    userId: 'user-1',
    timestamp: ANOTADO,
    ...(conHora ? { anotadoEn: ANOTADO } : {}),
  });

  let cola;
  beforeEach(() => {
    vi.clearAllMocks();
    getGolfCourseUseCase.execute.mockResolvedValue({
      holes: [],
      tees: [],
      name: 'Campo',
    });
    submitQuickMatchHoleScoreUseCase.execute.mockResolvedValue({});
    submitQuickMatchProxyHoleScoreUseCase.execute.mockResolvedValue({});
    offlineQueue.getByMatch.mockImplementation(() => cola);
    offlineQueue.remove.mockImplementation(
      (matchId, holeNumber, participantId) => {
        cola = cola.filter(
          (e) =>
            !(e.holeNumber === holeNumber && e.participantId === participantId),
        );
        return true;
      },
    );
    offlineQueue.size.mockImplementation(() => cola.length);
  });

  const montaCon = async (pendientes, partida = conDaniDentro) => {
    cola = pendientes;
    getQuickMatchUseCase.execute.mockResolvedValue(partida);
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    return result;
  };

  it('Q1: lo anotado al hueco sale por delegación al id viejo, con su hora en UTC', async () => {
    await montaCon([guardado(3, 5, 'slot-dani')]);

    await waitFor(() =>
      expect(
        submitQuickMatchProxyHoleScoreUseCase.execute,
      ).toHaveBeenCalledWith('qm-1', 'slot-dani', 3, 5, {
        annotatedAt: '2026-12-12T09:30:00.000Z',
      }),
    );
    await waitFor(() => expect(cola).toEqual([]));
  });

  it('Q2: lo propio también lleva su hora', async () => {
    await montaCon([guardado(3, 4, 'user-1')]);

    await waitFor(() =>
      expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledWith(
        'qm-1',
        3,
        4,
        { annotatedAt: '2026-12-12T09:30:00.000Z' },
      ),
    );
  });

  it('Q3: lo guardado por la versión anterior, sin hora, sale como siempre', async () => {
    await montaCon([guardado(3, 5, 'slot-dani', false)]);

    await waitFor(() =>
      expect(submitQuickMatchProxyHoleScoreUseCase.execute).toHaveBeenCalled(),
    );
    expect(submitQuickMatchProxyHoleScoreUseCase.execute.mock.calls[0]).toEqual(
      ['qm-1', 'slot-dani', 3, 5, { annotatedAt: null }],
    );
  });

  it('Q4: 200 con otro golpe (el hoyo ya lo tenía): sale de la cola y se pinta el que había', async () => {
    submitQuickMatchProxyHoleScoreUseCase.execute.mockResolvedValue({
      holeNumber: 3,
      participantId: 'user-3',
      score: 6,
      recordedByParticipantId: 'user-3',
    });
    const elQueHabia = {
      holeNumber: 3,
      participantId: 'user-3',
      score: 6,
      recordedByParticipantId: 'user-3',
    };
    // La partida que se pide tras el envío trae el golpe que había
    getQuickMatchUseCase.execute
      .mockResolvedValueOnce(conDaniDentro)
      .mockResolvedValue({ ...conDaniDentro, holeScores: [elQueHabia] });
    cola = [guardado(3, 5, 'slot-dani')];
    const { result } = renderHook(() => useQuickMatchScoring('qm-1', 'user-1'));

    await waitFor(() => expect(cola).toEqual([]));
    await waitFor(() =>
      expect(result.current.quickMatch?.holeScores).toEqual([elQueHabia]),
    );
    // Y lo enviado (el 5) no se pinta encima: ya no está guardado
    expect(result.current.holeScoresVisibles).toEqual([elQueHabia]);
    expect(result.current.perdidos).toEqual([]);
    expect(result.current.saveError).toBeNull();
    // Aviso suave (Agustín, 12 dic): el hoyo de Dani ya estaba anotado. Con el
    // id de quien lo tiene ahora y el del hueco, para poder nombrarle
    expect(result.current.yaAnotados).toEqual([
      { holeNumber: 3, participantIds: ['user-3', 'slot-dani'] },
    ]);
  });

  it('Q5: 409 HOLE_ALREADY_SCORED: sale de la cola sin reintentar y sin aviso de golpe perdido', async () => {
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(
      conCodigo(409, 'HOLE_ALREADY_SCORED'),
    );
    const result = await montaCon([guardado(3, 4, 'user-1')]);

    await waitFor(() => expect(cola).toEqual([]));
    expect(result.current.perdidos).toEqual([]);
    expect(result.current.saveError).toBeNull();
    expect(golpesPerdidos.pendientes('user-1')).toEqual([]);
    expect(result.current.yaAnotados).toEqual([
      { holeNumber: 3, participantIds: ['user-1'] },
    ]);
    // Se pide la partida otra vez para pintar el golpe que ya había
    await waitFor(() =>
      expect(getQuickMatchUseCase.execute.mock.calls.length).toBeGreaterThan(1),
    );
  });

  it('Q6: otro 409 sigue siendo un golpe perdido, con su aviso', async () => {
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(
      conCodigo(409, 'QUICK_MATCH_NOT_IN_PROGRESS'),
    );
    const result = await montaCon([guardado(3, 4, 'user-1')]);

    await waitFor(() =>
      expect(result.current.perdidos).toContainEqual(
        expect.objectContaining({ holeNumber: 3 }),
      ),
    );
  });

  it('Q7: anotar en directo y recibir HOLE_ALREADY_SCORED no es un error', async () => {
    cola = [];
    offlineQueue.enqueue.mockImplementation(
      (matchId, holeNumber, scoreData, participantId, userId) => {
        cola = [
          ...cola.filter(
            (e) =>
              !(
                e.holeNumber === holeNumber && e.participantId === participantId
              ),
          ),
          {
            matchId,
            holeNumber,
            participantId,
            scoreData,
            userId,
            timestamp: ANOTADO,
            anotadoEn: ANOTADO,
          },
        ];
        return true;
      },
    );
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValue(
      conCodigo(409, 'HOLE_ALREADY_SCORED'),
    );
    const result = await montaCon([]);

    await act(async () => {
      await result.current.submitScore(3, 'user-1', 4);
    });

    expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledWith(
      'qm-1',
      3,
      4,
      { annotatedAt: '2026-12-12T09:30:00.000Z' },
    );
    expect(cola).toEqual([]);
    expect(result.current.saveError).toBeNull();
    expect(result.current.perdidos).toEqual([]);
    expect(result.current.yaAnotados).toEqual([
      { holeNumber: 3, participantIds: ['user-1'] },
    ]);

    // Visto el aviso, se olvida lo mostrado
    act(() => result.current.olvidaLosYaAnotados(result.current.yaAnotados));
    expect(result.current.yaAnotados).toEqual([]);
  });

  it('Q9: varios en el mismo vaciado salen juntos, para un solo aviso', async () => {
    submitQuickMatchProxyHoleScoreUseCase.execute.mockImplementation(
      async (_q, _p, holeNumber) => ({
        holeNumber,
        participantId: 'user-3',
        score: 9,
        recordedByParticipantId: 'user-3',
      }),
    );
    const result = await montaCon([
      guardado(3, 5, 'slot-dani'),
      guardado(4, 6, 'slot-dani'),
    ]);

    await waitFor(() => expect(cola).toEqual([]));
    expect(result.current.yaAnotados).toEqual([
      { holeNumber: 3, participantIds: ['user-3', 'slot-dani'] },
      { holeNumber: 4, participantIds: ['user-3', 'slot-dani'] },
    ]);

    // Olvidar quita solo lo que se mostró: lo que llegue después se queda
    const mostrado = result.current.yaAnotados[0];
    act(() => result.current.olvidaLosYaAnotados([mostrado]));
    expect(result.current.yaAnotados).toEqual([
      { holeNumber: 4, participantIds: ['user-3', 'slot-dani'] },
    ]);
  });

  it('Q11: si se cambia de partida con el envío en vuelo, nada cae en la nueva', async () => {
    cola = [];
    offlineQueue.enqueue.mockImplementation(
      (matchId, holeNumber, scoreData, participantId, userId) => {
        cola = [
          {
            matchId,
            holeNumber,
            participantId,
            scoreData,
            userId,
            timestamp: ANOTADO,
            anotadoEn: ANOTADO,
          },
        ];
        return true;
      },
    );
    // La vieja tiene 9 pendientes en el móvil; la nueva, ninguno
    offlineQueue.size.mockImplementation((id) => (id === 'qm-1' ? 9 : 0));
    let suelta;
    submitQuickMatchProxyHoleScoreUseCase.execute.mockImplementation(
      () =>
        new Promise((r) => {
          suelta = r;
        }),
    );
    const nueva = { ...conDaniDentro, id: 'qm-2' };
    getQuickMatchUseCase.execute.mockImplementation(async (id) =>
      id === 'qm-2' ? nueva : conDaniDentro,
    );
    const { result, rerender } = renderHook(
      ({ id }) => useQuickMatchScoring(id, 'user-1'),
      { initialProps: { id: 'qm-1' } },
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let envio;
    act(() => {
      envio = result.current.submitScore(3, 'user-3', 5);
    });
    rerender({ id: 'qm-2' });
    await waitFor(() => expect(result.current.quickMatch?.id).toBe('qm-2'));
    const pedidasAntes = getQuickMatchUseCase.execute.mock.calls.length;

    await act(async () => {
      suelta({
        holeNumber: 3,
        participantId: 'user-3',
        score: 6,
        recordedByParticipantId: 'user-3',
      });
      await envio;
    });

    expect(result.current.pendientes).toBe(0);
    expect(result.current.quickMatch.holeScores).toEqual([]);
    expect(result.current.yaAnotados).toEqual([]);
    // No se vuelve a pedir la vieja por la nueva
    expect(
      getQuickMatchUseCase.execute.mock.calls
        .slice(pedidasAntes)
        .some(([id]) => id === 'qm-1'),
    ).toBe(false);
  });

  it('Q10: lo que entra tal cual no avisa de nada', async () => {
    submitQuickMatchProxyHoleScoreUseCase.execute.mockResolvedValue({
      holeNumber: 3,
      participantId: 'user-3',
      score: 5,
      recordedByParticipantId: 'user-1',
    });
    submitQuickMatchHoleScoreUseCase.execute.mockResolvedValue({
      holeNumber: 5,
      participantId: 'user-1',
      score: 4,
      recordedByParticipantId: 'user-1',
    });
    const result = await montaCon([
      guardado(3, 5, 'slot-dani'),
      guardado(5, 4, 'user-1'),
    ]);

    await waitFor(() => expect(cola).toEqual([]));
    expect(result.current.yaAnotados).toEqual([]);
  });

  it('Q8: anotar en directo al hueco liberado lleva también su hora', async () => {
    cola = [];
    offlineQueue.enqueue.mockImplementation(
      (matchId, holeNumber, scoreData, participantId, userId) => {
        cola = [
          {
            matchId,
            holeNumber,
            participantId,
            scoreData,
            userId,
            timestamp: ANOTADO,
            anotadoEn: ANOTADO,
          },
        ];
        return true;
      },
    );
    const result = await montaCon([], mockQuickMatch);

    await act(async () => {
      await result.current.submitScore(3, 'user-2', 6);
    });

    expect(submitQuickMatchProxyHoleScoreUseCase.execute).toHaveBeenCalledWith(
      'qm-1',
      'user-2',
      3,
      6,
      {
        annotatedAt: '2026-12-12T09:30:00.000Z',
      },
    );
  });
});
