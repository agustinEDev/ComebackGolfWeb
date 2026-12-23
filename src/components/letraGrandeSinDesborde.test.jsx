import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import AjustesDeLaCompeticion from './competition/detail/AjustesDeLaCompeticion';
import AccionesDeLaFicha from './competition/AccionesDeLaFicha';
import TituloConNumero from './ui/TituloConNumero';
import { SettingsControlRow } from './profile/SettingsList';
import PlayerStatsCards from './dashboard/PlayerStatsCards';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave, i18n: { language: 'es' } }),
}));

/**
 * Con la letra grande de Android (130-145 %), lo que se salía en el Kind
 * (2 dic 2026, recorrido con sesión a 360 y 412 px). jsdom no mide anchos: se
 * vigila el contrato de clases; el recorrido del Kind mide de verdad.
 *
 * La regla: el texto normal se parte con `break-words` (entre palabras, y una
 * palabra solo si no cabe sola) o con guion (`hyphens-auto`); `anywhere` y
 * `break-all`, solo para lo que no tiene por dónde partirse (correos, URL).
 *
 *   #    dónde                       | qué se salía               | arreglo
 *   -----|-----------------------------|----------------------------|-----------------------------
 *   K1   ficha: Configuración        | «Límite Hándicap de        | la fila envuelve: el valor
 *        |                             | Juego:» rígida, «Sin       | baja a la derecha; etiqueta
 *        |                             | límite» fuera (73 px de    | y valor, partibles
 *        |                             | scroll lateral)            |
 *   K2   ficha: «Invitaciones» + ··· | el botón no encogía        | `min-w-0`, texto partible,
 *        |                             |                            | «···» sin encoger
 *   K3   ficha: título con número    | «Jugadores aprobados» bajo | se parte con guion
 *        |                             | la pastilla                |
 *   K4   ficha: el contenedor        | lo de dentro ensanchaba la | `min-w-0`
 *        |                             | página                     |
 *   K5   perfil: fila «Idioma»       | el selector la empujaba    | el control baja a la
 *        |                             |                            | derecha; etiqueta de 10rem
 *   K5b  fila sin control            | un hueco vacío con su gap  | sin control, sin hueco
 *   K6   panel: «Hándicap»           | no cabía en su tercio      | guion y menos margen
 *   K7   editar perfil: «Vincular    | 22 px de scroll lateral    | la fila envuelve, el botón
 *        | Google»                     |                            | baja a la derecha
 *   K8   explorar: «Por Creador» y   | fuera de su caja           | los botones envuelven; la
 *        | las insignias de estado     |                            | insignia baja si no cabe
 *   K9   textos legales              | la dirección de borrar la  | `break-words` en el `main`
 *        |                             | cuenta: 38 px laterales    |
 */
const clases = (el) => el.className.split(' ');
const leer = (ruta) => readFileSync(resolve(process.cwd(), ruta), 'utf8');

