import { describe, it, expect } from 'vitest';
import {
  esLaPaginaDeUnCompartido,
  esLaPaginaDeUnEnlace,
  esRutaPublica,
  llevaSuTokenEnLaBarra,
  sinSesionEnRutaPublica,
} from './rutasPublicas';
import { esRutaDesconocida } from './rutasDeLaAplicacion';

/**
 * La página de un compartido (`/c/:token`, ADR-068) es pública y admite sesión,
 * como la de un enlace de invitación, y lleva su token en la barra.
 *
 *   #   | ruta                          | pública | de compartido | token en la barra
 *   ----|-------------------------------|---------|---------------|------------------
 *   P1  | /c/tok, /c/tok/, /C/tok, /%63/tok | sí  | sí            | sí
 *   P2  | /c, /c/, /c/a/b, /cx/a        | no      | no            | no
 *   P3  | con usuario guardado se refresca ante un 401; sin él, no
 *   P4  | es una ruta de la aplicación (no la comodín)
 *   P5  | no es la de un enlace (no se entra con ella); /i/ sí lleva token
 */
describe('la página de un compartido', () => {
  it.each([['/c/tok'], ['/c/tok/'], ['/C/tok'], ['/%63/tok'], ['/%43/tok']])(
    'P1: %s es pública, de compartido y con token en la barra',
    (r) => {
      expect(esRutaPublica(r)).toBe(true);
      expect(esLaPaginaDeUnCompartido(r)).toBe(true);
      expect(llevaSuTokenEnLaBarra(r)).toBe(true);
    },
  );

  it.each([['/c'], ['/c/'], ['/c/a/b'], ['/cx/a'], ['/x/c/a']])(
    'P2: %s no lo es',
    (r) => {
      expect(esLaPaginaDeUnCompartido(r)).toBe(false);
      expect(esRutaPublica(r)).toBe(false);
      expect(llevaSuTokenEnLaBarra(r)).toBe(false);
    },
  );

  it('P3: con usuario guardado se refresca; sin él, no', () => {
    expect(sinSesionEnRutaPublica('/c/tok', true)).toBe(false);
    expect(sinSesionEnRutaPublica('/c/tok', false)).toBe(true);
  });

  it('P4: es una ruta de la aplicación', () => {
    expect(esRutaDesconocida('/c/tok')).toBe(false);
  });

  it('P5: no es la página de un enlace; la de un enlace sí lleva token', () => {
    expect(esLaPaginaDeUnEnlace('/c/tok')).toBe(false);
    expect(llevaSuTokenEnLaBarra('/i/tok')).toBe(true);
    expect(llevaSuTokenEnLaBarra('/dashboard')).toBe(false);
  });
});
