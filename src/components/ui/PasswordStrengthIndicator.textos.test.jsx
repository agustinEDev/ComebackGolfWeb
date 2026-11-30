import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import es from '../../i18n/locales/es/auth.json';
import en from '../../i18n/locales/en/auth.json';
import { validatePasswordStrength } from '../../utils/validation';

/**
 * El indicador de fuerza, en el idioma de la app: sus frases salían en inglés
 * («Excellent!», «Need 3 more characters») y sus niveles en español, fuera cual
 * fuera el idioma (visto en el Kind, 30 nov 2026).
 *
 *   caso | contraseña                      | nivel         | consejo
 *   -----|---------------------------------|---------------|-----------------------------
 *   T1   | 9 caracteres                    | débil         | faltan 3 caracteres
 *   T2   | 11 caracteres                   | media         | falta 1 carácter
 *   T3   | 12, sin mayúsculas ni números   | media         | añade mayúsculas, minúsculas…
 *   T4   | 12, sin símbolo                 | fuerte        | añade símbolos
 *   T5   | 12, cumple todo                 | muy fuerte    | ¡excelente!
 *   T6   | las claves, en español y en inglés (con su plural)
 */
const { tEstable } = vi.hoisted(() => ({
  tEstable: (clave, opciones) => {
    // Sin el bloque fijo, otra pantalla con el suyo enseñaría la clave en crudo
    if (opciones?.ns !== 'auth') return `SIN-NS:${clave}`;
    return opciones.count === undefined ? clave : `${clave}|${opciones.count}`;
  },
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: tEstable, i18n: { language: 'es' } }),
}));

const { default: PasswordStrengthIndicator } =
  await import('./PasswordStrengthIndicator');

describe('PasswordStrengthIndicator · en el idioma de la app', () => {
  it.each([
    [
      'T1',
      'abcdefghi',
      'passwordStrength.weak',
      'passwordStrength.needMoreChars|3',
    ],
    [
      'T2',
      'abcdefghijk',
      'passwordStrength.medium',
      'passwordStrength.needMoreChars|1',
    ],
    [
      'T3',
      'abcdefghijkl',
      'passwordStrength.medium',
      'passwordStrength.addMixed',
    ],
    [
      'T4',
      'Abcdefghijk1',
      'passwordStrength.strong',
      'passwordStrength.addSymbols',
    ],
    [
      'T5',
      'Abcdefghij1!',
      'passwordStrength.veryStrong',
      'passwordStrength.excellent',
    ],
  ])('%s: nivel y consejo por su clave', (_caso, clave, nivel, consejo) => {
    render(<PasswordStrengthIndicator password={clave} />);

    expect(screen.getByText(nivel)).toBeTruthy();
    expect(screen.getByText(consejo)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(
      /Excellent|Need \d|Add uppercase|Good!|Muy fuerte|Débil/,
    );
  });

  it('el consejo sale de una clave, nunca de una frase escrita', () => {
    expect(validatePasswordStrength('Abcdefghij1!')).toMatchObject({
      feedback: 'passwordStrength.excellent',
    });
    expect(validatePasswordStrength('abcdefghi')).toMatchObject({
      feedback: 'passwordStrength.needMoreChars',
      feedbackOptions: { count: 3 },
    });
  });

  it.each([
    ['es', es],
    ['en', en],
  ])('T6: las claves están en %s', (_idioma, textos) => {
    const p = textos.passwordStrength;
    for (const clave of [
      'weak',
      'medium',
      'strong',
      'veryStrong',
      'needMoreChars_one',
      'needMoreChars_other',
      'addMixed',
      'addSymbols',
      'excellent',
    ]) {
      expect(p[clave], clave).toEqual(expect.any(String));
    }
    expect(p.needMoreChars_one).toContain('{{count}}');
    expect(p.needMoreChars_other).toContain('{{count}}');
  });

  it.each([
    ['es', es, 'Falta 1 carácter', 'Faltan 3 caracteres', 'Muy fuerte'],
    [
      'en',
      en,
      '1 more character needed',
      '3 more characters needed',
      'Very strong',
    ],
  ])(
    'T7: con el i18next de verdad, en %s, el plural y el número salen bien',
    async (idioma, auth, uno, tres, maximo) => {
      const { createInstance } = await vi.importActual('i18next');
      const i18n = createInstance();
      await i18n.init({ lng: idioma, resources: { [idioma]: { auth } } });
      const t = (clave, o) => i18n.t(clave, o);
      const consejo = (clave) => {
        const r = validatePasswordStrength(clave);
        return t(r.feedback, { ns: 'auth', ...r.feedbackOptions });
      };

      expect(consejo('abcdefghijk')).toBe(uno);
      expect(consejo('abcdefghi')).toBe(tres);
      expect(t('passwordStrength.veryStrong', { ns: 'auth' })).toBe(maximo);
    },
  );
});
