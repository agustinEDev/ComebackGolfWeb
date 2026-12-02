import { describe, it, expect } from 'vitest';
import entrar from './SignInForm.jsx?raw';
import registro from '../../pages/Register.jsx?raw';
import olvido from '../../pages/ForgotPassword.jsx?raw';

/**
 * Las pistas de autorrelleno de los formularios de la cuenta (2 dic 2026). iOS (con
 * el fichero de Apple de /.well-known) y los gestores de contraseñas emparejan el
 * correo con la contraseña por ellas: sin «username» en el correo, la app de iOS no
 * ofrecía el usuario guardado al volver a entrar.
 *
 *   A1  entrar: correo         | username
 *   A2  entrar: contraseña     | current-password
 *   A3  registro: correo       | username
 *   A4  registro: nombre       | given-name
 *   A5  registro: apellidos    | family-name
 *   A6  registro: contraseñas  | new-password (las dos)
 *   A7  olvido: correo         | username
 */

// El <input …> que lleva ese id, entero
const campo = (codigo, id) => {
  const inicio = codigo.indexOf(`id="${id}"`);
  expect(inicio, `no hay un campo con id="${id}"`).toBeGreaterThan(-1);
  const abre = codigo.lastIndexOf('<input', inicio);
  const cierra = codigo.indexOf('/>', inicio);
  return codigo.slice(abre, cierra);
};

const pista = (codigo, id) =>
  campo(codigo, id).match(/autoComplete="([^"]+)"/)?.[1] ?? null;

describe('pistas de autorrelleno', () => {
  it.each([
    ['A1', 'email', entrar, 'username'],
    ['A3', 'email', registro, 'username'],
    ['A4', 'firstName', registro, 'given-name'],
    ['A5', 'lastName', registro, 'family-name'],
    ['A7', 'email', olvido, 'username'],
  ])('%s: el campo «%s»', (_caso, id, codigo, esperada) => {
    expect(pista(codigo, id)).toBe(esperada);
  });

  it('A2: la contraseña de entrar es la actual', () => {
    expect(entrar).toMatch(/autoComplete="current-password"/);
  });

  it('A6: las dos contraseñas del registro son nuevas', () => {
    expect(registro.match(/autoComplete="new-password"/g)).toHaveLength(2);
  });
});
