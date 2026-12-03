import { describe, it, expect } from 'vitest';
import es from '../i18n/locales/es/auth.json';
import en from '../i18n/locales/en/auth.json';
import {
  claveDelErrorDeApple,
  seArreglaEntrandoConCorreo,
} from './erroresDeApple';

/**
 * Los textos de los fallos de Apple (contrato de la API, ADR-060).
 *
 *   #   fallo                                       | clave
 *   ----|---------------------------------------------|-------------------------------------
 *   E1  cada `error_code` del contrato              | su texto propio
 *   E2  429 sin código al entrar                    | apple.rateLimited (30 por minuto)
 *   E2b 429 al vincular o desvincular               | apple.tooManyLinkChanges (10 por hora)
 *   E3  otro, al entrar / vincular / desvincular    | genericError / linkError / unlinkError
 *   E4  cada clave existe en es y en                | sí
 *   E5  ¿se arregla entrando con correo?            | solo con otro Apple vinculado (Google, en su vuelta)
 */
const PORCODIGO = [
  ['APPLE_AUTH_FAILED', 'apple.authFailed'],
  ['APPLE_EMAIL_MISSING', 'apple.emailMissing'],
  ['APPLE_EMAIL_NOT_VERIFIED', 'apple.emailNotVerified'],
  ['ACCOUNT_DEACTIVATED', 'apple.accountDeactivated'],
  ['APPLE_ACCOUNT_LINKED_TO_ANOTHER_APPLE', 'apple.linkedToAnotherApple'],
  ['APPLE_LINK_NEEDS_VERIFIED_EMAIL', 'apple.linkNeedsVerifiedEmail'],
  ['APPLE_ALREADY_LINKED', 'apple.alreadyLinked'],
  [
    'APPLE_ALREADY_LINKED_TO_ANOTHER_ACCOUNT',
    'apple.alreadyLinkedToAnotherAccount',
  ],
  ['APPLE_NOT_LINKED', 'apple.notLinked'],
  ['APPLE_ONLY_SIGN_IN_METHOD', 'apple.onlySignInMethod'],
  ['REAUTHENTICATION_REQUIRED', 'apple.reauthRequired'],
];

const existe = (textos, clave) =>
  clave.split('.').reduce((nivel, parte) => nivel?.[parte], textos);

describe('erroresDeApple', () => {
  it.each(PORCODIGO)('E1 %s → %s', (codigo, clave) => {
    expect(
      claveDelErrorDeApple({ errorCode: codigo, status: 400 }, 'login'),
    ).toBe(clave);
  });

  it.each(['login', undefined, 'otro'])(
    'E2 Dado un 429 con el flujo %s, Cuando se traduce, Entonces «espera un momento»',
    (flow) => {
      expect(claveDelErrorDeApple({ status: 429 }, flow)).toBe(
        'apple.rateLimited',
      );
    },
  );

  it.each(['link', 'unlink'])(
    'E2b Dado un 429 al %s, Cuando se traduce, Entonces dice que espere hasta una hora',
    (flow) => {
      expect(claveDelErrorDeApple({ status: 429 }, flow)).toBe(
        'apple.tooManyLinkChanges',
      );
    },
  );

  it.each([
    ['login', 'apple.genericError'],
    ['link', 'apple.linkError'],
    ['unlink', 'apple.unlinkError'],
  ])('E3 otro fallo al %s → %s', (flow, clave) => {
    expect(claveDelErrorDeApple({ status: 500 }, flow)).toBe(clave);
    expect(claveDelErrorDeApple(null, flow)).toBe(clave);
  });

  it.each([
    ['es', es],
    ['en', en],
  ])('E4 todas las claves existen en %s', (_i, textos) => {
    const claves = [
      ...PORCODIGO.map(([, clave]) => clave),
      'apple.rateLimited',
      'apple.tooManyLinkChanges',
      'apple.genericError',
      'apple.linkError',
      'apple.unlinkError',
    ];
    for (const clave of claves)
      expect(typeof existe(textos, clave), clave).toBe('string');
  });

  it.each([
    ['APPLE_ACCOUNT_LINKED_TO_ANOTHER_APPLE', true],
    // El de Google lo trata GoogleCallback, no esta función
    ['GOOGLE_ACCOUNT_LINKED_TO_ANOTHER_GOOGLE', false],
    ['APPLE_ALREADY_LINKED', false],
    [undefined, false],
  ])('E5 %s → %s', (codigo, esperado) => {
    expect(seArreglaEntrandoConCorreo({ errorCode: codigo })).toBe(esperado);
  });

  // Los textos que aprobó Agustín (2 dic 2026), y el de Apple a su imagen
  it('los textos de la cuenta con otro Google y otro Apple', () => {
    expect(es.google.linkedToAnotherGoogle).toBe(
      'Tu cuenta ya está vinculada a otra cuenta de Google. Entra con tu correo y contraseña, quita la cuenta de Google anterior desde tu perfil y vincula esta. Si no tienes contraseña, créala con «¿Olvidaste tu contraseña?».',
    );
    expect(es.apple.linkedToAnotherApple).toBe(
      es.google.linkedToAnotherGoogle.replaceAll('Google', 'Apple'),
    );
    expect(en.apple.linkedToAnotherApple).toBe(
      en.google.linkedToAnotherGoogle.replaceAll('Google', 'Apple'),
    );
  });
});
