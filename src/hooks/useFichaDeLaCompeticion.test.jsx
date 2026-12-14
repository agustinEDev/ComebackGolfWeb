import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

/**
 * La carga de la ficha cuando cambia el :id sin desmontar la página (atrás y
 * adelante entre dos fichas): una respuesta de la competición anterior no pinta
 * nada, no quita la espera de la nueva ni manda a la lista (CodeRabbit, FE #1106).
 */

const pendientes = { ficha: {}, lista: {} };
const pide = (tipo) => (id) =>
  new Promise((resolve, reject) => {
    pendientes[tipo][id] = { resolve, reject };
  });

vi.mock('../composition', () => ({
  getCompetitionDetailUseCase: { execute: (id) => pide('ficha')(id) },
  listEnrollmentsUseCase: { execute: (id) => pide('lista')(id) },
}));
vi.mock('../utils/toast', () => ({ default: { error: vi.fn() } }));
vi.mock('../utils/cierreDeEstaCarga', () => ({
  seEstaCerrandoLaSesion: () => false,
}));

const { useFichaDeLaCompeticion } = await import('./useFichaDeLaCompeticion');
const customToast = (await import('../utils/toast')).default;

const navigate = vi.fn();
const monta = () =>
  renderHook(
    ({ id }) =>
      useFichaDeLaCompeticion({ id, userId: 'u-1', t: (k) => k, navigate }),
    {
      initialProps: { id: 'A' },
    },
  );

const llega = async (tipo, id, valor) => {
  await act(async () => pendientes[tipo][id].resolve(valor));
};
const falla = async (tipo, id) => {
  await act(async () => pendientes[tipo][id].reject(new Error('caída')));
};

beforeEach(() => {
  pendientes.ficha = {};
  pendientes.lista = {};
  navigate.mockClear();
  customToast.error.mockClear();
});

