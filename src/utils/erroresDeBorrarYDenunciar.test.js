import { describe, it, expect } from 'vitest';
import es from '../i18n/locales/es/common.json';
import en from '../i18n/locales/en/common.json';
import {
  bloqueosDelBorrado,
  claveDelPapel,
  esCuentaYaEliminada,
  claveDelErrorAlEliminar,
  claveDelErrorAlPedirElCodigo,
  claveDelErrorAlDenunciar,
} from './erroresDeBorrarYDenunciar';

/**
 * Qué se dice cuando falla eliminar la cuenta o denunciar (1 dic 2026). Por el
 * `errorCode` de la API y, si no lo trae, por el estado.
 *
 * Y lo que impide eliminar la cuenta (2 dic 2026), del 409
 * `ACCOUNT_IN_ACTIVE_COMPETITION` (`data.blocking`):
 *
 *   #   | entrada                                   | sale
 *   ----|-------------------------------------------|----------------------------------------
 *   L1  | otro fallo (401, 409 sin ese código, nada) | null: no es esto
 *   L2  | competición con id, nombre y papel        | /competitions/{id}, su nombre, su papel
 *   L3  | partida rápida (nombre = día ISO)         | /quick-matches/{id}/scoring,
 *       |                                           | «Partida rápida del» + día en el idioma
 *   L3b | partida con fecha y hora ISO (con huso)   | solo el día, en el idioma y el huso de
 *       |                                           | quien mira (2 dic: la API manda la hora)
 *   L3c | 23:30 en UTC-5                            | el día del huso de quien mira
 *   L3d | idioma que `Intl` no entiende («es_ES»)  | el del navegador, sin romper
 *   L3e | forma de fecha y hora pero imposible      | el nombre tal cual
 *   L4  | partida con un nombre que no es un día    | el nombre tal cual
 *   L5  | sin nombre                                | «Una competición» / «Una partida rápida»
 *   L6  | sin id                                    | sin enlace
 *   L7  | tipo que no se conoce                     | sin enlace; su nombre o «Algo en juego»
 *   L8  | sin `blocking`, o no es una lista         | lista vacía (el aviso sale igual)
 *   L9  | elementos que no son objetos              | se saltan
 *   L10 | id con caracteres raros                   | escapado en la ruta
 *   L11 | la misma cosa dos veces                   | claves distintas (las de React)
 *   R1  | cada papel conocido de cada tipo          | su clave (también `requested`, la
 *       |                                           | solicitud pendiente, e `invited`, la
 *       |                                           | invitación sin responder)
 *   R2  | papel desconocido, o de otro tipo         | «unknown»
 *   R3  | tipo o papel `constructor`, `toString`…   | sin romper (Object.hasOwn): un tipo así
 *       |                                           | es desconocido; un papel así, «unknown»
 *   Y1  | ya eliminada: 409 ACCOUNT_ANONYMIZED      | sí, en cualquier acción
 *   Y2  | 404 de la API (`deLaApi`) al eliminar     | sí; al editar o reactivar, no
 *   Y3  | 404 que no es de la API (proxy, portal)   | no: el texto de error de siempre
 *   K1  | cada clave que puede salir                | existe en es y en en
 */
const fallo = (status, errorCode = null, extra = {}) =>
  Object.assign(new Error('x'), { status, errorCode, ...extra });
const sinRed = Object.assign(new TypeError('sin red'), { sinConexion: true });

describe('al eliminar la cuenta', () => {
  it.each([
    [
      'E1',
      fallo(401, 'CURRENT_PASSWORD_INCORRECT'),
      'edit.linkedAccounts.wrongPassword',
    ],
    // La contraseña de esta ruta es lo único que da un 401 que llega aquí: el de
    // token se refresca o cierra la sesión antes
    ['E2', fallo(401), 'edit.linkedAccounts.wrongPassword'],
    [
      'E3',
      fallo(400, 'INVALID_DELETION_CODE'),
      'deleteAccount.errors.invalidCode',
    ],
    [
      'E4',
      fallo(403, 'ADMIN_CANNOT_DELETE_OWN_ACCOUNT'),
      'deleteAccount.errors.admin',
    ],
    [
      'E4b',
      fallo(400, 'CONFIRMATION_METHOD_MISMATCH'),
      'deleteAccount.errors.methodMismatch',
    ],
    ['E5', fallo(429), 'deleteAccount.errors.tooMany'],
    ['E6', sinRed, 'common:sinConexion.mensaje'],
    ['E7', fallo(500), 'deleteAccount.errors.generic'],
    ['E8', fallo(403, 'OTRA_COSA'), 'deleteAccount.errors.generic'],
    ['E9', new Error('a mano'), 'deleteAccount.errors.generic'],
  ])('%s', (_caso, error, clave) => {
    expect(claveDelErrorAlEliminar(error)).toBe(clave);
  });
});

