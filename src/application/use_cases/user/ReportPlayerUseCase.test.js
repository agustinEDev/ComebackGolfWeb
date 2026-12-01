import { describe, it, expect, vi } from 'vitest';
import ReportPlayerUseCase from './ReportPlayerUseCase';

/**
 * Denunciar a otro jugador desde su perfil (1 dic 2026).
 *
 *   #   | entrada                                   | repositorio                         | resultado
 *   ----|-------------------------------------------|-------------------------------------|-----------
 *   P1  | ('u1', { reason: 'INAPPROPRIATE_PHOTO' }) | reportUser('u1', {reason})          | nada
 *   P2  | con un texto                              | reportUser('u1', {reason, details}) | nada
 *   P3  | un motivo que no existe                   | no se llama                         | rechaza
 *   P4  | un texto de 501 caracteres                | no se llama                         | rechaza
 *   P5  | 500 caracteres justos                     | se llama                            | nada
 *   P6  | sin id                                    | no se llama                         | rechaza
 *   P7  | el repositorio falla                      | -                                   | el mismo error
 */
const repo = () => ({ reportUser: vi.fn().mockResolvedValue(undefined) });

describe('ReportPlayerUseCase', () => {
  it('P1: con el motivo', async () => {
    const userRepository = repo();

    await new ReportPlayerUseCase({ userRepository }).execute('u1', {
      reason: 'INAPPROPRIATE_PHOTO',
    });

    expect(userRepository.reportUser).toHaveBeenCalledWith('u1', {
      reason: 'INAPPROPRIATE_PHOTO',
      details: null,
    });
  });

  it('P2: con el texto, recortado', async () => {
    const userRepository = repo();

    await new ReportPlayerUseCase({ userRepository }).execute('u1', {
      reason: 'OTHER',
      details: '  Usa mi foto  ',
    });

    expect(userRepository.reportUser).toHaveBeenCalledWith('u1', {
      reason: 'OTHER',
      details: 'Usa mi foto',
    });
  });

  it.each([
    ['P3', 'u1', { reason: 'SPAM' }],
    ['P4', 'u1', { reason: 'OTHER', details: 'a'.repeat(501) }],
    ['P6', '', { reason: 'OTHER' }],
  ])('%s: no pregunta', async (_caso, id, entrada) => {
    const userRepository = repo();

    await expect(
      new ReportPlayerUseCase({ userRepository }).execute(id, entrada),
    ).rejects.toThrow();
    expect(userRepository.reportUser).not.toHaveBeenCalled();
  });

  it('P5: 500 caracteres justos sí', async () => {
    const userRepository = repo();

    await new ReportPlayerUseCase({ userRepository }).execute('u1', {
      reason: 'OTHER',
      details: 'a'.repeat(500),
    });

    expect(userRepository.reportUser).toHaveBeenCalledTimes(1);
  });

  it('P7: el error del repositorio sube tal cual', async () => {
    const fallo = Object.assign(new Error('x'), { status: 429 });
    const userRepository = { reportUser: vi.fn().mockRejectedValue(fallo) };

    await expect(
      new ReportPlayerUseCase({ userRepository }).execute('u1', {
        reason: 'OTHER',
      }),
    ).rejects.toBe(fallo);
  });

  it('sin repositorio no se construye', () => {
    expect(() => new ReportPlayerUseCase({})).toThrow();
  });
});