describe('useFichaDeLaCompeticion: la carga de una ficha que ya no está en pantalla', () => {
  it('F1: la ficha y las inscripciones de la anterior llegan tarde y no pisan las de la nueva', async () => {
    const { result, rerender } = monta();
    rerender({ id: 'B' });
    await waitFor(() => expect(pendientes.ficha.B).toBeDefined());

    await llega('ficha', 'B', { id: 'B' });
    await llega('lista', 'B', ['inscrito de B']);
    await llega('ficha', 'A', { id: 'A' });
    await waitFor(() => expect(pendientes.lista.A).toBeUndefined());

    expect(result.current.competition).toEqual({ id: 'B' });
    expect(result.current.enrollments).toEqual(['inscrito de B']);
    expect(result.current.isLoadingCompetition).toBe(false);
  });

  it('F2: la anterior acaba mientras la nueva sigue cargando: ni se pinta ni quita la espera', async () => {
    const { result, rerender } = monta();
    rerender({ id: 'B' });
    await waitFor(() => expect(pendientes.ficha.B).toBeDefined());

    await llega('ficha', 'A', { id: 'A' });

    expect(result.current.competition).toBeNull();
    expect(result.current.isLoadingCompetition).toBe(true);

    await llega('ficha', 'B', { id: 'B' });
    await llega('lista', 'B', []);
    expect(result.current.competition).toEqual({ id: 'B' });
    expect(result.current.isLoadingCompetition).toBe(false);
  });

  it('F3: la lista de la anterior llega cuando ya se ve la nueva y no la pisa', async () => {
    const { result, rerender } = monta();
    await llega('ficha', 'A', { id: 'A' });
    rerender({ id: 'B' });
    await waitFor(() => expect(pendientes.ficha.B).toBeDefined());
    await llega('ficha', 'B', { id: 'B' });
    await llega('lista', 'B', ['inscrito de B']);

    await llega('lista', 'A', ['inscrito de A']);

    expect(result.current.enrollments).toEqual(['inscrito de B']);
    expect(result.current.inscripcionesSinCargar).toBe(false);
  });

  it('F4: si la anterior falla tarde, ni aviso de error ni salto a la lista', async () => {
    const { result, rerender } = monta();
    rerender({ id: 'B' });
    await waitFor(() => expect(pendientes.ficha.B).toBeDefined());
    await llega('ficha', 'B', { id: 'B' });
    await llega('lista', 'B', []);

    await falla('ficha', 'A');

    expect(customToast.error).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(result.current.competition).toEqual({ id: 'B' });
  });

  it('F5: la lista de la anterior falla tarde y no marca como sin cargar la de la nueva', async () => {
    const { result, rerender } = monta();
    await llega('ficha', 'A', { id: 'A' });
    rerender({ id: 'B' });
    await waitFor(() => expect(pendientes.ficha.B).toBeDefined());
    await llega('ficha', 'B', { id: 'B' });
    await llega('lista', 'B', ['inscrito de B']);

    await falla('lista', 'A');

    expect(result.current.enrollments).toEqual(['inscrito de B']);
    expect(result.current.inscripcionesSinCargar).toBe(false);
  });

  it.each([
    ['llega', ['inscrito de A'], false],
    ['falla', undefined, false],
  ])(
    'F7: la lista de la anterior %s ANTES que la de la nueva y tampoco la pisa',
    async (como, valor, sinCargar) => {
      const { result, rerender } = monta();
      await llega('ficha', 'A', { id: 'A' });
      rerender({ id: 'B' });
      await waitFor(() => expect(pendientes.ficha.B).toBeDefined());
      await llega('ficha', 'B', { id: 'B' });

      if (como === 'llega') await llega('lista', 'A', valor);
      else await falla('lista', 'A');

      expect(result.current.enrollments).toEqual([]);
      expect(result.current.inscripcionesSinCargar).toBe(sinCargar);

      await llega('lista', 'B', ['inscrito de B']);
      expect(result.current.enrollments).toEqual(['inscrito de B']);
    },
  );

  it('F6: sin cambiar de ficha, la carga normal pinta, lista y quita la espera (como siempre)', async () => {
    const { result } = monta();
    await llega('ficha', 'A', { id: 'A' });
    await llega('lista', 'A', ['inscrito de A']);

    expect(result.current.competition).toEqual({ id: 'A' });
    expect(result.current.enrollments).toEqual(['inscrito de A']);
    expect(result.current.isLoadingCompetition).toBe(false);
  });
});

/**
 * Cuándo se pide la ficha (T4).
 *
 *   #      caso                                                   | qué pasa
 *   -------|-----------------------------------------------------|----------------------------------
 *   T4-12  ficha cargada; cambia el idioma                        | no se vuelve a pedir ni sale la espera
 *   T4-13  tras cambiar el idioma, una acción relee y falla       | el aviso sale en el idioma de ahora
 *          sin mensaje                                           |
 *   T4-14  sin usuario; llega el usuario                          | se pide una sola vez
 *   T4-15  ficha cargada; una acción llama a `loadCompetition`    | espera de pantalla completa y relee las dos
 *   T4-43  la carga empieza en un idioma y falla ya en otro       | el aviso sale en el idioma de ahora
 */
