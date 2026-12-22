import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { parse } from 'espree';

/**
 * La geometría del mapa del hoyo no va en el arranque.
 *
 * El arranque es todo lo que main.jsx importa sin `import()`. La composición
 * monta al cargar `GetCourseLocationUseCase`, que solo necesita saber si una
 * posición vale. Importándolo de `geometriaDelHoyo`, el trozo entero de la
 * geometría del mapa (~1 KB gzip) se cargaba al abrir la app, sin mapa a la
 * vista (20 nov 2026, con el arranque en su tope de 270 KB). La comprobación
 * vive en `posicionValida`; la geometría llega con el mapa.
 *
 * Desde el 22 dic 2026 la composición entera tampoco va en el arranque (abajo),
 * así que ese caso de uso ya no está en su recorrido: se vigila por su lado,
 * para que no vuelva a arrastrar la geometría el día que alguien lo necesite al
 * arrancar.
 */
const SRC = resolve(globalThis.process.cwd(), 'src');
const EXTENSIONES = ['', '.js', '.jsx', '.ts', '.tsx', '/index.js'];

const resuelve = (desde, ruta) => {
  if (!ruta.startsWith('.')) return null;
  const base = resolve(dirname(desde), ruta);
  const fichero = EXTENSIONES.map((e) => base + e).find(
    (f) => existsSync(f) && !f.endsWith('/') && /\.[jt]sx?$/.test(f),
  );
  return fichero ?? null;
};

// Los imports estáticos (`import … from '…'`, `import '…'`, `export … from '…'`),
// sin los `import()` dinámicos, que no van en el arranque. Con el árbol de
// espree y no con expresiones regulares: un texto con `/*` dentro se comía
// código al quitar los comentarios (revisor)
const importsEstaticos = (fichero) =>
  parse(readFileSync(fichero, 'utf8'), {
    ecmaVersion: 'latest',
    sourceType: 'module',
    ecmaFeatures: { jsx: true },
  })
    .body.filter(
      (n) =>
        n.source &&
        [
          'ImportDeclaration',
          'ExportNamedDeclaration',
          'ExportAllDeclaration',
        ].includes(n.type),
    )
    .map((n) => n.source.value);

// Todo lo que `entrada` importa sin `import()`, ella incluida
const alcanzadoDesde = (entrada) => {
  const vistos = new Set();
  const pendientes = [resolve(SRC, entrada)];
  while (pendientes.length) {
    const fichero = pendientes.pop();
    if (vistos.has(fichero)) continue;
    vistos.add(fichero);
    for (const ruta of importsEstaticos(fichero)) {
      const siguiente = resuelve(fichero, ruta);
      if (siguiente) pendientes.push(siguiente);
    }
  }
  return [...vistos].map((f) => relative(SRC, f));
};

const delArranque = () => alcanzadoDesde('main.jsx');

describe('El arranque sin la geometría del mapa', () => {
  it('main.jsx no llega a geometriaDelHoyo sin un import() por medio', () => {
    const arranque = delArranque();

    // El recorrido funciona: lo que el arranque cablea y un caso de uso suyo
    // sí están
    expect(arranque).toContain('composition/arranque.js');
    expect(arranque).toContain(
      'application/use_cases/scoring/SubmitHoleScoreUseCase.js',
    );
    expect(arranque).not.toContain('domain/services/geometriaDelHoyo.js');
  });

  it('GetCourseLocationUseCase tampoco llega a ella: le basta posicionValida', () => {
    const delCasoDeUso = alcanzadoDesde(
      'application/use_cases/golf_course/GetCourseLocationUseCase.js',
    );

    expect(delCasoDeUso).toContain('domain/services/posicionValida.js');
    expect(delCasoDeUso).not.toContain('domain/services/geometriaDelHoyo.js');
  });
});

/**
 * Ni todo el cableado (22 dic 2026).
 *
 * `composition/index` crea más de doscientos casos de uso con sus
 * repositorios. Seis módulos del arranque lo importaban para usar ocho, y con
 * eso sus 63 KB en gzip se descargaban al abrir la app: el arranque estaba a
 * 373 B de su tope. Lo que usa el arranque vive en `composition/arranque`, que
 * `composition/index` reutiliza; lo demás lo descarga la pantalla que lo pide.
 */
describe('El arranque sin todo el cableado', () => {
  it('main.jsx no llega a composition/index sin un import() por medio', () => {
    const arranque = delArranque();

    expect(arranque).toContain('composition/arranque.js');
    expect(arranque).not.toContain('composition/index.js');
  });

  it('composition/index reutiliza lo de composition/arranque: una sola copia', () => {
    const indice = readFileSync(resolve(SRC, 'composition/index.js'), 'utf8');
    const delArranqueDeLaApp = readFileSync(
      resolve(SRC, 'composition/arranque.js'),
      'utf8',
    );

    expect(importsEstaticos(resolve(SRC, 'composition/index.js'))).toContain(
      './arranque',
    );

    // Dos repositorios o dos colas distintas mandarían dos veces lo mismo: lo
    // que el arranque crea con estado (repositorios y colas del móvil) no se
    // crea otra vez en el índice, ni con otro nombre
    const conEstado = [
      ...delArranqueDeLaApp.matchAll(/new ((?:Api|LocalStorage)\w+)\(/g),
    ].map((m) => m[1]);
    expect(conEstado.length).toBeGreaterThanOrEqual(9);
    expect(
      conEstado.filter((clase) => new RegExp(`new ${clase}\\(`).test(indice)),
    ).toEqual([]);

    // Ni ninguno de sus nombres, sea lo que sea (un `Set`, una función)
    const nombres = [
      ...delArranqueDeLaApp.matchAll(/^export const (\w+) =/gm),
    ].map((m) => m[1]);
    expect(nombres.length).toBeGreaterThanOrEqual(22);
    expect(
      nombres.filter((nombre) =>
        new RegExp(
          `^(export )?(const|let|var|function) ${nombre}\\b`,
          'm',
        ).test(indice),
      ),
    ).toEqual([]);
  });
});
