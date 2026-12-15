import { describe, it, expect, vi } from 'vitest';
import { eligeDeLaAgenda, hayAgenda } from './compartirEnlace';

const conAgenda = (resultado) => ({
  contacts: {
    select: vi.fn(() =>
      resultado instanceof Error
        ? Promise.reject(resultado)
        : Promise.resolve(resultado),
    ),
  },
});

describe('la agenda del teléfono (Contact Picker)', () => {
  it('hay agenda solo con contacts.select', () => {
    expect(hayAgenda(conAgenda([]))).toBe(true);
    expect(hayAgenda({})).toBe(false);
    expect(hayAgenda({ contacts: {} })).toBe(false);
    expect(hayAgenda(undefined)).toBe(false);
  });

  it('pide un solo contacto, con nombre y teléfono', async () => {
    const nav = conAgenda([
      { name: ['Juan Pérez Gil'], tel: ['+34 600 11 22 33', '+34 911'] },
    ]);
    // Entero en el nombre: no se adivina dónde empiezan los apellidos
    await expect(eligeDeLaAgenda(nav)).resolves.toEqual({
      firstName: 'Juan Pérez Gil',
      lastName: '',
      telefono: '+34 600 11 22 33',
    });
    expect(nav.contacts.select).toHaveBeenCalledWith(['name', 'tel'], {
      multiple: false,
    });
  });

  it('sin teléfono, el nombre solo', async () => {
    await expect(
      eligeDeLaAgenda(conAgenda([{ name: ['Ana'], tel: [] }])),
    ).resolves.toEqual({ firstName: 'Ana', lastName: '', telefono: null });
  });

  it('B2: un nombre largo se recorta a lo que cabe en el campo (100)', async () => {
    const largo = `${'a'.repeat(99)} ${'b'.repeat(50)}`;
    const elegido = await eligeDeLaAgenda(
      conAgenda([{ name: [`  ${largo}`], tel: [] }]),
    );
    expect(elegido.firstName).toBe('a'.repeat(99));
    const justo = await eligeDeLaAgenda(
      conAgenda([{ name: ['c'.repeat(100)], tel: [] }]),
    );
    expect(justo.firstName).toHaveLength(100);
  });

  it.each([
    ['cancelado', []],
    ['sin nombre', [{ name: [], tel: ['+34 600'] }]],
    ['nombre en blanco', [{ name: ['  '], tel: [] }]],
    ['el navegador no deja', new Error('no')],
  ])('%s: null', async (_caso, resultado) => {
    await expect(eligeDeLaAgenda(conAgenda(resultado))).resolves.toBeNull();
  });
});
