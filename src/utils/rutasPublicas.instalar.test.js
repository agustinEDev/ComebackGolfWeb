import { describe, it, expect } from 'vitest';
import {
  esRutaPublica,
  esPuertaDeEntrada,
  sinSesionEnRutaPublica,
} from './rutasPublicas';
import { esRutaDesconocida } from './rutasDeLaAplicacion';
import { canonicaDe, robotsTxt } from './buscadores';

/**
 * La página de instalar, `/app` (dirección única del mensaje de WhatsApp y del
 * cartel con QR). Casos R1-R5 de la tabla.
 */
describe('/app, la página de instalar', () => {
  it.each(['/app', '/app/'])('R1: %s es una pantalla conocida', (ruta) => {
    expect(esRutaDesconocida(ruta)).toBe(false);
  });

  it.each(['/app', '/app/'])('R2: %s es pública', (ruta) => {
    expect(esRutaPublica(ruta)).toBe(true);
  });

  it('R2: sin usuario guardado no refresca ante un 401; con él, sí', () => {
    expect(sinSesionEnRutaPublica('/app', false)).toBe(true);
    expect(sinSesionEnRutaPublica('/app', true)).toBe(false);
  });

  it.each(['/app/x', '/apps', '/application'])(
    'R3: %s no es la página de instalar',
    (ruta) => {
      expect(esRutaPublica(ruta)).toBe(false);
      expect(esPuertaDeEntrada(ruta)).toBe(false);
    },
  );

  it('R4: lleva canónica y robots.txt no la bloquea', () => {
    expect(canonicaDe('/app')).toBe('https://www.comebackgolf.com/app');
    expect(canonicaDe('/app/')).toBe('https://www.comebackgolf.com/app');
    expect(robotsTxt()).not.toMatch(/^Disallow: \/app$/m);
  });

  it.each(['/app', '/app/'])(
    'R5: en %s no sale el aviso de instalar de abajo (la página es el aviso)',
    (ruta) => {
      expect(esPuertaDeEntrada(ruta)).toBe(true);
    },
  );
});