describe('al pedir el código', () => {
  it.each([
    ['C1', fallo(429), 'deleteAccount.errors.tooManyCodes'],
    [
      'C2',
      fallo(400, 'ACCOUNT_HAS_PASSWORD'),
      'deleteAccount.errors.hasPassword',
    ],
    [
      'C2b',
      fallo(403, 'ADMIN_CANNOT_DELETE_OWN_ACCOUNT'),
      'deleteAccount.errors.admin',
    ],
    ['C3', sinRed, 'common:sinConexion.mensaje'],
    ['C4', fallo(500), 'deleteAccount.errors.codeNotSent'],
  ])('%s', (_caso, error, clave) => {
    expect(claveDelErrorAlPedirElCodigo(error)).toBe(clave);
  });
});

describe('al denunciar', () => {
  it.each([
    ['D1', fallo(429, 'REPORT_LIMIT_REACHED'), 'report.errors.limit'],
    // Un 429 sin el código es el límite por minuto, no el de denuncias del día (CodeRabbit)
    ['D2', fallo(429), 'common:demasiadasPeticiones'],
    ['D3', fallo(400, 'CANNOT_REPORT_YOURSELF'), 'report.errors.yourself'],
    ['D4', fallo(404), 'report.errors.notFound'],
    ['D5', fallo(422), 'report.errors.invalid'],
    ['D6', sinRed, 'common:sinConexion.mensaje'],
    ['D7', fallo(500), 'report.errors.generic'],
  ])('%s', (_caso, error, clave) => {
    expect(claveDelErrorAlDenunciar(error)).toBe(clave);
  });
});

const enJuego = (blocking) =>
  fallo(409, 'ACCOUNT_IN_ACTIVE_COMPETITION', {
    data: blocking === undefined ? {} : { blocking },
  });
const P = 'common:accountBlocking';

