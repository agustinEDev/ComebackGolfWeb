import { describe, it, expect } from 'vitest';
import User from './User';

const base = {
  id: 'u1',
  email: 'lucas@example.com',
  first_name: 'Lucas',
  last_name: 'Prado-Torres Calvo',
};

describe('User · la ficha federativa (23 dic 2026)', () => {
  it('E1: sin ficha ni aviso, que es lo que manda una API anterior', () => {
    const usuario = new User(base);
    expect(usuario.rfegLicence).toBeNull();
    expect(usuario.rfegRecordPending).toBe(false);
  });

  it('E2: guarda la licencia confirmada y el aviso pendiente', () => {
    const usuario = new User({
      ...base,
      rfeg_licence: 'GC01234567',
      rfeg_record_pending: true,
    });
    expect(usuario.rfegLicence).toBe('GC01234567');
    expect(usuario.rfegRecordPending).toBe(true);
  });

  it.each([['true'], [1], [null], [undefined]])(
    'E3: el aviso solo está pendiente con un true de verdad (%j)',
    (valor) => {
      expect(
        new User({ ...base, rfeg_record_pending: valor }).rfegRecordPending,
      ).toBe(false);
    },
  );

  it('E4: la licencia no sale en lo que se persiste', () => {
    const plano = new User({
      ...base,
      rfeg_licence: 'GC01234567',
      rfeg_record_pending: true,
    }).toPersistence();
    expect(JSON.stringify(plano)).not.toContain('GC01234567');
    expect(plano).not.toHaveProperty('rfeg_licence');
  });
});
