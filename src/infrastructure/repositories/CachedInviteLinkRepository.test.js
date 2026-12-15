import { describe, it, expect, vi, beforeEach } from 'vitest';
import CachedInviteLinkRepository from './CachedInviteLinkRepository';

/**
 * Los enlaces personales en memoria por destino (ADR-067; revisión de
 * seguridad B4):
 *
 *   #   caso                                  | qué pasa
 *   ----|-------------------------------------|---------------------------------
 *   K1  el mismo destino otra vez           | sale de lo guardado
 *   K2  pasados 2 minutos                   | se vuelve a pedir
 *   K3  uno que falla                       | se olvida: se vuelve a pedir
 *   K4  una lista larga                     | como mucho tres a la vez
 *   K5  el de grupo y lo demás              | tal cual, sin guardar
 */
describe('CachedInviteLinkRepository', () => {
  let dentro;
  let reloj;
  let repo;
  beforeEach(() => {
    dentro = {
      getMine: vi.fn().mockResolvedValue({ url: 'u' }),
      preview: vi.fn().mockResolvedValue('v'),
      join: vi.fn().mockResolvedValue('j'),
      rotate: vi.fn().mockResolvedValue('r'),
      setApproval: vi.fn().mockResolvedValue('a'),
    };
    reloj = 0;
    repo = new CachedInviteLinkRepository(dentro, { ahora: () => reloj });
  });

  it('K1: uno por destino; el segundo sale de lo guardado', async () => {
    await repo.getMine('COMPETITION', 'c1', 'i1');
    await repo.getMine('COMPETITION', 'c1', 'i1');
    expect(dentro.getMine).toHaveBeenCalledTimes(1);
    expect(dentro.getMine).toHaveBeenCalledWith('COMPETITION', 'c1', 'i1');
    await repo.getMine('COMPETITION', 'c1', 'i2');
    expect(dentro.getMine).toHaveBeenCalledTimes(2);
  });

  it('K2: caduca a los dos minutos (si entró, se sabe)', async () => {
    await repo.getMine('QUICK_MATCH', 'q1', 'p1');
    reloj = 2 * 60 * 1000 - 1;
    await repo.getMine('QUICK_MATCH', 'q1', 'p1');
    expect(dentro.getMine).toHaveBeenCalledTimes(1);
    reloj = 2 * 60 * 1000;
    dentro.getMine.mockResolvedValue({ url: 'u', usedAt: 'ya' });
    await expect(repo.getMine('QUICK_MATCH', 'q1', 'p1')).resolves.toEqual({
      url: 'u',
      usedAt: 'ya',
    });
    expect(dentro.getMine).toHaveBeenCalledTimes(2);
  });

  it('K3: uno que falla se olvida', async () => {
    dentro.getMine
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValue({ url: 'u' });
    await expect(repo.getMine('QUICK_MATCH', 'q1', 'p1')).rejects.toThrow();
    await expect(repo.getMine('QUICK_MATCH', 'q1', 'p1')).resolves.toEqual({
      url: 'u',
    });
    expect(dentro.getMine).toHaveBeenCalledTimes(2);
  });

  it('K4: una lista larga, como mucho tres a la vez', async () => {
    const sueltas = [];
    dentro.getMine.mockImplementation(
      () =>
        new Promise((r) => {
          sueltas.push(() => r({ url: 'u' }));
        }),
    );
    const todas = [1, 2, 3, 4, 5].map((n) =>
      repo.getMine('COMPETITION', 'c1', `i${n}`),
    );
    await Promise.resolve();
    expect(dentro.getMine).toHaveBeenCalledTimes(3);
    sueltas[0]();
    await vi.waitFor(() => expect(dentro.getMine).toHaveBeenCalledTimes(4));
    sueltas[1]();
    sueltas[2]();
    await vi.waitFor(() => expect(dentro.getMine).toHaveBeenCalledTimes(5));
    sueltas[3]();
    sueltas[4]();
    await expect(Promise.all(todas)).resolves.toHaveLength(5);
  });

  it('K5: el de grupo y lo demás, tal cual y sin guardar', async () => {
    await repo.getMine('COMPETITION', 'c1');
    await repo.getMine('COMPETITION', 'c1', null);
    expect(dentro.getMine).toHaveBeenCalledTimes(2);
    expect(dentro.getMine).toHaveBeenLastCalledWith('COMPETITION', 'c1', null);
    await expect(repo.preview('t')).resolves.toBe('v');
    await expect(repo.join('t')).resolves.toBe('j');
    await expect(repo.rotate('l')).resolves.toBe('r');
    await expect(repo.setApproval('l', true)).resolves.toBe('a');
    expect(dentro.setApproval).toHaveBeenCalledWith('l', true);
  });

  it('K6: sacar otro de uno personal: el nuevo es el guardado de su sitio', async () => {
    await repo.getMine('QUICK_MATCH', 'q1', 'p1');
    const nuevo = {
      id: 'l2',
      url: 'n',
      targetKind: 'QUICK_MATCH',
      targetId: 'q1',
      personalFor: 'p1',
    };
    dentro.rotate.mockResolvedValueOnce(nuevo);
    await expect(repo.rotate('l1')).resolves.toBe(nuevo);
    await expect(repo.getMine('QUICK_MATCH', 'q1', 'p1')).resolves.toBe(nuevo);
    expect(dentro.getMine).toHaveBeenCalledTimes(1);
  });

  it('K7: olvidar un sitio (al liberarlo) solo olvida ese', async () => {
    await repo.getMine('QUICK_MATCH', 'q1', 'p1');
    await repo.getMine('QUICK_MATCH', 'q1', 'p2');
    repo.olvida('QUICK_MATCH', 'q1', 'p1');
    await repo.getMine('QUICK_MATCH', 'q1', 'p1');
    await repo.getMine('QUICK_MATCH', 'q1', 'p2');
    expect(dentro.getMine).toHaveBeenCalledTimes(3);
  });

  it('clear: empieza sin nada guardado', async () => {
    await repo.getMine('COMPETITION', 'c1', 'i1');
    repo.clear();
    await repo.getMine('COMPETITION', 'c1', 'i1');
    expect(dentro.getMine).toHaveBeenCalledTimes(2);
  });
});
