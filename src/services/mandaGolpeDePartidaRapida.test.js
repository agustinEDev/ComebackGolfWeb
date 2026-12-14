import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../composition', () => ({
  submitQuickMatchHoleScoreUseCase: { execute: vi.fn() },
  submitQuickMatchProxyHoleScoreUseCase: { execute: vi.fn() },
}));

import {
  submitQuickMatchHoleScoreUseCase,
  submitQuickMatchProxyHoleScoreUseCase,
} from '../composition';
import {
  horaParaElServidor,
  loQueYaEstaba,
  mandaGolpeDePartidaRapida,
  yaTeniaGolpe,
} from './mandaGolpeDePartidaRapida';

/**
 * La hora a la que se anotó, tal y como la acepta la API (API #164): ISO en
 * UTC con `Z`, y con un año entre 2000 y 2100 (si no, 422). Una hora que no
 * valga no se manda: el golpe sale sin ella.
 */
describe('horaParaElServidor', () => {
  it('una hora válida, en ISO y UTC con Z', () => {
    expect(horaParaElServidor(Date.parse('2026-12-12T09:30:00Z'))).toBe(
      '2026-12-12T09:30:00.000Z',
    );
  });

  it.each([
    ['1970 (un reloj a cero)', 0],
    ['1999', Date.parse('1999-12-31T23:59:59Z')],
    ['2101', Date.parse('2101-01-01T00:00:00Z')],
    ['NaN', Number.NaN],
    ['infinito', Number.POSITIVE_INFINITY],
    ['un texto', '2026-12-12T09:30:00Z'],
    ['sin hora', undefined],
    ['null', null],
    ['fuera del rango de Date', 9e15],
  ])('%s: null', (_caso, valor) => {
    expect(horaParaElServidor(valor)).toBeNull();
  });

  it.each([
    ['2000', Date.parse('2000-01-01T00:00:00Z')],
    ['2100', Date.parse('2100-12-31T23:59:59Z')],
  ])('los extremos valen: %s', (_caso, valor) => {
    expect(horaParaElServidor(valor)).not.toBeNull();
  });
});

describe('mandaGolpeDePartidaRapida', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    submitQuickMatchHoleScoreUseCase.execute.mockResolvedValue({ score: 4 });
    submitQuickMatchProxyHoleScoreUseCase.execute.mockResolvedValue({
      score: 4,
    });
  });

  it('una hora que no vale sale como null: el repositorio no la manda', async () => {
    await mandaGolpeDePartidaRapida({
      quickMatchId: 'qm-1',
      holeNumber: 3,
      participantId: 'p-2',
      score: 4,
      esPropio: false,
      anotadoEn: 0,
    });
    expect(submitQuickMatchProxyHoleScoreUseCase.execute).toHaveBeenCalledWith(
      'qm-1',
      'p-2',
      3,
      4,
      { annotatedAt: null },
    );
  });

  it('lo propio por su ruta, con la hora', async () => {
    await mandaGolpeDePartidaRapida({
      quickMatchId: 'qm-1',
      holeNumber: 3,
      participantId: 'p-1',
      score: 4,
      esPropio: true,
      anotadoEn: Date.parse('2026-12-12T09:30:00Z'),
    });
    expect(submitQuickMatchHoleScoreUseCase.execute).toHaveBeenCalledWith(
      'qm-1',
      3,
      4,
      { annotatedAt: '2026-12-12T09:30:00.000Z' },
    );
    expect(
      submitQuickMatchProxyHoleScoreUseCase.execute,
    ).not.toHaveBeenCalled();
  });

  it('el 409 HOLE_ALREADY_SCORED devuelve null; otro error se lanza', async () => {
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValueOnce(
      Object.assign(new Error('x'), {
        status: 409,
        errorCode: 'HOLE_ALREADY_SCORED',
      }),
    );
    const datos = {
      quickMatchId: 'qm-1',
      holeNumber: 3,
      participantId: 'p-1',
      score: 4,
      esPropio: true,
    };
    await expect(mandaGolpeDePartidaRapida(datos)).resolves.toBeNull();

    const otro = Object.assign(new Error('y'), { status: 409 });
    submitQuickMatchHoleScoreUseCase.execute.mockRejectedValueOnce(otro);
    await expect(mandaGolpeDePartidaRapida(datos)).rejects.toBe(otro);
  });
});

describe('loQueYaEstaba', () => {
  const base = { holeNumber: 5, participantId: 'slot-1', score: 4 };

  it('una respuesta sin número no avisa: no dice que hubiera otro', () => {
    expect(loQueYaEstaba({ ...base, golpe: {} })).toBeNull();
  });

  // La API guarda el golpe tal cual llega (1-15, o null para la raya): no lo
  // normaliza, así que comparar el número vale también con la raya
  it('la raya (null) que vuelve como raya no avisa; si había un número, sí', () => {
    const raya = { ...base, score: null };
    expect(loQueYaEstaba({ ...raya, golpe: { score: null } })).toBeNull();
    expect(
      loQueYaEstaba({ ...raya, golpe: { score: 5, participantId: 'u-3' } }),
    ).toEqual({ holeNumber: 5, participantIds: ['u-3', 'slot-1'] });
    expect(
      loQueYaEstaba({ ...base, golpe: { score: null, participantId: 'u-3' } }),
    ).toEqual({ holeNumber: 5, participantIds: ['u-3', 'slot-1'] });
  });

  it('el mismo número no avisa', () => {
    expect(loQueYaEstaba({ ...base, golpe: { score: 4 } })).toBeNull();
  });

  it('otro número o el 409 (null) sí, con los ids para nombrarle', () => {
    expect(
      loQueYaEstaba({ ...base, golpe: { score: 6, participantId: 'u-3' } }),
    ).toEqual({ holeNumber: 5, participantIds: ['u-3', 'slot-1'] });
    expect(loQueYaEstaba({ ...base, golpe: null })).toEqual({
      holeNumber: 5,
      participantIds: ['slot-1'],
    });
  });
});

describe('yaTeniaGolpe (API #164)', () => {
  const conCodigo = (status, errorCode) =>
    Object.assign(new Error(`HTTP ${status}`), { status, errorCode });

  it('el 409 HOLE_ALREADY_SCORED es que el hoyo ya está anotado', () => {
    expect(yaTeniaGolpe(conCodigo(409, 'HOLE_ALREADY_SCORED'))).toBe(true);
  });

  it('también con el código dentro de la respuesta', () => {
    const error = Object.assign(new Error('boom'), {
      response: { status: 409, data: { error_code: 'HOLE_ALREADY_SCORED' } },
    });
    expect(yaTeniaGolpe(error)).toBe(true);
  });

  it.each([
    ['otro 409', conCodigo(409, 'QUICK_MATCH_NOT_IN_PROGRESS')],
    ['un 409 sin código', conCodigo(409)],
    ['el código con otro estado', conCodigo(400, 'HOLE_ALREADY_SCORED')],
    ['sin cobertura', new TypeError('Failed to fetch')],
    ['nada', undefined],
  ])('%s no lo es', (_caso, error) => {
    expect(yaTeniaGolpe(error)).toBe(false);
  });
});