describe('lo que impide eliminar la cuenta', () => {
  it.each([
    ['401', fallo(401, 'CURRENT_PASSWORD_INCORRECT')],
    [
      '409 de otra cosa',
      fallo(409, 'ACCOUNT_ANONYMIZED', { data: { blocking: [] } }),
    ],
    ['sin red', sinRed],
    ['nada', undefined],
  ])('L1: %s no es esto', (_c, error) => {
    expect(bloqueosDelBorrado(error, 'es')).toBeNull();
  });

  it('L2: una competición lleva a su página, con su nombre y su papel', () => {
    expect(
      bloqueosDelBorrado(
        enJuego([
          {
            type: 'competition',
            id: 'c1',
            name: 'Copa de Otoño',
            role: 'captain',
          },
        ]),
        'es',
      ),
    ).toEqual([
      {
        clave: 'competition-c1-0',
        ruta: '/competitions/c1',
        texto: {
          clave: `${P}.item.competition`,
          valores: { name: 'Copa de Otoño' },
        },
        papel: `${P}.role.captain`,
      },
    ]);
  });

  it.each([
    ['es', '1 de diciembre de 2026'],
    ['en', 'December 1, 2026'],
  ])('L3 (%s): una partida rápida, con su día en el idioma', (idioma, dia) => {
    const [partida] = bloqueosDelBorrado(
      enJuego([
        { type: 'quick_match', id: 'q1', name: '2026-12-01', role: 'creator' },
      ]),
      idioma,
    );
    expect(partida.ruta).toBe('/quick-matches/q1/scoring');
    expect(partida.texto).toEqual({
      clave: `${P}.item.quickMatch`,
      valores: { date: dia },
    });
    expect(partida.papel).toBe(`${P}.role.creator`);
  });

  it.each([
    ['es', '2026-12-01T18:30:00+01:00'],
    ['en', '2026-12-01T18:30:00+01:00'],
    ['es', '2026-12-01T23:30:00Z'],
    ['en', '2026-06-15T09:00:00.123456+02:00'],
  ])('L3b (%s): %s → solo el día, en el huso de quien mira', (idioma, iso) => {
    const [partida] = bloqueosDelBorrado(
      enJuego([{ type: 'quick_match', id: 'q1', name: iso, role: 'player' }]),
      idioma,
    );
    // El día de ese instante en el huso de este equipo, sin la hora
    const esperado = new Date(iso).toLocaleDateString(idioma, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    expect(partida.texto.valores).toEqual({ date: esperado });
    expect(partida.texto.valores.date).not.toMatch(/T|:/);
  });

  it('L3c: el día sale del huso de quien mira, no del de la API', () => {
    // A las 23:30 en UTC-5 ya es otro día en casi todos los husos
    const iso = '2026-12-01T23:30:00-05:00';
    const [partida] = bloqueosDelBorrado(
      enJuego([{ type: 'quick_match', id: 'q1', name: iso, role: 'player' }]),
      'es',
    );
    const instante = new Date(iso);
    const local = new Date(
      instante.getFullYear(),
      instante.getMonth(),
      instante.getDate(),
    ).toLocaleDateString('es', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    expect(partida.texto.valores.date).toBe(local);
  });

  it('L3d: un idioma que `Intl` no entiende no rompe: el del navegador', () => {
    const iso = '2026-12-01T18:30:00+01:00';
    const [partida] = bloqueosDelBorrado(
      enJuego([{ type: 'quick_match', id: 'q1', name: iso, role: 'player' }]),
      'es_ES',
    );
    expect(partida.texto.valores.date).toBe(
      new Date(iso).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    );
  });

  it('L3e: con forma de fecha y hora pero imposible: tal cual', () => {
    const [partida] = bloqueosDelBorrado(
      enJuego([
        {
          type: 'quick_match',
          id: 'q1',
          name: '2026-13-45T99:99:00Z',
          role: 'player',
        },
      ]),
      'es',
    );
    expect(partida.texto.valores).toEqual({ date: '2026-13-45T99:99:00Z' });
  });

  it('L4: una partida cuyo nombre no es un día: tal cual', () => {
    const [partida] = bloqueosDelBorrado(
      enJuego([
        { type: 'quick_match', id: 'q1', name: 'mañana', role: 'player' },
      ]),
      'es',
    );
    expect(partida.texto.valores).toEqual({ date: 'mañana' });
  });

  it('L5: sin nombre, el genérico de cada tipo', () => {
    const lista = bloqueosDelBorrado(
      enJuego([
        { type: 'competition', id: 'c1', name: '  ', role: 'enrolled' },
        { type: 'quick_match', id: 'q1', role: 'player' },
      ]),
      'es',
    );
    expect(lista.map((b) => b.texto.clave)).toEqual([
      `${P}.item.unnamedCompetition`,
      `${P}.item.unnamedQuickMatch`,
    ]);
  });

  it('L6: sin id, sin enlace', () => {
    const lista = bloqueosDelBorrado(
      enJuego([
        { type: 'competition', name: 'Copa', role: 'enrolled' },
        { type: 'quick_match', id: '', name: '2026-12-01', role: 'player' },
      ]),
      'es',
    );
    expect(lista.map((b) => b.ruta)).toEqual([null, null]);
  });

  it('L7: un tipo que no se conoce: sin enlace, su nombre o el genérico', () => {
    const lista = bloqueosDelBorrado(
      enJuego([
        { type: 'liga', id: 'l1', name: 'Liga', role: 'player' },
        { id: 'l2' },
      ]),
      'es',
    );
    expect(lista).toEqual([
      {
        clave: 'liga-l1-0',
        ruta: null,
        texto: { clave: `${P}.item.other`, valores: { name: 'Liga' } },
        papel: `${P}.role.player`,
      },
      {
        clave: 'otro-l2-1',
        ruta: null,
        texto: { clave: `${P}.item.unnamed`, valores: {} },
        papel: `${P}.role.unknown`,
      },
    ]);
  });

  it.each([
    ['sin blocking', enJuego(undefined)],
    ['blocking no es una lista', enJuego('nada')],
    ['sin data', fallo(409, 'ACCOUNT_IN_ACTIVE_COMPETITION')],
  ])('L8: %s → lista vacía', (_c, error) => {
    expect(bloqueosDelBorrado(error, 'es')).toEqual([]);
  });

  it('L9: lo que no es un objeto se salta', () => {
    const lista = bloqueosDelBorrado(
      enJuego([
        null,
        'x',
        3,
        { type: 'competition', id: 'c1', name: 'A', role: 'paired' },
      ]),
      'es',
    );
    expect(lista).toHaveLength(1);
    expect(lista[0].papel).toBe(`${P}.role.paired`);
  });

  it('L10: un id raro va escapado en la ruta', () => {
    const lista = bloqueosDelBorrado(
      enJuego([
        { type: 'competition', id: 'a/b?c', name: 'A', role: 'enrolled' },
        { type: 'quick_match', id: '../x', name: '2026-12-01', role: 'player' },
      ]),
      'es',
    );
    expect(lista.map((b) => b.ruta)).toEqual([
      '/competitions/a%2Fb%3Fc',
      '/quick-matches/..%2Fx/scoring',
    ]);
  });

  it('L11: la misma cosa dos veces lleva claves distintas', () => {
    const mismo = {
      type: 'competition',
      id: 'c1',
      name: 'A',
      role: 'organizer',
    };
    const lista = bloqueosDelBorrado(
      enJuego([mismo, { ...mismo, role: 'captain' }]),
      'es',
    );
    expect(new Set(lista.map((b) => b.clave)).size).toBe(2);
  });
});

describe('el papel de la cuenta', () => {
  it.each([
    ['competition', 'enrolled'],
    ['competition', 'organizer'],
    ['competition', 'captain'],
    ['competition', 'vice_captain'],
    ['competition', 'paired'],
    ['competition', 'requested'],
    ['competition', 'invited'],
    ['quick_match', 'creator'],
    ['quick_match', 'player'],
  ])('R1: %s / %s', (tipo, rol) => {
    expect(claveDelPapel(tipo, rol)).toBe(`${P}.role.${rol}`);
  });

  it.each([
    ['competition', 'player'],
    ['quick_match', 'organizer'],
    ['quick_match', 'invited'],
    ['competition', 'juez'],
    ['competition', undefined],
    ['liga', 'juez'],
    // R3: claves de Object.prototype, de la API
    ['constructor', 'juez'],
    ['toString', 'juez'],
    ['__proto__', 'juez'],
    ['competition', 'constructor'],
    ['quick_match', 'toString'],
    ['liga', 'hasOwnProperty'],
  ])('R2/R3: %s / %s → el genérico', (tipo, rol) => {
    expect(claveDelPapel(tipo, rol)).toBe(`${P}.role.unknown`);
  });
});

describe('el papel de la cuenta · claves de Object.prototype', () => {
  it.each(['constructor', 'toString', '__proto__', 'hasOwnProperty'])(
    'R3: un tipo «%s» es un tipo que no se conoce, sin romper: un papel conocido vale',
    (tipo) => {
      expect(claveDelPapel(tipo, 'player')).toBe(`${P}.role.player`);
      expect(claveDelPapel(tipo, 'juez')).toBe(`${P}.role.unknown`);
    },
  );

  it('R3: un bloqueo de tipo «constructor» se lista sin romper', () => {
    const [bloqueo] = bloqueosDelBorrado(
      enJuego([
        { type: 'constructor', id: 'x', name: 'Raro', role: 'toString' },
      ]),
      'es',
    );
    expect(bloqueo.ruta).toBeNull();
    expect(bloqueo.papel).toBe(`${P}.role.unknown`);
  });
});

describe('los textos de lo que impide eliminar', () => {
  const claves = [
    ...[
      'competition',
      'unnamedCompetition',
      'quickMatch',
      'unnamedQuickMatch',
      'other',
      'unnamed',
    ].map((k) => `item.${k}`),
    ...[
      'enrolled',
      'organizer',
      'captain',
      'vice_captain',
      'paired',
      'requested',
      'invited',
      'creator',
      'player',
      'unknown',
    ].map((k) => `role.${k}`),
  ];
  it.each([
    ['es', es],
    ['en', en],
  ])('K1 (%s): cada clave existe y no está vacía', (_i, textos) => {
    for (const clave of claves) {
      const valor = clave
        .split('.')
        .reduce((nodo, parte) => nodo?.[parte], textos.accountBlocking);
      expect(typeof valor === 'string' && valor.trim() !== '', clave).toBe(
        true,
      );
    }
  });
});

describe('la cuenta ya estaba eliminada', () => {
  const deLaApi = (status, errorCode = null) =>
    fallo(status, errorCode, { deLaApi: true });
  it.each([
    ['Y1', deLaApi(409, 'ACCOUNT_ANONYMIZED'), {}, true],
    ['Y1', deLaApi(409, 'ACCOUNT_ANONYMIZED'), { alEliminar: true }, true],
    ['Y2', deLaApi(404), { alEliminar: true }, true],
    ['Y2', deLaApi(404), {}, false],
    ['Y3', fallo(404), { alEliminar: true }, false],
    ['Y3', fallo(404, null, { deLaApi: false }), { alEliminar: true }, false],
    ['Y3', fallo(404, null, { deLaApi: 'true' }), { alEliminar: true }, false],
    [
      '—',
      deLaApi(409, 'ACCOUNT_IN_ACTIVE_COMPETITION'),
      { alEliminar: true },
      false,
    ],
    ['—', deLaApi(500), { alEliminar: true }, false],
    ['—', undefined, { alEliminar: true }, false],
  ])('%s', (_c, error, opciones, esperado) => {
    expect(esCuentaYaEliminada(error, opciones)).toBe(esperado);
  });
});
