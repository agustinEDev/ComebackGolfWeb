import { describe, it, expect } from 'vitest';
import {
  claveDelErrorAlPedirElCodigo,
  claveDelErrorAlConfirmar,
} from './erroresDeConfirmarQueEresTu';

const fallo = (extra) => Object.assign(new Error('x'), extra);
const C = 'edit.linkedAccounts';

/**
 * Pedir el código (POST /auth/reauthenticate/code, ADR-061)
 *
 *   #   la API responde                                | se dice
 *   P1  409 ACCOUNT_HAS_PASSWORD                       | tiene contraseña: escríbela
 *   P2  403 REAUTHENTICATION_NEEDS_VERIFIED_EMAIL      | verifica antes tu correo
 *   P3  409 REAUTHENTICATION_EMAIL_UNREACHABLE         | el reenvío de Apple está desactivado
 *   P4  502 REAUTHENTICATION_CODE_NOT_SENT             | no se ha podido mandar
 *   P5  429 (3 por hora)                               | demasiados códigos: espera un rato
 *   P6  sin conexión                                   | el aviso de sin conexión
 *   P7  otro (500, nada)                               | no se ha podido mandar
 */
describe('claveDelErrorAlPedirElCodigo', () => {
  it.each([
    [
      'P1',
      fallo({ status: 409, errorCode: 'ACCOUNT_HAS_PASSWORD' }),
      `${C}.codeHasPassword`,
    ],
    [
      'P2',
      fallo({
        status: 403,
        errorCode: 'REAUTHENTICATION_NEEDS_VERIFIED_EMAIL',
      }),
      `${C}.codeNeedsVerifiedEmail`,
    ],
    [
      'P3',
      fallo({ status: 409, errorCode: 'REAUTHENTICATION_EMAIL_UNREACHABLE' }),
      `${C}.codeEmailUnreachable`,
    ],
    [
      'P4',
      fallo({ status: 502, errorCode: 'REAUTHENTICATION_CODE_NOT_SENT' }),
      `${C}.codeNotSent`,
    ],
    ['P5', fallo({ status: 429 }), `${C}.codeTooMany`],
    [
      'P6',
      fallo({ sinConexion: true, status: 0 }),
      'common:sinConexion.mensaje',
    ],
    ['P7', fallo({ status: 500 }), `${C}.codeNotSent`],
    ['P7b', undefined, `${C}.codeNotSent`],
  ])(
    '%s Dado el fallo, Cuando se pide el código, Entonces dice %#',
    (_n, error, clave) => {
      expect(claveDelErrorAlPedirElCodigo(error)).toBe(clave);
    },
  );
});

/**
 * Confirmar (POST /auth/reauthenticate, BE #753 y ADR-061)
 *
 *   #   la API responde                        | con   | se dice
 *   C1  401 CURRENT_PASSWORD_INCORRECT         | pass  | la contraseña no es correcta
 *   C2  400 INVALID_REAUTHENTICATION_CODE      | código| el código no vale: revísalo o pide otro
 *   C3  409 ACCOUNT_HAS_PASSWORD               | código| tiene contraseña: escríbela
 *   C4  409 ACCOUNT_WITHOUT_PASSWORD           | pass  | no tiene contraseña: pide un código
 *   C5  429 TOO_MANY_SECURITY_CHANGES, o 429   | los 2 | demasiados intentos
 *   C6  sin conexión                           | los 2 | el aviso de sin conexión
 *   C7  otro                                   | pass  | no se ha podido comprobar la contraseña
 *   C8  otro                                   | código| no se ha podido comprobar el código
 */
