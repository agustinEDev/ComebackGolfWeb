import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useEnvioDelBorrador } from './useEnvioDelBorrador';

/**
 * «Confirmar e iniciar»:
 *
 *   #   caso                                                 | qué pasa
 *   ----|----------------------------------------------------|---------------------------------
 *   E1  bien                                               | onStarted con su id; sin aviso
 *   E2  4xx conocido                                       | aviso por su clave
 *   E3  sin red                                            | aviso de common
 *   E4  motivo del servidor / genérico                     | su texto / la clave genérica
 *   E5  reintento igual tras un 4xx                        | el mismo id
 *   E6  borrador cambiado tras un 4xx                      | id nuevo
 *   E7  borrador cambiado tras un fallo sin respuesta      | el mismo id y «ya se creó»
 *   E8  sin respuesta → 4xx → borrador cambiado             | la duda sigue: el mismo id y se dice
 *   E9  sin respuesta → sin red → bien                      | el mismo id las tres veces
 *   E10 sin respuesta → bien → borrador cambiado            | la duda acabó: id nuevo, sin aviso
 *   E11 creada, pero falla lo de después (onStarted)        | ya existe: otro borrador, el mismo id
 *   E12 la guardada (idFijo) sin respuesta / con un 4xx       | quizaEmpezo / nada
 *   E13 la guardada no toca la duda de los intentos sin ella  | ni la crea ni la quita
 *   E14 un intento dudoso antes de empezar la guardada        | se relee: existe → vale aquel;
 *                                                           | 404 → la guardada; sin red → aviso
 *   E15 la guardada: se avisa al mandarla y si dijo que no    | empieza / noEmpezo
 */
const mockCrear = vi.fn();
const mockLeer = vi.fn();
vi.mock('../../composition', () => ({
  createAndStartQuickMatchUseCase: { execute: (...a) => mockCrear(...a) },
  getQuickMatchUseCase: { execute: (...a) => mockLeer(...a) },
}));
const mockInfo = vi.fn();
vi.mock('../../utils/toast', () => ({
  default: { info: (...a) => mockInfo(...a) },
}));

const t = (clave) => clave;
const fallo = (status, message = 'x') =>
  Object.assign(new Error(message), { status });

const usaEnvio = (peticion) => {
  const ponElAviso = vi.fn();
  const onStarted = vi.fn();
  const armaLaPeticion = vi.fn(() => peticion.actual);
  const hook = renderHook(() =>
    useEnvioDelBorrador({
      armaLaPeticion,
      onStarted,
      t,
      ponElAviso,
    }),
  );
  return { ...hook, ponElAviso, onStarted };
};

const empieza = (result) =>
  act(async () => {
    await result.current.handleStart();
  });

