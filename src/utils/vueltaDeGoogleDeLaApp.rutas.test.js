import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { VUELTA_DE_LA_APP } from './googleOAuth';
import { esRutaPublica } from './rutasPublicas';

/**
 * La direccion de vuelta de Google de la app de las tiendas (ADR-014) tiene que
 * existir como ruta y ser publica, como la de la web: se llega sin sesion, y sin
 * ruta la app aterrizaria en la pantalla de «no existe» con el codigo en la URL.
 */
describe('la vuelta de Google de la app es una ruta de la aplicacion', () => {
  const fuente = (ruta) =>
    readFileSync(new globalThis.URL(ruta, import.meta.url), 'utf8');

  it('App.jsx la monta con la misma pantalla que la de la web', () => {
    const app = fuente('../App.jsx');
    expect(app).toContain(
      `<Route path="${VUELTA_DE_LA_APP}" element={<GoogleCallback />} />`,
    );
    expect(app).toContain(
      '<Route path="/auth/google/callback" element={<GoogleCallback />} />',
    );
  });

  it('es publica: no pide sesion ni la refresca', () => {
    expect(esRutaPublica(VUELTA_DE_LA_APP)).toBe(true);
    expect(esRutaPublica('/auth/google/callback')).toBe(true);
    expect(esRutaPublica(`${VUELTA_DE_LA_APP}/otra`)).toBe(false);
  });

  it('esta en la lista de rutas conocidas de la aplicacion', () => {
    expect(fuente('./rutasDeLaAplicacion.js')).toContain(
      `'${VUELTA_DE_LA_APP}',`,
    );
  });
});
