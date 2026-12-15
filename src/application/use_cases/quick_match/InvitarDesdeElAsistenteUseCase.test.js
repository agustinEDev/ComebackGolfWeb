import { describe, it, expect, vi } from 'vitest';
import InvitarDesdeElAsistenteUseCase from './InvitarDesdeElAsistenteUseCase';

/**
 * Invitar por WhatsApp desde el asistente (ADR-067): guardar la partida sin
 * empezar, preparar y confirmar el sitio de cada invitado, quitarlo y borrar
 * la partida al cancelar. Cada paso exige lo suyo antes de pedir nada.
 */
const repo = () => ({
  guardaLaPartida: vi.fn().mockResolvedValue(undefined),
  preparaUnSitio: vi.fn().mockResolvedValue(undefined),
  confirmaElSitio: vi.fn().mockResolvedValue(undefined),
  quitaElSitio: vi.fn().mockResolvedValue(undefined),
  borraLaPartida: vi.fn().mockResolvedValue(undefined),
});
const con = (r) =>
  new InvitarDesdeElAsistenteUseCase({ asistenteRepository: r });

describe('InvitarDesdeElAsistenteUseCase', () => {
  it('necesita su repositorio', () => {
    expect(() => new InvitarDesdeElAsistenteUseCase({})).toThrow();
  });

  it('guardar: con su id y su campo', async () => {
    const r = repo();
    await con(r).guardaLaPartida({ quickMatchId: 'q1', golfCourseId: 'c1' });
    expect(r.guardaLaPartida).toHaveBeenCalledWith({
      quickMatchId: 'q1',
      golfCourseId: 'c1',
    });
    await expect(
      con(r).guardaLaPartida({ quickMatchId: 'q1' }),
    ).rejects.toThrow();
    await expect(
      con(r).guardaLaPartida({ golfCourseId: 'c1' }),
    ).rejects.toThrow();
    expect(r.guardaLaPartida).toHaveBeenCalledTimes(1);
  });

  it('preparar, quitar y borrar: con sus ids', async () => {
    const r = repo();
    const uc = con(r);
    await uc.preparaUnSitio('q1', 'p1');
    await uc.quitaElSitio('q1', 'p1');
    await uc.borraLaPartida('q1');
    expect(r.preparaUnSitio).toHaveBeenCalledWith('q1', 'p1');
    expect(r.quitaElSitio).toHaveBeenCalledWith('q1', 'p1');
    expect(r.borraLaPartida).toHaveBeenCalledWith('q1');
    await expect(uc.preparaUnSitio('q1', '')).rejects.toThrow();
    await expect(uc.quitaElSitio('', 'p1')).rejects.toThrow();
    await expect(uc.borraLaPartida('')).rejects.toThrow();
  });

  it('confirmar: nombre recortado y barra obligatorios', async () => {
    const r = repo();
    await con(r).confirmaElSitio('q1', 'p1', {
      firstName: ' Juan ',
      lastName: ' ',
      teeColor: 'YELLOW',
      teeGender: 'MALE',
      team: null,
    });
    expect(r.confirmaElSitio).toHaveBeenCalledWith('q1', 'p1', {
      firstName: 'Juan',
      lastName: null,
      teeColor: 'YELLOW',
      teeGender: 'MALE',
      team: null,
    });
    await expect(
      con(r).confirmaElSitio('q1', 'p1', { firstName: ' ', teeColor: 'Y' }),
    ).rejects.toThrow();
    await expect(
      con(r).confirmaElSitio('q1', 'p1', { firstName: 'Juan' }),
    ).rejects.toThrow();
    expect(r.confirmaElSitio).toHaveBeenCalledTimes(1);
  });
});
