import { describe, it, expect } from 'vitest';
import {
  esUnDatoQueFaltaEnElPerfil,
  InviteLinkProblem,
  InviteLinkState,
  InviteTargetKind,
  esUnTokenDeEnlace,
} from './InviteLink';

/**
 * El token de un enlace de invitación (ADR-066 del backend): `b64url(id)` y
 * `b64url(mac)`, 22 caracteres cada uno, separados por un punto. Lo que no
 * tiene esa forma no se le pregunta a la API: «Este enlace no es válido».
 *
 *   #   | token                                    | ¿vale?
 *   ----|------------------------------------------|-------
 *   T1  | 22 + «.» + 22 del alfabeto base64url     | sí
 *   T2  | vacío, null, un número                   | no
 *   T3  | sin punto, con dos puntos                | no
 *   T4  | una parte de 21 o de 23                  | no
 *   T5  | caracteres fuera del alfabeto (+, /, =,  | no
 *       | espacio, %, barra)                       |
 */
const PARTE = 'AbCdEfGhIjKlMnOpQrSt-_';

describe('esUnTokenDeEnlace', () => {
  it('T1: dos partes de 22 del alfabeto base64url', () => {
    expect(PARTE).toHaveLength(22);
    expect(esUnTokenDeEnlace(`${PARTE}.${PARTE}`)).toBe(true);
  });

  it.each([[''], [null], [undefined], [42]])('T2: %p no vale', (t) => {
    expect(esUnTokenDeEnlace(t)).toBe(false);
  });

  it.each([[PARTE + PARTE], [`${PARTE}.${PARTE}.${PARTE}`]])(
    'T3: %s no vale',
    (t) => {
      expect(esUnTokenDeEnlace(t)).toBe(false);
    },
  );

  it.each([[`${PARTE.slice(1)}.${PARTE}`], [`${PARTE}.${PARTE}x`]])(
    'T4: %s no vale',
    (t) => {
      expect(esUnTokenDeEnlace(t)).toBe(false);
    },
  );

  it.each([['+'], ['/'], ['='], [' '], ['%']])('T5: con «%s» no vale', (c) => {
    expect(esUnTokenDeEnlace(`${PARTE.slice(1)}${c}.${PARTE}`)).toBe(false);
  });
});

describe('los valores del contrato', () => {
  it('tipos, estados y problemas, congelados y con la grafía de la API', () => {
    expect(InviteTargetKind).toEqual({
      COMPETITION: 'COMPETITION',
      QUICK_MATCH: 'QUICK_MATCH',
    });
    expect(InviteLinkState).toEqual({
      OPEN: 'OPEN',
      CLOSED: 'CLOSED',
      FULL: 'FULL',
      REVOKED: 'REVOKED',
      USED: 'USED',
      ALREADY_PLAYING: 'ALREADY_PLAYING',
    });
    expect(Object.keys(InviteLinkProblem).sort()).toEqual(
      [
        'ALREADY_PLAYING',
        'ALREADY_USED',
        'APPROVAL_NOT_SUPPORTED',
        'CLOSED',
        'FULL',
        'GENDER_REQUIRED',
        'HANDICAP_REQUIRED',
        'LIMIT_REACHED',
        'NOT_FOUND',
        'OFFLINE',
        'OWN_LINK',
        'RELOAD',
        'REVOKED',
        'SESSION_EXPIRED',
        'TEE_LOCKED',
        'INVALID_TEE',
        'TERMS_PENDING',
        'TOO_MANY_REQUESTS',
        'UNKNOWN',
      ].sort(),
    );
    expect(Object.isFrozen(InviteLinkProblem)).toBe(true);
    expect(Object.isFrozen(InviteLinkState)).toBe(true);
    expect(Object.isFrozen(InviteTargetKind)).toBe(true);
  });
});

describe('esUnDatoQueFaltaEnElPerfil', () => {
  it('el género y el hándicap, y nada más', () => {
    expect(
      Object.values(InviteLinkProblem).filter(esUnDatoQueFaltaEnElPerfil),
    ).toEqual(['GENDER_REQUIRED', 'HANDICAP_REQUIRED']);
    expect(esUnDatoQueFaltaEnElPerfil(undefined)).toBe(false);
  });
});
