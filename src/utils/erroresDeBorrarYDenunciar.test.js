import { describe, it, expect } from 'vitest';
import {
  claveDelErrorAlEliminar,
  claveDelErrorAlPedirElCodigo,
  claveDelErrorAlDenunciar,
} from './erroresDeBorrarYDenunciar';

/**
 * Qué se dice cuando falla eliminar la cuenta o denunciar (1 dic 2026). Por el
 * `errorCode` de la API y, si no lo trae, por el estado.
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
