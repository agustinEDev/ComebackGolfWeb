import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Las tarjetas de resultados dejan ver la marca de agua (Agustín, 26 nov 2026:
 * eligió el 65 % entre tres muestras). Desde el 22 dic 2026 es UNA pieza en
 * toda la aplicación, `Tarjeta`: vertical en el móvil (`TarjetaVertical`) y
 * tumbada en tablet y ordenador (`TarjetaHorizontal`), con la cabecera, la
 * leyenda y el pie comunes (`piezasDeLaTarjeta`).
 *
 *   #   qué                                       | por qué
 *   ----|------------------------------------------|--------------------------------
 *   T1  cada franja pinta UN fondo al 65 %, y la   | con uno en la caja y otro
 *       caja ninguno                               | encima pasaba un 12 %, no un 35
 *   T2  la partida rápida y la de un torneo pintan | si una copia la suya, se queda
 *       con `Tarjeta`, y la Ryder con la vertical  | opaca sin que nadie lo note
 *   T3  la letra no se toca                        | lo translúcido es el fondo: con
 *                                                  | `opacity` se apagarían los golpes
 *   T4  la mejor bola ya no es un fondo de fila    | es un punto lima junto al golpe
 *   T5  la tumbada y lo común, también al 65 %     | las mismas franjas translúcidas
 */
const leer = (ruta) => readFileSync(resolve(process.cwd(), ruta), 'utf8');
const sinComentarios = (codigo) =>
  codigo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('la tarjeta de resultados, translúcida', () => {
  const fondosDe = (ruta) =>
    sinComentarios(leer(ruta)).match(/(?<![\w:-])bg-[\w-]+(?:\/\d+)?/g) ?? [];
  const fuente = sinComentarios(
    leer('src/components/scoring/TarjetaVertical.jsx'),
  );

  it('T1: cada franja pinta un fondo al 65 %, y la caja ninguno', () => {
    expect(
      [...fondosDe('src/components/scoring/TarjetaVertical.jsx')].sort(),
    ).toEqual([
      // la fila de los títulos y cada fila de hoyo
      'bg-fondo/65',
      'bg-fondo/65',
      // las filas de suma
      'bg-tarjeta/65',
    ]);
    // La cabecera, común a las dos: la de la mía, la de siempre y las de equipo
    expect(
      [...fondosDe('src/components/scoring/piezasDeLaTarjeta.jsx')].sort(),
    ).toEqual([
      // el pie
      'bg-fondo/65',
      'bg-realce/65',
      'bg-tarjeta/65',
      'bg-team-a-suave/65',
      'bg-team-b-suave/65',
    ]);
    // La caja, sin fondo: lo ponen sus franjas
    // (con el borde de realce si es la de quien mira, como la tumbada)
    expect(fuente).toMatch(
      /className=\{`rounded-xl border overflow-hidden \$\{esMia \? 'border-tinta' : 'border-linea'\}`\}/,
    );
  });

  it('T2: la partida rápida y la de un torneo pintan con `Tarjeta`; la Ryder, con la vertical', () => {
    for (const ruta of [
      'src/components/quick_match/QuickMatchScorecardTable.jsx',
      'src/components/scoring/TarjetasDeLaPartida.jsx',
    ]) {
      expect(leer(ruta), ruta).toMatch(/<Tarjeta\b/);
    }
    expect(leer('src/components/scoring/ScorecardTable.jsx')).toMatch(
      /<TarjetaVertical\b/,
    );
    // Ninguna pinta su propia caja con el fondo opaco de la pantalla
    for (const ruta of [
      'src/components/quick_match/QuickMatchScorecardTable.jsx',
      'src/components/scoring/TarjetasDeLaPartida.jsx',
    ]) {
      expect(fondosDe(ruta), ruta).not.toContain('bg-fondo');
    }
  });

  it('T4: la mejor bola ya no es un fondo de fila: es un punto junto al golpe', () => {
    expect(fuente).not.toMatch(/CLASE_DE_MEJOR_BOLA|bg-mejor-bola/);
    expect(leer('src/components/scoring/piezasDeLaTarjeta.jsx')).toMatch(
      /mejorBola \? \(\s*<span className="relative inline-flex">\s*<PuntoDeLaPareja/,
    );
  });

  it('T5: la tumbada, con las mismas franjas al 65 %', () => {
    const fondos = new Set(
      fondosDe('src/components/scoring/TarjetaHorizontal.jsx'),
    );

    expect([...fondos].sort()).toEqual(['bg-fondo/65', 'bg-tarjeta/65']);
  });

  it('T3: la letra no se toca', () => {
    for (const ruta of [
      'src/components/scoring/TarjetaVertical.jsx',
      'src/components/scoring/TarjetaHorizontal.jsx',
      'src/components/scoring/piezasDeLaTarjeta.jsx',
    ]) {
      const codigo = sinComentarios(leer(ruta));
      expect(codigo, ruta).not.toMatch(/(?<![\w:-])opacity-\d+/);
      expect(codigo, ruta).not.toMatch(/text-[\w-]+\/\d+/);
    }
  });
});
