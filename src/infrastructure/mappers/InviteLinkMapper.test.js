import { describe, it, expect } from 'vitest';
import {
  aEnlaceDelCreador,
  aResultadoDeEntrada,
  aVistaPrevia,
  problemaDelError,
} from './InviteLinkMapper';

/**
 * Lo que dice la API de un enlace (ADR-066), a camelCase y a un problema con
 * nombre. Tabla de los errores:
 *
 *   #   | respuesta                                      | problema
 *   ----|------------------------------------------------|------------------
 *   E1  | 404 de la API (INVITE_LINK_NOT_FOUND)          | NOT_FOUND
 *   E2  | 404 que no es de la API (un proxy, un portal)  | UNKNOWN
 *   E3  | 409 INVITE_LINK_NOT_AVAILABLE + cada `reason`  | ese reason
 *   E4  | 409 con un reason que no se conoce, o sin él   | UNKNOWN
 *   E5  | 400 GENDER_REQUIRED / HANDICAP_REQUIRED        | el mismo
 *   E6  | 400 con otro código                            | UNKNOWN
 *   E7  | 429 (de slowapi, sin código)                   | TOO_MANY_REQUESTS
 *   E8  | 500, otro fallo sin status, null               | UNKNOWN
 *   E12 | sin red (`sinConexion` de apiRequest)          | OFFLINE
 *   E13 | un TypeError sin esa marca (fallo del código)  | UNKNOWN
 *   E9  | 401 (la sesión caducó y no se pudo renovar)    | SESSION_EXPIRED
 *   E10 | 403 (CSRF que no se recuperó)                  | RELOAD
 *   E11 | 422 (validación)                               | UNKNOWN
 */
const deLaApi = (status, data = {}) =>
  Object.assign(new Error('x'), {
    status,
    errorCode: data.error_code ?? null,
    data,
    deLaApi: true,
  });

describe('aVistaPrevia', () => {
  it('pasa la vista previa a camelCase, con lo del enlace personal (ADR-067)', () => {
    expect(
      aVistaPrevia({
        target_kind: 'QUICK_MATCH',
        inviter_name: 'Ana',
        target_name: null,
        date: '2026-12-20',
        course_name: 'La Reserva',
        format: 'FOURBALL',
        free_places: null,
        state: 'OPEN',
        token: 'tok',
        requires_approval: false,
        personal: true,
        tee_color: 'YELLOW',
        tee_gender: 'MALE',
        tee_editable: true,
      }),
    ).toEqual({
      targetKind: 'QUICK_MATCH',
      inviterName: 'Ana',
      targetName: null,
      date: '2026-12-20',
      courseName: 'La Reserva',
      format: 'FOURBALL',
      freePlaces: null,
      state: 'OPEN',
      token: 'tok',
      requiresApproval: false,
      personal: true,
      teeColor: 'YELLOW',
      teeGender: 'MALE',
      teeEditable: true,
    });
  });

  it('uno anulado trae solo su tipo, su estado y el token: lo demás, vacío', () => {
    expect(
      aVistaPrevia({
        target_kind: 'COMPETITION',
        state: 'REVOKED',
        token: 't',
      }),
    ).toEqual({
      targetKind: 'COMPETITION',
      inviterName: null,
      targetName: null,
      date: null,
      courseName: null,
      format: null,
      freePlaces: null,
      state: 'REVOKED',
      token: 't',
      requiresApproval: false,
      personal: false,
      teeColor: null,
      teeGender: null,
      teeEditable: false,
    });
  });

  it.each([
    ['requires_approval', 'requiresApproval'],
    ['personal', 'personal'],
    ['tee_editable', 'teeEditable'],
  ])('%s solo vale si es true (no una cadena)', (deLaApi, nuestro) => {
    expect(
      aVistaPrevia({ state: 'OPEN', token: 't', [deLaApi]: 'true' })[nuestro],
    ).toBe(false);
  });

  it('ya no lleva la lista de huecos («¿Eres Juan?» se quitó)', () => {
    expect(
      aVistaPrevia({
        state: 'OPEN',
        token: 't',
        reserved_slots: [{ participant_id: 'p1', name: 'Juan P.' }],
      }),
    ).not.toHaveProperty('reservedSlots');
  });
});

describe('aEnlaceDelCreador', () => {
  it('el personal dice de quién es y si ya se usó', () => {
    expect(
      aEnlaceDelCreador({
        id: 'l1',
        url: 'https://x/i/t',
        requires_approval: false,
        personal_for: 'p9',
        used_at: '2026-12-15T10:00:00Z',
      }),
    ).toEqual({
      id: 'l1',
      url: 'https://x/i/t',
      requiresApproval: false,
      approvedCount: 0,
      personalFor: 'p9',
      usedAt: '2026-12-15T10:00:00Z',
    });
  });

  it('el de grupo, sin ellos', () => {
    expect(aEnlaceDelCreador({ id: 'l1', url: 'u' })).toMatchObject({
      personalFor: null,
      usedAt: null,
    });
  });
});

