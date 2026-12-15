import { describe, it, expect, vi, beforeEach } from 'vitest';

const pide = vi.hoisted(() => vi.fn());
vi.mock('../../composition/enlacesDeInvitacion', () => ({
  getMyInviteLinkUseCase: { execute: (...a) => pide(...a) },
}));

const { enlacePersonal, olvidaLosEnlaces } =
  await import('./enlacesPersonales');

// Los enlaces personales en memoria por destino (ADR-067): una vez por
// destino en la sesión, y de tres en tres
describe('enlacePersonal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    olvidaLosEnlaces();
  });

  it('uno por destino: el segundo sale de lo guardado', async () => {
    pide.mockResolvedValue({ url: 'u' });
    await enlacePersonal('COMPETITION', 'c1', 'i1');
    await enlacePersonal('COMPETITION', 'c1', 'i1');
    expect(pide).toHaveBeenCalledTimes(1);
    expect(pide).toHaveBeenCalledWith('COMPETITION', 'c1', 'i1');
    await enlacePersonal('COMPETITION', 'c1', 'i2');
    expect(pide).toHaveBeenCalledTimes(2);
  });

  it('uno que falla se olvida: se vuelve a pedir', async () => {
    pide.mockRejectedValueOnce(new Error('x')).mockResolvedValue({ url: 'u' });
    await expect(enlacePersonal('QUICK_MATCH', 'q1', 'p1')).rejects.toThrow();
    await expect(enlacePersonal('QUICK_MATCH', 'q1', 'p1')).resolves.toEqual({
      url: 'u',
    });
    expect(pide).toHaveBeenCalledTimes(2);
  });

  it('una lista larga: como mucho tres a la vez', async () => {
    const sueltas = [];
    pide.mockImplementation(
      () =>
        new Promise((r) => {
          sueltas.push(() => r({ url: 'u' }));
        }),
    );
    const todas = [1, 2, 3, 4, 5].map((n) =>
      enlacePersonal('COMPETITION', 'c1', `i${n}`),
    );
    await Promise.resolve();
    expect(pide).toHaveBeenCalledTimes(3);
    sueltas[0]();
    await vi.waitFor(() => expect(pide).toHaveBeenCalledTimes(4));
    sueltas[1]();
    sueltas[2]();
    await vi.waitFor(() => expect(pide).toHaveBeenCalledTimes(5));
    sueltas[3]();
    sueltas[4]();
    await expect(Promise.all(todas)).resolves.toHaveLength(5);
  });
});
