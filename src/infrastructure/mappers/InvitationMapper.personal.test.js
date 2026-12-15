import { describe, it, expect } from 'vitest';
import InvitationMapper from './InvitationMapper';
import InvitationAssembler from '../../application/assemblers/InvitationAssembler';
import { conExtras } from './conExtras';

// La invitación personal de un torneo (ADR-067; R11): solo con el nombre, sin
// correo ni cuenta hasta que alguien entra con su enlace. Antes, el mapper y
// la entidad lanzaban y la página quedaba en blanco
const personal = (extra = {}) => ({
  id: 'i1',
  competition_id: 'c1',
  competition_name: 'Copa',
  inviter_id: 'u1',
  inviter_name: 'Ana',
  invitee_email: null,
  invitee_user_id: null,
  invitee_name: 'Juan',
  status: 'PENDING',
  expires_at: '2026-12-30T10:00:00Z',
  created_at: '2026-12-15T10:00:00Z',
  updated_at: '2026-12-15T10:00:00Z',
  ...extra,
});

describe('InvitationMapper · invitación personal (sin correo)', () => {
  it('la entidad guarda su nombre (el que valida)', () => {
    expect(InvitationMapper.toDomain(personal()).inviteeName).toBe('Juan');
    expect(
      InvitationMapper.toDomain(personal({ invitee_email: 'a@b.es' }))
        .inviteeName,
    ).toBe('Juan');
  });

  it('se lee, y la lista la nombra por su nombre', () => {
    const apiData = personal();
    const { entity, extras } = conExtras(
      InvitationMapper.toDomain(apiData),
      apiData,
    );
    const dto = InvitationAssembler.toSimpleDTO(entity, extras);
    expect(dto).toMatchObject({
      id: 'i1',
      inviteeEmail: null,
      inviteeUserId: null,
      inviteeName: 'Juan',
      isPending: true,
    });
  });

  it('atada a quien entró: con su cuenta y sin correo', () => {
    expect(
      InvitationMapper.toDomain(personal({ invitee_user_id: 'u9' }))
        .inviteeUserId,
    ).toBe('u9');
  });

  it('sin correo, ni cuenta, ni nombre: sigue sin valer', () => {
    expect(() =>
      InvitationMapper.toDomain(personal({ invitee_name: null })),
    ).toThrow();
  });

  it('una lista con una personal no se cae entera', () => {
    expect(
      InvitationMapper.toDomainMany([
        personal(),
        personal({ id: 'i2', invitee_email: 'x@y.es', invitee_name: null }),
      ]),
    ).toHaveLength(2);
  });
});
