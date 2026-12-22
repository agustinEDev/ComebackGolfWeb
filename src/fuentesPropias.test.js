import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Gabarito, la fuente de la marca (ComeBack Golf) desde el 22 dic 2026 (antes
 * Montserrat), se sirve desde la propia
 * aplicación, como antes Inter y Poppins (revisión de la auditoría legal, M4). Cargarlas de Google Fonts mandaba la IP de cada
 * visitante a Google sin base legal ni aviso; además, la CSP tenía que abrirle
 * la puerta a dos dominios ajenos.
 */
const leer = (ruta) => readFileSync(resolve(process.cwd(), ruta), 'utf8');

const GOOGLE_FONTS = /fonts\.googleapis\.com|fonts\.gstatic\.com/;

describe('fuentes servidas desde la propia aplicación', () => {
  it('la hoja de estilos no las pide a Google', () => {
    expect(leer('src/index.css')).not.toMatch(GOOGLE_FONTS);
  });

  // Desde JS y no con `@import` en `index.css`: Tailwind incrusta esa hoja sin
  // reescribir sus `url(./files/...)`, Vite no emitía ningún .woff2 y la página
  // pedía las fuentes a una ruta que no existe
  it('main.jsx importa la hoja local de Gabarito, antes que index.css', () => {
    const main = leer('src/main.jsx');

    expect(main).toContain("import '@fontsource-variable/gabarito';");
    expect(main.indexOf('@fontsource-variable/gabarito')).toBeLessThan(
      main.indexOf("import './index.css'"),
    );
    expect(leer('src/index.css')).not.toMatch(/@import ['"]@fontsource/);
  });

  it('las fuentes de la marca anterior ya no se cargan', () => {
    expect(leer('src/main.jsx')).not.toMatch(
      /fontsource[^']*\/(inter|poppins|montserrat)/,
    );
    expect(leer('package.json')).not.toMatch(
      /fontsource[^"]*\/(inter|poppins|montserrat)/,
    );
    // Ni se piden por su nombre: toda la aplicación va en Gabarito
    expect(leer('src/index.css')).not.toMatch(/'Inter|'Poppins|Montserrat/);
  });

  it('los ficheros que pide esa hoja existen', () => {
    const hoja = 'node_modules/@fontsource-variable/gabarito/index.css';
    const urls = [...leer(hoja).matchAll(/url\((\.\/files\/[^)]+)\)/g)].map(
      (m) => m[1],
    );
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(() => leer(resolve(hoja, '..', url))).not.toThrow();
    }
  });

  it('la variable cubre los pesos de la marca, del 400 al 900', () => {
    const hoja = leer('node_modules/@fontsource-variable/gabarito/index.css');
    const [, desde, hasta] = hoja.match(/font-weight: (\d+) (\d+)/);

    expect(Number(desde)).toBeLessThanOrEqual(400);
    expect(Number(hasta)).toBeGreaterThanOrEqual(900);
  });

  it('la familia se llama como la publica el paquete variable', () => {
    expect(leer('src/index.css')).toContain("'Gabarito Variable'");
    expect(
      leer('node_modules/@fontsource-variable/gabarito/index.css'),
    ).toContain("font-family: 'Gabarito Variable'");
  });

  // Gabarito pesa más que Montserrat al mismo número: cada peso con nombre baja
  // un punto (decidido el 22 dic 2026) para que los títulos no parezcan de
  // cartel. Semibold y los de abajo se quedan; ninguno baja de 400, que es el
  // más fino que tiene Gabarito
  it('los pesos con nombre bajan un punto con Gabarito', () => {
    const css = leer('src/index.css');
    const peso = (nombre) =>
      Number(css.match(new RegExp(`--font-weight-${nombre}: (\\d+);`))?.[1]);

    expect(peso('bold')).toBe(650);
    expect(peso('extrabold')).toBe(750);
    expect(peso('black')).toBe(850);
    // Los títulos (h1-h6) iban a 800 y los botones a 700: ahora leen el
    // peso del tema, para que un reajuste no los deje atrás (/code-review)
    expect(css).toMatch(
      /h6 \{[\s\S]*?font-weight: var\(--font-weight-extrabold\);/,
    );
    expect(css).toMatch(
      /\.btn-primary \{[\s\S]*?font-weight: var\(--font-weight-bold\);/,
    );
    expect(css).not.toMatch(/font-weight: \d+;/);
  });

  it('las negritas sin clase (<b>, <strong>) bajan como `font-bold`', () => {
    expect(leer('src/index.css')).toMatch(
      /b,\s*strong \{\s*font-weight: var\(--font-weight-bold\);/,
    );
  });

  // La OFL no está en la lista general de licencias: la fuente entra por su
  // nombre. Al cambiar de fuente el CI rechazaba el paquete (22 dic 2026)
  it('la puerta de licencias exceptúa a la fuente que se instala', () => {
    const licencias = leer('.github/dependency-review-config.yml');

    // Una entrada de verdad de la lista, no una línea comentada (CodeRabbit)
    const lista = licencias.slice(
      licencias.indexOf('allow-dependencies-licenses:'),
    );
    expect(lista).toMatch(/^\s+- pkg:npm\/@fontsource-variable\/gabarito\s*$/m);
    expect(licencias).not.toMatch(/fontsource[^\n]*montserrat/);
  });

  it('nada pide un peso que Gabarito no tiene (por debajo de 400)', () => {
    expect(leer('src/index.css')).not.toMatch(/font-weight: [123]00;/);
    // Ni con las clases de Tailwind: se pintarían a 400 sin avisar
    const finas = readdirSync(resolve(process.cwd(), 'src'), {
      recursive: true,
    })
      .filter((f) => /\.jsx?$/.test(f) && !/\.test\.jsx?$/.test(f))
      .filter((f) => /\bfont-(thin|extralight|light)\b/.test(leer(`src/${f}`)));

    expect(finas).toEqual([]);
  });

  it.each([
    ['vite.config.js'],
    ['index.html'],
    ['nginx-security-headers.conf'],
    ['nginx.conf'],
  ])('%s no abre la CSP a Google Fonts', (fichero) => {
    expect(leer(fichero)).not.toMatch(GOOGLE_FONTS);
  });
});

describe('precache de las fuentes', () => {
  // El service worker precachea los .woff2 al instalarse. Gabarito solo trae
  // latín y latín extendido, y se precachean los dos: el segundo, para que
  // nombres con ł, ő, ș o č se vean bien sin conexión (revisión). Un nombre en
  // cirílico o griego se pinta con la fuente del sistema: no hay fichero que
  // bajar. El patrón se queda de red por si la fuente cambia: con la de antes
  // eran 22 ficheros y unos 470 KB que cada instalación bajaba sin usarlos
  it('vite.config.js deja fuera del precache lo que no es latín ni latín extendido', () => {
    const config = leer('vite.config.js');

    // Sin depender del formato: la lista entera, y ninguna más. La segunda son las
    // cabeceras de los correos (cabecerasDeCorreo.test) y la tercera la imagen
    // para compartir un enlace (buscadores.test)
    const lista = config.match(/globIgnores: \[([\s\S]*?)\n\s*\],/)[1];
    const entradas = [...lista.matchAll(/^\s*'([^']+)',?\s*$/gm)].map(
      (m) => m[1],
    );

    expect(entradas).toEqual([
      '**/*-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese,devanagari}-*.woff2',
      'images/correo/**',
      'images/compartir/**',
    ]);
  });

  it('latín extendido entra en el precache: el patrón no lo nombra', () => {
    const patron = leer('vite.config.js').match(
      /globIgnores: \[([\s\S]*?)\n\s*\],/,
    )[1];

    expect(patron).not.toContain('latin-ext');
  });

  it('el service worker no guarda nada de Google Fonts (FE-10)', () => {
    // Una regla que ya no servía: si las fuentes volvieran de Google, se servirían un año
    // desde la caché sin comprobar su integridad
    // En cualquier forma: como dirección, como expresión regular o como nombre de caché
    expect(leer('vite.config.js')).not.toMatch(
      /googleapis|gstatic|google-fonts/,
    );
  });
});