describe('useFichaDeLaCompeticion: cuándo se pide (T4)', () => {
  const enEspanol = (k) => `es:${k}`;
  const enIngles = (k) => `en:${k}`;
  const montaCon = (props) =>
    renderHook((p) => useFichaDeLaCompeticion({ navigate, ...p }), {
      initialProps: { id: 'A', userId: 'u-1', t: enEspanol, ...props },
    });
  const cargada = async () => {
    const montada = montaCon();
    await llega('ficha', 'A', { id: 'A' });
    await llega('lista', 'A', []);
    expect(montada.result.current.isLoadingCompetition).toBe(false);
    // Para saber si se vuelve a pedir
    pendientes.ficha = {};
    pendientes.lista = {};
    return montada;
  };

  it('T4-12: cambiar de idioma no vuelve a pedir la ficha ni enseña la espera', async () => {
    const { result, rerender } = await cargada();

    rerender({ id: 'A', userId: 'u-1', t: enIngles });
    await act(async () => {});

    expect(pendientes.ficha.A).toBeUndefined();
    expect(result.current.isLoadingCompetition).toBe(false);
  });

  it('T4-13: tras cambiar de idioma, si una relectura falla sin mensaje, el aviso sale en el idioma de ahora', async () => {
    const { result, rerender } = await cargada();
    rerender({ id: 'A', userId: 'u-1', t: enIngles });

    act(() => {
      result.current.loadCompetition();
    });
    await act(async () => pendientes.ficha.A.reject(new Error('')));

    expect(customToast.error).toHaveBeenCalledWith(
      'en:detail.failedToLoadCompetition',
    );
    expect(navigate).toHaveBeenCalledWith('/competitions');
  });

  it('T4-14: sin usuario no se pide; cuando llega, una sola vez', async () => {
    const { rerender } = montaCon({ userId: undefined });
    await act(async () => {});
    expect(pendientes.ficha.A).toBeUndefined();

    rerender({ id: 'A', userId: 'u-1', t: enEspanol });
    await waitFor(() => expect(pendientes.ficha.A).toBeDefined());
    const primera = pendientes.ficha.A;
    rerender({ id: 'A', userId: 'u-1', t: enEspanol });
    await act(async () => {});

    expect(pendientes.ficha.A).toBe(primera);
  });

  it('T4-15: una acción que llama a loadCompetition enseña la espera y relee la ficha y las inscripciones', async () => {
    const { result } = await cargada();

    act(() => {
      result.current.loadCompetition();
    });

    expect(result.current.isLoadingCompetition).toBe(true);
    await llega('ficha', 'A', { id: 'A', nueva: true });
    await llega('lista', 'A', ['de nuevo']);
    expect(result.current.competition).toEqual({ id: 'A', nueva: true });
    expect(result.current.enrollments).toEqual(['de nuevo']);
    expect(result.current.isLoadingCompetition).toBe(false);
  });

  // CodeRabbit (FE #1117): la carga empezó en un idioma y falla ya en otro
  it('T4-43: si la carga empezó antes de cambiar de idioma y falla después sin mensaje, el aviso sale en el idioma de ahora', async () => {
    const { result, rerender } = await cargada();
    act(() => {
      result.current.loadCompetition();
    });

    rerender({ id: 'A', userId: 'u-1', t: enIngles });
    await act(async () => pendientes.ficha.A.reject(new Error('')));

    expect(customToast.error).toHaveBeenCalledWith(
      'en:detail.failedToLoadCompetition',
    );
  });
});

/**
 * B2 (pasada del iPhone, 22 nov): tras apuntarse o aceptar, la ficha se relee
 * sin la espera de pantalla completa. Con ella la página se quedaba en ~800 px
 * de alto mientras leía y, al volver, el iPhone la dejaba al final.
 */
describe('useFichaDeLaCompeticion: releer sin la espera', () => {
  it('B2: con `sinEspera` no se tapa la ficha, y lo leído se pinta igual', async () => {
    const { result } = monta();
    await llega('ficha', 'A', { id: 'A', v: 1 });
    await llega('lista', 'A', []);
    await waitFor(() =>
      expect(result.current.isLoadingCompetition).toBe(false),
    );

    let lectura;
    act(() => {
      lectura = result.current.loadCompetition({ sinEspera: true });
    });
    expect(result.current.isLoadingCompetition).toBe(false);
    await llega('ficha', 'A', { id: 'A', v: 2 });
    await llega('lista', 'A', ['nuevo']);
    await act(() => lectura);
    expect(result.current.competition).toEqual({ id: 'A', v: 2 });
    expect(result.current.enrollments).toEqual(['nuevo']);
    expect(result.current.isLoadingCompetition).toBe(false);
  });

  it('B2: sin decirlo, la espera de siempre', async () => {
    const { result } = monta();
    await llega('ficha', 'A', { id: 'A' });
    await llega('lista', 'A', []);
    await waitFor(() =>
      expect(result.current.isLoadingCompetition).toBe(false),
    );
    act(() => {
      result.current.loadCompetition();
    });
    expect(result.current.isLoadingCompetition).toBe(true);
    await llega('ficha', 'A', { id: 'A' });
    await llega('lista', 'A', []);
    await waitFor(() =>
      expect(result.current.isLoadingCompetition).toBe(false),
    );
  });
});