describe('useEnvioDelBorrador', () => {
  beforeEach(() => {
    mockCrear.mockReset();
    mockInfo.mockReset();
    mockLeer.mockReset();
  });

  it('E1: bien, avisa a quien abrió el asistente con el id', async () => {
    mockCrear.mockResolvedValue({ id: 'qm-1' });
    const peticion = { actual: { golfCourseId: 'gc-1' } };
    const { result, onStarted, ponElAviso } = usaEnvio(peticion);
    await empieza(result);
    expect(mockCrear).toHaveBeenCalledWith(
      expect.objectContaining({
        golfCourseId: 'gc-1',
        quickMatchId: expect.any(String),
      }),
    );
    expect(onStarted).toHaveBeenCalledWith('qm-1');
    // Al empezar se quita el aviso que hubiera, y bien no pone otro
    expect(ponElAviso).toHaveBeenCalledTimes(1);
    expect(ponElAviso).toHaveBeenCalledWith(null);
    expect(mockInfo).not.toHaveBeenCalled();
    expect(result.current.isProcessing).toBe(false);
  });

  it.each([
    [403, 'create.errors.notFriends'],
    [404, 'create.errors.notFound'],
    [409, 'create.errors.conflict'],
    [422, 'create.errors.invalid'],
  ])('E2: un %i, por su clave', async (status, clave) => {
    mockCrear.mockRejectedValue(fallo(status));
    const { result, ponElAviso, onStarted } = usaEnvio({ actual: {} });
    await empieza(result);
    expect(ponElAviso).toHaveBeenCalledWith({ clave });
    expect(onStarted).not.toHaveBeenCalled();
  });

  it('E3: sin red, el aviso de common', async () => {
    mockCrear.mockRejectedValue(new TypeError('Failed to fetch'));
    const { result, ponElAviso } = usaEnvio({ actual: {} });
    await empieza(result);
    expect(ponElAviso).toHaveBeenCalledWith({
      clave: 'sinConexion.mensaje',
      comun: true,
    });
  });

  it('E4: el motivo del servidor como texto; un 500, genérico', async () => {
    mockCrear.mockRejectedValueOnce(fallo(400, 'El campo está cerrado'));
    const { result, ponElAviso } = usaEnvio({ actual: {} });
    await empieza(result);
    expect(ponElAviso).toHaveBeenLastCalledWith({
      texto: 'El campo está cerrado',
    });
    mockCrear.mockRejectedValueOnce(fallo(500, 'Internal Server Error'));
    await empieza(result);
    expect(ponElAviso).toHaveBeenLastCalledWith({
      clave: 'create.errors.generic',
    });
  });

  it('E5/E6: tras un 4xx, lo mismo reusa el id y otro borrador estrena', async () => {
    mockCrear.mockRejectedValue(fallo(409));
    const peticion = { actual: { name: 'A' } };
    const { result } = usaEnvio(peticion);
    await empieza(result);
    await empieza(result);
    const [primero, segundo] = mockCrear.mock.calls.map(
      ([p]) => p.quickMatchId,
    );
    expect(segundo).toBe(primero);
    peticion.actual = { name: 'B' };
    await empieza(result);
    expect(mockCrear.mock.calls[2][0].quickMatchId).not.toBe(primero);
  });

  it('E7: tras un fallo sin respuesta, otro borrador lleva el mismo id y se dice', async () => {
    mockCrear.mockRejectedValueOnce(fallo(503));
    const peticion = { actual: { name: 'A' } };
    const { result, onStarted } = usaEnvio(peticion);
    await empieza(result);
    peticion.actual = { name: 'B' };
    mockCrear.mockResolvedValueOnce({ id: 'qm-1' });
    await empieza(result);
    expect(mockCrear.mock.calls[1][0].quickMatchId).toBe(
      mockCrear.mock.calls[0][0].quickMatchId,
    );
    expect(mockInfo).toHaveBeenCalledWith('create.alreadyCreated');
    expect(onStarted).toHaveBeenCalledWith('qm-1');
  });

  const idsMandados = () => mockCrear.mock.calls.map(([p]) => p.quickMatchId);

  it('E8: un rechazo claro tras un fallo sin respuesta no quita la duda', async () => {
    // El primero pudo crearse: un 4xx después no dice nada de aquel
    mockCrear
      .mockRejectedValueOnce(fallo(503))
      .mockRejectedValueOnce(fallo(422))
      .mockResolvedValueOnce({ id: 'qm-1' });
    const peticion = { actual: { name: 'A' } };
    const { result, onStarted } = usaEnvio(peticion);
    await empieza(result);
    await empieza(result);
    peticion.actual = { name: 'B' };
    await empieza(result);
    const [primero, segundo, tercero] = idsMandados();
    expect(segundo).toBe(primero);
    expect(tercero).toBe(primero);
    expect(mockInfo).toHaveBeenCalledWith('create.alreadyCreated');
    expect(onStarted).toHaveBeenCalledWith('qm-1');
  });

  it('E9: sin respuesta, luego sin red y luego bien, siempre el mismo id', async () => {
    mockCrear
      .mockRejectedValueOnce(fallo(503))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ id: 'qm-1' });
    const { result, onStarted } = usaEnvio({ actual: { name: 'A' } });
    await empieza(result);
    await empieza(result);
    await empieza(result);
    expect(new Set(idsMandados()).size).toBe(1);
    expect(mockInfo).not.toHaveBeenCalled();
    expect(onStarted).toHaveBeenCalledWith('qm-1');
  });

  it('E10: tras salir bien, la duda acaba y otro borrador estrena id', async () => {
    mockCrear
      .mockRejectedValueOnce(fallo(503))
      .mockResolvedValueOnce({ id: 'qm-1' })
      .mockResolvedValueOnce({ id: 'qm-2' });
    const peticion = { actual: { name: 'A' } };
    const { result } = usaEnvio(peticion);
    await empieza(result);
    await empieza(result);
    peticion.actual = { name: 'B' };
    await empieza(result);
    const [primero, segundo, tercero] = idsMandados();
    expect(segundo).toBe(primero);
    expect(tercero).not.toBe(primero);
    expect(mockInfo).not.toHaveBeenCalled();
  });

  it('E11: si falla lo de después de crearla, el reintento no crea otra', async () => {
    mockCrear.mockResolvedValue({ id: 'qm-1' });
    const onStarted = vi.fn().mockImplementationOnce(() => {
      throw new Error('al navegar');
    });
    const peticion = { actual: { name: 'A' } };
    const { result } = renderHook(() =>
      useEnvioDelBorrador({
        armaLaPeticion: () => peticion.actual,
        onStarted,
        t,
        ponElAviso: vi.fn(),
      }),
    );
    await empieza(result);
    peticion.actual = { name: 'B' };
    await empieza(result);
    const [primero, segundo] = idsMandados();
    expect(segundo).toBe(primero);
    expect(onStarted).toHaveBeenLastCalledWith('qm-1');
  });

  it('si armar la petición lanza, es un fallo más y no se manda nada', async () => {
    // Un TypeError (leer el id de un campo que no hay) cuenta como sin red,
    // igual que antes de sacar la petición a su función
    const ponElAviso = vi.fn();
    const { result } = renderHook(() =>
      useEnvioDelBorrador({
        armaLaPeticion: () => {
          throw new TypeError("Cannot read properties of null (reading 'id')");
        },
        onStarted: vi.fn(),
        t,
        ponElAviso,
      }),
    );
    await empieza(result);
    expect(ponElAviso).toHaveBeenCalledWith({
      clave: 'sinConexion.mensaje',
      comun: true,
    });
    expect(mockCrear).not.toHaveBeenCalled();
    expect(result.current.isProcessing).toBe(false);
  });

  // Con la partida guardada para WhatsApp (ADR-067)
  const usaEnvioConLaGuardada = (peticion) => {
    const quizaEmpezo = vi.fn();
    const empiezaLa = vi.fn();
    const noEmpezo = vi.fn();
    const onStarted = vi.fn();
    const ponElAviso = vi.fn();
    const hook = renderHook(
      ({ idFijo }) =>
        useEnvioDelBorrador({
          armaLaPeticion: () => peticion.actual,
          onStarted,
          t,
          ponElAviso,
          idFijo,
          quizaEmpezo,
          empieza: empiezaLa,
          noEmpezo,
        }),
      { initialProps: { idFijo: 'guardada' } },
    );
    return { ...hook, quizaEmpezo, empiezaLa, noEmpezo, onStarted, ponElAviso };
  };

  it('E12: la guardada sin respuesta quizá empezó; con un 4xx, no', async () => {
    const { result, quizaEmpezo } = usaEnvioConLaGuardada({ actual: {} });
    mockCrear.mockRejectedValueOnce(fallo(422));
    await empieza(result);
    expect(quizaEmpezo).not.toHaveBeenCalled();
    mockCrear.mockRejectedValueOnce(fallo(503));
    await empieza(result);
    expect(quizaEmpezo).toHaveBeenCalledTimes(1);
    expect(idsMandados()).toEqual(['guardada', 'guardada']);
  });

  it('E13: la guardada no crea ni quita la duda de los intentos sin ella', async () => {
    const peticion = { actual: { name: 'A' } };
    const { result, rerender } = usaEnvioConLaGuardada(peticion);
    // Sin ella, un 4xx: sin duda
    rerender({ idFijo: null });
    mockCrear.mockRejectedValueOnce(fallo(422));
    await empieza(result);
    // Con ella, sin respuesta: la duda es de la guardada, no de aquel
    rerender({ idFijo: 'guardada' });
    mockCrear.mockRejectedValueOnce(fallo(503));
    await empieza(result);
    rerender({ idFijo: null });
    peticion.actual = { name: 'B' };
    mockCrear.mockRejectedValueOnce(fallo(503));
    await empieza(result);
    const [primero, , tercero] = idsMandados();
    expect(tercero).not.toBe(primero);
    // Ese sí quedó en duda: lo resuelve empezar la guardada (E14)
  });

  // Deja un intento normal en duda (sin respuesta) y vuelve a la guardada
  const conUnIntentoDudoso = async () => {
    const peticion = { actual: { name: 'A' } };
    const hook = usaEnvioConLaGuardada(peticion);
    hook.rerender({ idFijo: null });
    mockCrear.mockRejectedValueOnce(fallo(503));
    await empieza(hook.result);
    const dudoso = idsMandados()[0];
    peticion.actual = { name: 'B' };
    hook.rerender({ idFijo: 'guardada' });
    return { ...hook, dudoso, peticion };
  };

  it('E14a: el intento dudoso existía: vale aquel, se dice y no se empieza la guardada', async () => {
    const h = await conUnIntentoDudoso();
    mockLeer.mockResolvedValueOnce({ id: 'qm-1' });
    await empieza(h.result);
    expect(mockLeer).toHaveBeenCalledWith(h.dudoso);
    expect(mockCrear).toHaveBeenCalledTimes(1);
    expect(mockInfo).toHaveBeenCalledWith('create.alreadyCreated');
    expect(h.onStarted).toHaveBeenCalledWith('qm-1', { deOtroIntento: true });
    expect(h.empiezaLa).not.toHaveBeenCalled();
  });

  it('E14b: no existía (404 de la API): se empieza la guardada y la duda acaba', async () => {
    const h = await conUnIntentoDudoso();
    mockLeer.mockRejectedValueOnce(
      Object.assign(fallo(404), { deLaApi: true }),
    );
    mockCrear.mockResolvedValueOnce({ id: 'guardada' });
    await empieza(h.result);
    expect(idsMandados()[1]).toBe('guardada');
    expect(h.onStarted).toHaveBeenCalledWith('guardada');
    // Un intento normal después estrena id: ya no hay duda
    h.rerender({ idFijo: null });
    mockCrear.mockResolvedValueOnce({ id: 'x' });
    await empieza(h.result);
    expect(idsMandados()[2]).not.toBe(h.dudoso);
  });

  it('E14c: sin poder releerlo, su aviso y no se empieza nada', async () => {
    const h = await conUnIntentoDudoso();
    mockLeer.mockRejectedValueOnce(
      Object.assign(new TypeError('Failed to fetch'), { sinConexion: true }),
    );
    await empieza(h.result);
    expect(mockCrear).toHaveBeenCalledTimes(1);
    expect(h.ponElAviso).toHaveBeenLastCalledWith({
      clave: 'sinConexion.mensaje',
      comun: true,
    });
    // Un 404 que no viene de la API tampoco dice que no se creó
    mockLeer.mockRejectedValueOnce(fallo(404));
    await empieza(h.result);
    expect(mockCrear).toHaveBeenCalledTimes(1);
  });

  it('E15: la guardada avisa al mandarse, y si el servidor dice que no', async () => {
    const h = usaEnvioConLaGuardada({ actual: {} });
    mockCrear.mockRejectedValueOnce(fallo(409));
    await empieza(h.result);
    expect(h.empiezaLa).toHaveBeenCalledTimes(1);
    expect(h.noEmpezo).toHaveBeenCalledTimes(1);
    expect(h.quizaEmpezo).not.toHaveBeenCalled();
    mockCrear.mockRejectedValueOnce(fallo(503));
    await empieza(h.result);
    expect(h.noEmpezo).toHaveBeenCalledTimes(1);
    expect(h.quizaEmpezo).toHaveBeenCalledTimes(1);
  });
});
