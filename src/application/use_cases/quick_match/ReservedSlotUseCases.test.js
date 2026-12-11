import { describe, it, expect, vi } from 'vitest';
import ReleaseReservedSlotUseCase from './ReleaseReservedSlotUseCase';
import SetQuickMatchParticipantTeamUseCase from './SetQuickMatchParticipantTeamUseCase';

/**
 *   #   | caso                                     | qué pasa
 *   ----|------------------------------------------|---------------------------
 *   R1  | liberar con partida y participante       | release(partida, jugador)
 *   R2  | liberar sin alguno de los dos            | lanza sin llamar
 *   R3  | equipo A o B                             | setTeam(partida, jugador, equipo)
 *   R4  | otro equipo                              | lanza sin llamar
 *   R5  | sin repositorio                          | no se construye
 */
const repo = () => ({
  release: vi.fn().mockResolvedValue(undefined),
  setTeam: vi.fn().mockResolvedValue(undefined),
});

describe('ReleaseReservedSlotUseCase', () => {
  it('R1: libera el hueco', async () => {
    const r = repo();
    await new ReleaseReservedSlotUseCase({
      reservedSlotRepository: r,
    }).execute('q1', 'p1');
    expect(r.release).toHaveBeenCalledWith('q1', 'p1');
  });

  it.each([
    ['', 'p1'],
    ['q1', undefined],
  ])('R2: %p / %p no llama', async (q, p) => {
    const r = repo();
    await expect(
      new ReleaseReservedSlotUseCase({ reservedSlotRepository: r }).execute(
        q,
        p,
      ),
    ).rejects.toThrow();
    expect(r.release).not.toHaveBeenCalled();
  });
});

describe('SetQuickMatchParticipantTeamUseCase', () => {
  it.each([['A'], ['B']])('R3: equipo %s', async (equipo) => {
    const r = repo();
    await new SetQuickMatchParticipantTeamUseCase({
      reservedSlotRepository: r,
    }).execute('q1', 'p1', equipo);
    expect(r.setTeam).toHaveBeenCalledWith('q1', 'p1', equipo);
  });

  it.each([['C'], [null], ['a']])('R4: equipo %p no llama', async (equipo) => {
    const r = repo();
    await expect(
      new SetQuickMatchParticipantTeamUseCase({
        reservedSlotRepository: r,
      }).execute('q1', 'p1', equipo),
    ).rejects.toThrow();
    expect(r.setTeam).not.toHaveBeenCalled();
  });
});

it.each([[ReleaseReservedSlotUseCase], [SetQuickMatchParticipantTeamUseCase]])(
  'R5: %o necesita su repositorio',
  (Clase) => {
    expect(() => new Clase({})).toThrow();
  },
);
