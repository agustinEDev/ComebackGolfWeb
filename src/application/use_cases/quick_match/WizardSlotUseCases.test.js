import { describe, it, expect, vi } from 'vitest';
import SavePendingQuickMatchUseCase from './SavePendingQuickMatchUseCase';
import DeletePendingQuickMatchUseCase from './DeletePendingQuickMatchUseCase';
import ReserveSlotUseCase from './ReserveSlotUseCase';
import ConfirmSlotUseCase from './ConfirmSlotUseCase';
import RemoveSlotUseCase from './RemoveSlotUseCase';

/**
 * Invitar por WhatsApp desde el asistente (ADR-067), un caso de uso por paso:
 * guardar la partida sin empezar, preparar, confirmar y quitar el sitio de
 * cada invitado, y borrar la partida al cancelar. Cada uno exige lo suyo antes
 * de pedir nada.
 */
const partidas = () => ({
  save: vi.fn().mockResolvedValue(undefined),
  delete: vi.fn().mockResolvedValue(undefined),
});
const sitios = () => ({
  reserve: vi.fn().mockResolvedValue(undefined),
  confirm: vi.fn().mockResolvedValue(undefined),
  remove: vi.fn().mockResolvedValue(undefined),
});

describe('casos de uso del asistente por WhatsApp', () => {
  it.each([
    SavePendingQuickMatchUseCase,
    DeletePendingQuickMatchUseCase,
    ReserveSlotUseCase,
    ConfirmSlotUseCase,
    RemoveSlotUseCase,
  ])('%o necesita su repositorio', (Caso) => {
    expect(() => new Caso({})).toThrow(/requires/);
    expect(() => new Caso()).toThrow(/requires/);
  });

  it('guardar: con su id y su campo', async () => {
    const r = partidas();
    const caso = new SavePendingQuickMatchUseCase({
      pendingQuickMatchRepository: r,
    });
    await caso.execute({ quickMatchId: 'q1', golfCourseId: 'c1' });
    expect(r.save).toHaveBeenCalledWith({
      quickMatchId: 'q1',
      golfCourseId: 'c1',
    });
    await expect(caso.execute({ quickMatchId: 'q1' })).rejects.toThrow();
    await expect(caso.execute({ golfCourseId: 'c1' })).rejects.toThrow();
    expect(r.save).toHaveBeenCalledTimes(1);
  });

  it('borrar: con su id', async () => {
    const r = partidas();
    const caso = new DeletePendingQuickMatchUseCase({
      pendingQuickMatchRepository: r,
    });
    await caso.execute('q1');
    expect(r.delete).toHaveBeenCalledWith('q1');
    await expect(caso.execute('')).rejects.toThrow();
    expect(r.delete).toHaveBeenCalledTimes(1);
  });

  it('preparar y quitar: con sus dos ids', async () => {
    const r = sitios();
    const prepara = new ReserveSlotUseCase({ reservedSlotRepository: r });
    const quita = new RemoveSlotUseCase({ reservedSlotRepository: r });
    await prepara.execute('q1', 'p1');
    await quita.execute('q1', 'p1');
    expect(r.reserve).toHaveBeenCalledWith('q1', 'p1', null);
    await prepara.execute('q1', 'p2', 'A');
    expect(r.reserve).toHaveBeenLastCalledWith('q1', 'p2', 'A');
    // Rechazado aquí, sin mandar nada: el asistente no intenta deshacerlo
    await expect(prepara.execute('q1', 'p3', 'C')).rejects.toMatchObject({
      name: 'WizardSlotValidationError',
      noSeHizo: true,
    });
    await expect(prepara.execute('', 'p3')).rejects.toMatchObject({
      noSeHizo: true,
    });
    expect(r.remove).toHaveBeenCalledWith('q1', 'p1');
    await expect(prepara.execute('q1', '')).rejects.toThrow();
    await expect(quita.execute('', 'p1')).rejects.toThrow();
    expect(r.reserve).toHaveBeenCalledTimes(2);
    expect(r.remove).toHaveBeenCalledTimes(1);
  });

  it('confirmar: nombre recortado y barra obligatorios; nada más viaja', async () => {
    const r = sitios();
    const caso = new ConfirmSlotUseCase({ reservedSlotRepository: r });
    await caso.execute('q1', 'p1', {
      firstName: ' Juan ',
      lastName: ' ',
      teeColor: 'YELLOW',
      teeGender: 'MALE',
      team: null,
      telefono: '+34600111222',
    });
    expect(r.confirm).toHaveBeenCalledWith('q1', 'p1', {
      firstName: 'Juan',
      lastName: null,
      teeColor: 'YELLOW',
      teeGender: 'MALE',
      team: null,
    });
    await expect(
      caso.execute('q1', 'p1', { firstName: ' ', teeColor: 'Y' }),
    ).rejects.toThrow();
    await expect(
      caso.execute('q1', 'p1', { firstName: 'Juan' }),
    ).rejects.toThrow();
    await expect(
      caso.execute('', 'p1', { firstName: 'Juan', teeColor: 'Y' }),
    ).rejects.toThrow();
    expect(r.confirm).toHaveBeenCalledTimes(1);
  });
});