describe('aResultadoDeEntrada', () => {
  it('dónde entró, si ya estaba y si es una solicitud', () => {
    expect(
      aResultadoDeEntrada({
        target_kind: 'COMPETITION',
        target_id: 'c1',
        already_in: false,
        pending_approval: true,
      }),
    ).toEqual({
      targetKind: 'COMPETITION',
      targetId: 'c1',
      alreadyIn: false,
      pendingApproval: true,
    });
  });

  it('sin pending_approval, no es una solicitud', () => {
    expect(
      aResultadoDeEntrada({
        target_kind: 'QUICK_MATCH',
        target_id: 'q1',
        already_in: true,
      }).pendingApproval,
    ).toBe(false);
  });
});

describe('problemaDelError', () => {
  it('E1: 404 de la API', () => {
    expect(
      problemaDelError(deLaApi(404, { error_code: 'INVITE_LINK_NOT_FOUND' })),
    ).toBe('NOT_FOUND');
  });

  it('E2: 404 que no viene de la API', () => {
    const e = deLaApi(404);
    e.deLaApi = false;
    expect(problemaDelError(e)).toBe('UNKNOWN');
  });

  it.each([
    'CLOSED',
    'FULL',
    'REVOKED',
    'OWN_LINK',
    'ALREADY_USED',
    'ALREADY_PLAYING',
  ])('E3: 409 con reason %s', (reason) => {
    expect(
      problemaDelError(
        deLaApi(409, { error_code: 'INVITE_LINK_NOT_AVAILABLE', reason }),
      ),
    ).toBe(reason);
  });

  it.each([
    [{ error_code: 'INVITE_LINK_NOT_AVAILABLE', reason: 'RARO' }],
    [{ error_code: 'INVITE_LINK_NOT_AVAILABLE' }],
    [{ error_code: 'OTRO', reason: 'FULL' }],
  ])('E4: 409 sin un reason conocido (%o)', (data) => {
    expect(problemaDelError(deLaApi(409, data))).toBe('UNKNOWN');
  });

  it.each(['GENDER_REQUIRED', 'HANDICAP_REQUIRED'])('E5: 400 %s', (codigo) => {
    expect(problemaDelError(deLaApi(400, { error_code: codigo }))).toBe(codigo);
  });

  it('E6: 400 con otro código', () => {
    expect(problemaDelError(deLaApi(400, { error_code: 'FULL' }))).toBe(
      'UNKNOWN',
    );
  });

  it('E7: 429', () => {
    expect(problemaDelError(deLaApi(429))).toBe('TOO_MANY_REQUESTS');
  });

  it('E9: 401', () => {
    expect(problemaDelError(deLaApi(401))).toBe('SESSION_EXPIRED');
  });

  it('E10: 403', () => {
    expect(
      problemaDelError(deLaApi(403, { error_code: 'CSRF_TOKEN_INVALID' })),
    ).toBe('RELOAD');
  });

  it('E12: el status puede venir en error.response', () => {
    expect(problemaDelError({ response: { status: 429 }, deLaApi: true })).toBe(
      'TOO_MANY_REQUESTS',
    );
    expect(problemaDelError({ response: { status: 401 } })).toBe(
      'SESSION_EXPIRED',
    );
  });

  it('E13: el error de CSRF de apiRequest, sin status', () => {
    const e = Object.assign(new Error('CSRF validation failed.'), {
      errorCode: 'CSRF_VALIDATION_FAILED',
      mensajeTecnico: true,
    });
    expect(problemaDelError(e)).toBe('RELOAD');
  });

  it('E14: 403 por los Términos sin aceptar', () => {
    expect(
      problemaDelError(deLaApi(403, { error_code: 'TERMS_NOT_ACCEPTED' })),
    ).toBe('TERMS_PENDING');
  });

  it('E11: 422', () => {
    expect(problemaDelError(deLaApi(422))).toBe('UNKNOWN');
  });

  it.each([[deLaApi(500)], [new Error('red')], [null]])('E8: %o', (e) => {
    expect(problemaDelError(e)).toBe('UNKNOWN');
  });

  it('E12: sin red (marcado por apiRequest), OFFLINE', () => {
    expect(
      problemaDelError(
        Object.assign(new TypeError('x'), { sinConexion: true }),
      ),
    ).toBe('OFFLINE');
  });

  it('E13: un TypeError sin la marca (un fallo del código) no es sin red', () => {
    expect(problemaDelError(new TypeError('x.y is undefined'))).toBe('UNKNOWN');
  });
});

describe('problemaDelError · la barra al entrar (ADR-067)', () => {
  it('409 TEE_LOCKED: la partida ya empezó', () => {
    expect(problemaDelError(deLaApi(409, { error_code: 'TEE_LOCKED' }))).toBe(
      'TEE_LOCKED',
    );
  });

  it('422 INVALID_TEE: esa barra no es del campo', () => {
    expect(problemaDelError(deLaApi(422, { error_code: 'INVALID_TEE' }))).toBe(
      'INVALID_TEE',
    );
  });

  it('el reason SLOT_TAKEN (del «¿Eres Juan?» que se quitó) ya no es un problema propio', () => {
    expect(
      problemaDelError(
        deLaApi(409, {
          error_code: 'INVITE_LINK_NOT_AVAILABLE',
          reason: 'SLOT_TAKEN',
        }),
      ),
    ).toBe('UNKNOWN');
  });
});