describe('letra grande: nada se sale', () => {
  it('K1: en Configuración la fila envuelve y etiqueta y valor se parten entre palabras', () => {
    render(
      <AjustesDeLaCompeticion
        competition={{ createdAt: null, maxPlayingHandicap: null }}
        t={(clave) => clave}
        conClasificacion={false}
      />,
    );

    const etiqueta = screen.getByText('detail.settings.maxPlayingHandicap');
    const fila = etiqueta.parentElement;
    expect(clases(fila)).toEqual(
      expect.arrayContaining(['flex', 'flex-wrap', 'md:block']),
    );
    expect(clases(etiqueta)).toEqual(
      expect.arrayContaining(['min-w-0', 'break-words']),
    );
    expect(clases(etiqueta)).not.toContain('shrink-0');
    const valor = fila.querySelector('p');
    expect(clases(valor)).toEqual(
      expect.arrayContaining(['ml-auto', 'min-w-0', 'break-words']),
    );
    for (const el of [etiqueta, valor])
      expect(el.className).not.toMatch(/anywhere|break-all/);
  });

  it('K2: el botón principal encoge y su texto se parte; el «···», no', () => {
    render(
      <AccionesDeLaFicha
        principal={{ id: 'inv', label: 'Invitaciones', onClick: vi.fn() }}
        acciones={[{ id: 'a', label: 'Editar', onClick: vi.fn() }]}
        destructivas={[]}
        t={(clave) => clave}
      />,
    );

    const principal = screen.getByTestId('accion-principal');
    expect(clases(principal)).toEqual(
      expect.arrayContaining(['min-w-0', 'flex-1']),
    );
    expect(clases(screen.getByText('Invitaciones'))).toEqual(
      expect.arrayContaining(['min-w-0', 'break-words']),
    );
    expect(clases(screen.getByTestId('menu-acciones').parentElement)).toContain(
      'shrink-0',
    );
  });

  it('K3: el título de una sección se parte con guion, y la pastilla no encoge', () => {
    render(
      <div className="flex">
        <TituloConNumero texto="Jugadores aprobados" numero={1} />
      </div>,
    );

    const texto = screen.getByText('Jugadores aprobados');
    expect(clases(texto)).toEqual(
      expect.arrayContaining([
        'min-w-0',
        'flex-1',
        'break-words',
        'hyphens-auto',
      ]),
    );
    expect(texto.className).not.toMatch(/anywhere|break-all/);
  });

  it('K4: el contenedor de la ficha no ensancha la página', () => {
    expect(leer('src/pages/CompetitionDetail.jsx')).toContain(
      'layout-content-container flex min-w-0 flex-col',
    );
  });

  it('K5: la fila con control envuelve; el control baja a la derecha', () => {
    render(
      <SettingsControlRow label="Idioma">
        <button type="button">ES</button>
      </SettingsControlRow>,
    );

    expect(clases(screen.getByTestId('fila-con-control'))).toEqual(
      expect.arrayContaining(['flex', 'flex-wrap']),
    );
    expect(
      clases(screen.getByText('Idioma').parentElement.parentElement),
    ).toEqual(expect.arrayContaining(['min-w-0', 'flex-[1_1_10rem]']));
    expect(
      clases(screen.getByRole('button', { name: 'ES' }).parentElement),
    ).toEqual(expect.arrayContaining(['ml-auto', 'shrink-0']));
  });

  it('K5b: sin control, no pinta su hueco', () => {
    render(<SettingsControlRow label="Solo texto" />);

    const fila = screen.getByTestId('fila-con-control');
    expect(fila.children).toHaveLength(1);
    expect(fila.querySelector('.ml-auto')).toBeNull();
  });

  it('K6: la etiqueta de las cifras del panel se parte con guion', () => {
    render(
      <MemoryRouter>
        <PlayerStatsCards stats={null} fallbackHandicap={30} />
      </MemoryRouter>,
    );

    const etiquetas = screen
      .getByTestId('player-stats-cards')
      .querySelectorAll('p.mt-2');
    expect(etiquetas.length).toBe(3);
    for (const p of etiquetas) {
      expect(clases(p)).toEqual(
        expect.arrayContaining(['break-words', 'hyphens-auto']),
      );
      expect(clases(p.parentElement)).toEqual(
        expect.arrayContaining(['min-w-0', 'p-2.5', 'md:p-6']),
      );
    }
  });

  it('K7: la fila de Google envuelve y su botón baja a la derecha', () => {
    const fuente = leer('src/pages/EditProfile.jsx');

    expect(fuente).toMatch(
      /data-testid="cuenta-de-google"\s+className="flex flex-wrap items-center justify-between/,
    );
    // Con cualquier salto entre los atributos: el formateador los parte según
    // lo dentro que quede la fila (23 dic 2026, los bloques en carrusel)
    expect(fuente).toMatch(
      /data-testid="accion-de-google"\s+className="ml-auto"/,
    );
  });

  it('K8: en explorar, los botones de buscar por envuelven y la insignia no encoge', () => {
    const fuente = leer('src/pages/BrowseCompetitions.jsx');

    expect(
      fuente.match(/<div className="flex flex-wrap gap-2">/g),
    ).toHaveLength(2);
    expect(fuente).not.toMatch(/<div className="flex gap-2">\s*<button/);
    expect(fuente).toMatch(
      /flex flex-wrap justify-between items-start[^"]*mb-2">\s*<h3 className="min-w-0 flex-1 break-words/,
    );
    expect(fuente).toMatch(
      /data-testid="insignia-de-estado"\s+className=\{`inline-block shrink-0/,
    );
  });

  it.each([
    'src/pages/public/Privacy.jsx',
    'src/pages/public/Terms.jsx',
    'src/pages/public/Cookies.jsx',
    'src/pages/public/LegalNotice.jsx',
  ])('K9: %s parte lo que no tiene por dónde', (ruta) => {
    expect(leer(ruta)).toMatch(/<main className="[^"]*\bbreak-words\b/);
  });
});
