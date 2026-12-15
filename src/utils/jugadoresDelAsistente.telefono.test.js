import { describe, it, expect } from 'vitest';
import { jugadorInvitado } from './jugadoresDelAsistente';

// El teléfono de la agenda solo va con quien se invita por WhatsApp (R1-R5)
describe('jugadorInvitado · el teléfono', () => {
  it('invitado por WhatsApp: lo lleva', () => {
    expect(
      jugadorInvitado({
        firstName: 'Juan',
        lastName: null,
        reservedForLink: true,
        telefono: '+34 600',
      }).telefono,
    ).toBe('+34 600');
  });

  it('a mano: no, aunque se lo pasen', () => {
    expect(
      jugadorInvitado({
        firstName: 'Ana',
        lastName: 'Gil',
        reservedForLink: false,
        telefono: '+34 600',
      }),
    ).not.toHaveProperty('telefono');
  });

  it('por WhatsApp sin teléfono: no lo lleva', () => {
    expect(
      jugadorInvitado({ firstName: 'Juan', reservedForLink: true }),
    ).not.toHaveProperty('telefono');
  });
});
