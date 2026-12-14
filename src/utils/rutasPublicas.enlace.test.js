import { describe, it, expect } from 'vitest';
import {
  tokenDeLaPaginaDeUnEnlace,
  esLaPaginaDeUnEnlace,
  esRutaPublica,
  sinSesionEnRutaPublica,
} from './rutasPublicas';
import { esRutaDesconocida } from './rutasDeLaAplicacion';

/**
 * La página de un enlace de invitación (`/i/:token`) es pública y admite sesión,
 * como la clasificación compartida.
 *
 *   #   | ruta                   | pública | página de enlace | con usuario guardado
 *   ----|------------------------|---------|------------------|----------------------
 *   R1  | /i/tok                 | sí      | sí               | se refresca ante un 401
 *   R2  | /i/tok/                | sí      | sí               |
 *   R3  | /i, /i/, /i/a/b, /ix/a | no      | no               |
 *   R4  | /i/tok sin usuario     |         |                  | no se refresca /current-user
 *   R5  | /i/:token es una ruta de la aplicación (no la comodín)
 */
describe('la página de un enlace de invitación', () => {
  it.each([['/i/tok'], ['/i/tok/']])(
    'R1-R2: %s es pública y de enlace',
    (r) => {
      expect(esRutaPublica(r)).toBe(true);
      expect(esLaPaginaDeUnEnlace(r)).toBe(true);
    },
  );

  it.each([['/i'], ['/i/'], ['/i/a/b'], ['/ix/a'], ['/x/i/a']])(
    'R3: %s no lo es',
    (r) => {
      expect(esLaPaginaDeUnEnlace(r)).toBe(false);
      expect(esRutaPublica(r)).toBe(false);
    },
  );

  it('R1/R4: con usuario guardado se refresca; sin él, no', () => {
    expect(sinSesionEnRutaPublica('/i/tok', true)).toBe(false);
    expect(sinSesionEnRutaPublica('/i/tok', false)).toBe(true);
  });

  it('R5: es una ruta de la aplicación', () => {
    expect(esRutaDesconocida('/i/tok')).toBe(false);
  });

  it.each([['/I/tok'], ['/%69/tok'], ['/%49/tok'], ['/i/%74ok']])(
    'R7: %s es la misma página para el router',
    (r) => {
      expect(esLaPaginaDeUnEnlace(r)).toBe(true);
      expect(esRutaPublica(r)).toBe(true);
      expect(tokenDeLaPaginaDeUnEnlace(r)).toBe('tok');
    },
  );

  it('R6: el token de la página, con o sin barra final; si no lo es, null', () => {
    expect(tokenDeLaPaginaDeUnEnlace('/i/tok')).toBe('tok');
    expect(tokenDeLaPaginaDeUnEnlace('/i/tok/')).toBe('tok');
    expect(tokenDeLaPaginaDeUnEnlace('/i/')).toBeNull();
    expect(tokenDeLaPaginaDeUnEnlace('/i/a/b')).toBeNull();
    expect(tokenDeLaPaginaDeUnEnlace('/login')).toBeNull();
  });
});
