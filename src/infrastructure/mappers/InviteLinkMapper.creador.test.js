import { describe, it, expect } from 'vitest';
import { aEnlaceDelCreador, problemaDelError } from './InviteLinkMapper';

/**
 * El enlace visto por su creador (ADR-066): `POST /invite-links`, `/rotate` y
 * `/approval` devuelven lo mismo (y la aprobación, cuántas entraron).
 *
 *   #   | caso                                               | qué sale
 *   ----|----------------------------------------------------|-----------------------
 *   C1  | respuesta completa                                 | solo id, url, aprobación
 *       |                                                    | y cuántas entraron (nada del token)
 *   C2  | sin requires_approval ni approved_count            | false y 0
 *   C3  | approved_count raro (texto, negativo)              | 0
 *   C4  | 429 INVITE_LINK_LIMIT_REACHED                      | LIMIT_REACHED
 *   C5  | 429 del limitador (sin código)                     | TOO_MANY_REQUESTS
 *   C6  | 422 INVITE_LINK_APPROVAL_NOT_SUPPORTED             | APPROVAL_NOT_SUPPORTED
 *   C7  | 422 con otro código                                | UNKNOWN
 */
const deLaApi = (status, data = {}) =>
  Object.assign(new Error('x'), {
    status,
    errorCode: data.error_code ?? null,
    data,
    deLaApi: true,
  });

describe('aEnlaceDelCreador', () => {
  it('C1: a camelCase', () => {
    expect(
      aEnlaceDelCreador({
        id: 'l1',
        target_kind: 'COMPETITION',
        target_id: 'c1',
        token: 'tok',
        url: 'https://www.comebackgolf.com/i/tok',
        created_at: '2026-12-10T10:00:00Z',
        requires_approval: true,
        approved_count: 3,
      }),
    ).toEqual({
      id: 'l1',
      url: 'https://www.comebackgolf.com/i/tok',
      requiresApproval: true,
      approvedCount: 3,
      personalFor: null,
      usedAt: null,
    });
  });

  it('C2: lo que falta, apagado y 0', () => {
    const enlace = aEnlaceDelCreador({ id: 'l1', url: 'u', token: 't' });
    expect(enlace.requiresApproval).toBe(false);
    expect(enlace.approvedCount).toBe(0);
  });

  it.each([['3'], [-1], [1.5], [null]])('C3: approved_count %p es 0', (n) => {
    expect(aEnlaceDelCreador({ approved_count: n }).approvedCount).toBe(0);
  });
});

describe('problemaDelError del creador', () => {
  it('C4: el tope de enlaces del día', () => {
    expect(
      problemaDelError(
        deLaApi(429, { error_code: 'INVITE_LINK_LIMIT_REACHED' }),
      ),
    ).toBe('LIMIT_REACHED');
  });

  it('C5: el limitador, sin código', () => {
    expect(problemaDelError(deLaApi(429))).toBe('TOO_MANY_REQUESTS');
  });

  it('C6: aprobar en un enlace que no lo admite', () => {
    expect(
      problemaDelError(
        deLaApi(422, {
          error_code: 'INVITE_LINK_APPROVAL_NOT_SUPPORTED',
          reason: 'PUBLIC_TOURNAMENT',
        }),
      ),
    ).toBe('APPROVAL_NOT_SUPPORTED');
  });

  it('C7: otro 422', () => {
    expect(problemaDelError(deLaApi(422, { error_code: 'X' }))).toBe('UNKNOWN');
  });
});