/**
 * 3 (revisión): una relectura sin espera no toca la espera: si acaba antes
 * que una carga con espera que va a la vez, no la quita.
 */
describe('useFichaDeLaCompeticion: la relectura sin espera no quita la espera de otra', () => {
  it('3: la carga con espera sigue esperando aunque la sin espera acabe antes', async () => {
    const { result } = monta();
    await llega('ficha', 'A', { id: 'A', v: 1 });
    await llega('lista', 'A', []);
    await waitFor(() =>
      expect(result.current.isLoadingCompetition).toBe(false),
    );

    // Primero una con espera (queda en vuelo) y luego una sin espera
    let conEspera;
    act(() => {
      conEspera = result.current.loadCompetition();
    });
    const primera = pendientes.ficha.A;
    let sinEspera;
    act(() => {
      sinEspera = result.current.loadCompetition({ sinEspera: true });
    });
    expect(pendientes.ficha.A).not.toBe(primera);
    // Acaba la sin espera: la otra sigue en vuelo, la espera sigue
    await llega('ficha', 'A', { id: 'A', v: 3 });
    await llega('lista', 'A', []);
    await act(() => sinEspera);
    expect(result.current.isLoadingCompetition).toBe(true);
    // Acaba la con espera: ahora sí se quita
    await act(async () => primera.resolve({ id: 'A', v: 2 }));
    await llega('lista', 'A', []);
    await act(() => conEspera);
    expect(result.current.isLoadingCompetition).toBe(false);
  });

  it('3: si la relectura sin espera falla, avisa y no pone ni quita la espera', async () => {
    const { result } = monta();
    await llega('ficha', 'A', { id: 'A' });
    await llega('lista', 'A', []);
    await waitFor(() =>
      expect(result.current.isLoadingCompetition).toBe(false),
    );

    let lectura;
    act(() => {
      lectura = result.current.loadCompetition({ sinEspera: true });
    });
    expect(result.current.isLoadingCompetition).toBe(false);
    await falla('ficha', 'A');
    await act(() => lectura);
    expect(result.current.isLoadingCompetition).toBe(false);
    expect(customToast.error).toHaveBeenCalledWith(
      'detail.failedToLoadCompetition',
    );
  });
});

// La ficha de un privado da 404 a quien no está (API, 12 dic 2026): el aviso,
// traducido, en vez del «Competition … not found» del servidor
describe('useFichaDeLaCompeticion: una ficha que no se puede ver', () => {
  it('N1: 404, «Este torneo no existe o ya no tienes acceso» y a la lista', async () => {
    monta();
    await waitFor(() => expect(pendientes.ficha.A).toBeDefined());
    await act(async () =>
      pendientes.ficha.A.reject(
        Object.assign(new Error('Competition c-1 not found'), {
          status: 404,
          deLaApi: true,
        }),
      ),
    );
    expect(customToast.error).toHaveBeenCalledWith('detail.notFoundOrNoAccess');
    // Sin dejar la ficha en el historial: volver atrás daría otro 404
    expect(navigate).toHaveBeenCalledWith('/competitions', { replace: true });
  });

  it('N2: otro 4xx con motivo sigue diciendo el motivo', async () => {
    monta();
    await waitFor(() => expect(pendientes.ficha.A).toBeDefined());
    await act(async () =>
      pendientes.ficha.A.reject(
        Object.assign(new Error('Motivo del servidor'), {
          status: 409,
          deLaApi: true,
        }),
      ),
    );
    expect(customToast.error).toHaveBeenCalledWith('Motivo del servidor');
  });
});