describe('claveDelErrorAlConfirmar', () => {
  it.each([
    [
      'C1',
      fallo({ status: 401, errorCode: 'CURRENT_PASSWORD_INCORRECT' }),
      false,
      `${C}.wrongPassword`,
    ],
    [
      'C2',
      fallo({ status: 400, errorCode: 'INVALID_REAUTHENTICATION_CODE' }),
      true,
      `${C}.invalidCode`,
    ],
    [
      'C3',
      fallo({ status: 409, errorCode: 'ACCOUNT_HAS_PASSWORD' }),
      true,
      `${C}.codeHasPassword`,
    ],
    [
      'C4',
      fallo({ status: 409, errorCode: 'ACCOUNT_WITHOUT_PASSWORD' }),
      false,
      `${C}.passwordNotSet`,
    ],
    [
      'C5',
      fallo({ status: 429, errorCode: 'TOO_MANY_SECURITY_CHANGES' }),
      true,
      'toasts.tooManySecurityChanges',
    ],
    ['C5b', fallo({ status: 429 }), false, 'toasts.tooManySecurityChanges'],
    ['C6', fallo({ sinConexion: true }), true, 'common:sinConexion.mensaje'],
    ['C7', fallo({ status: 500 }), false, `${C}.passwordCheckFailed`],
    ['C8', fallo({ status: 500 }), true, `${C}.codeCheckFailed`],
    [
      'C8b',
      new Error('The code must be 6 digits'),
      true,
      `${C}.codeCheckFailed`,
    ],
  ])(
    '%s Dado el fallo, Cuando se confirma, Entonces dice la clave',
    (_n, error, conCodigo, clave) => {
      expect(claveDelErrorAlConfirmar(error, { conCodigo })).toBe(clave);
    },
  );

  it('Sin opciones, el genérico es el de la contraseña', () => {
    expect(claveDelErrorAlConfirmar(fallo({ status: 500 }))).toBe(
      `${C}.passwordCheckFailed`,
    );
  });
});

import profileEs from '../i18n/locales/es/profile.json';
import profileEn from '../i18n/locales/en/profile.json';
import commonEs from '../i18n/locales/es/common.json';
import commonEn from '../i18n/locales/en/common.json';

describe('las claves existen en es y en', () => {
  const existe = (textos, clave) =>
    clave.split('.').reduce((nivel, parte) => nivel?.[parte], textos);
  const errores = [
    { status: 409, errorCode: 'ACCOUNT_HAS_PASSWORD' },
    { status: 409, errorCode: 'ACCOUNT_WITHOUT_PASSWORD' },
    { status: 403, errorCode: 'REAUTHENTICATION_NEEDS_VERIFIED_EMAIL' },
    { status: 409, errorCode: 'REAUTHENTICATION_EMAIL_UNREACHABLE' },
    { status: 502, errorCode: 'REAUTHENTICATION_CODE_NOT_SENT' },
    { status: 400, errorCode: 'INVALID_REAUTHENTICATION_CODE' },
    { status: 401, errorCode: 'CURRENT_PASSWORD_INCORRECT' },
    { status: 429, errorCode: 'TOO_MANY_SECURITY_CHANGES' },
    { status: 429 },
    { sinConexion: true },
    { status: 500 },
  ];

  it.each([
    ['es', profileEs, commonEs],
    ['en', profileEn, commonEn],
  ])('%s', (_i, profile, common) => {
    const claves = new Set(
      errores.flatMap((e) => [
        claveDelErrorAlPedirElCodigo(e),
        claveDelErrorAlConfirmar(e, { conCodigo: true }),
        claveDelErrorAlConfirmar(e, { conCodigo: false }),
      ]),
    );
    for (const clave of claves) {
      const [espacio, resto] = clave.includes(':')
        ? clave.split(':')
        : ['profile', clave];
      const textos = espacio === 'common' ? common : profile;
      expect(typeof existe(textos, resto), clave).toBe('string');
    }
  });
});

describe('sin salida: Apple sin reenvío y sin contraseña', () => {
  it.each([
    ['es', profileEs],
    ['en', profileEn],
  ])(
    '%s: Dado REAUTHENTICATION_EMAIL_UNREACHABLE, Cuando se lee el texto, Entonces ofrece escribir a hola@ como última salida',
    (_i, profile) => {
      const texto = profile.edit.linkedAccounts.codeEmailUnreachable;
      expect(texto).toMatch(/hola@comebackgolf\.com\.?$/);
      // Sin «restablece la contraseña»: el correo iría al mismo reenvío muerto
      expect(texto).not.toMatch(/Olvidaste|Forgot/i);
    },
  );
});
