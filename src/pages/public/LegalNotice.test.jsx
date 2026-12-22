import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import es from '../../i18n/locales/es/legal.json';
import en from '../../i18n/locales/en/legal.json';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave, i18n: { language: 'es' } }),
}));
// La cabecera y el pie tienen sus propios tests; aquí solo estorban
vi.mock('../../components/layout/Header', () => ({ default: () => null }));
vi.mock('../../components/layout/Footer', () => ({ default: () => null }));
// «Volver» tira el `user` de una sesion muerta, y vive bajo el AuthProvider
vi.mock('../../hooks/useAuthContext', () => ({
  useAuthContext: () => ({ clearAuth: vi.fn() }),
}));

const { default: LegalNotice } = await import('./LegalNotice');

/**
 * Aviso Legal (auditoría del 20 oct 2026). La LSSI pide que un sitio que presta
 * un servicio identifique a su titular de forma permanente, fácil y directa: el
 * servicio lo presta una persona física, no una empresa con el nombre comercial.
 */

const abrir = () =>
  render(
    <MemoryRouter>
      <LegalNotice />
    </MemoryRouter>,
  );

const todoElTexto = (bloque) => JSON.stringify(bloque);

describe('Aviso Legal · la página', () => {
  it('A1: pinta el título, la fecha y todas sus secciones', () => {
    abrir();

    expect(
      screen.getByRole('heading', { level: 1, name: 'legalNotice.title' }),
    ).toBeInTheDocument();
    expect(screen.getByText('legalNotice.lastUpdated')).toBeInTheDocument();
    for (const n of [1, 2, 3, 4, 5, 6, 7]) {
      expect(
        screen.getByRole('heading', {
          level: 2,
          name: `legalNotice.section${n}.title`,
        }),
      ).toBeInTheDocument();
    }
  });

  it.each([
    ['rfeg', 'https://www.rfegolf.es'],
    ['osm', 'https://www.openstreetmap.org/copyright'],
    ['pnoa', 'https://www.scne.es'],
    ['icgc', 'https://www.icgc.cat'],
    ['geoeuskadi', 'https://www.geo.euskadi.eus'],
    ['idena', 'https://idena.navarra.es'],
    [
      'maplibre',
      'https://github.com/maplibre/maplibre-gl-js/blob/main/LICENSE.txt',
    ],
    ['fonts', 'https://openfontlicense.org'],
  ])('F5: la fuente %s enlaza a %s en pestaña nueva', (fuente, url) => {
    abrir();

    const enlace = screen.getByRole('link', {
      name: `legalNotice.section6.sources.${fuente}.name`,
    });
    expect(enlace).toHaveAttribute('href', url);
    expect(enlace).toHaveAttribute('target', '_blank');
    expect(enlace).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(
      screen.getByText(`legalNotice.section6.sources.${fuente}.detail`),
    ).toBeInTheDocument();
  });

  it('F5 (revisión): la URL de la RFEG sale de la constante compartida, no de un literal', () => {
    const pagina = readFileSync(
      resolve(process.cwd(), 'src/pages/public/LegalNotice.jsx'),
      'utf8',
    );

    expect(pagina).toContain('URL_RFEG');
    expect(pagina).not.toContain('https://www.rfegolf.es');
  });

  it('A2: tiene su ruta en App.jsx', () => {
    const app = readFileSync(resolve(process.cwd(), 'src/App.jsx'), 'utf8');

    expect(app).toContain('<Route path="/legal" element={<LegalNotice />} />');
  });
});

describe('Aviso Legal · los textos', () => {
  it.each([
    ['es', es],
    ['en', en],
  ])(
    'A1/A5 (%s): identifica al titular con nombre, NIF, domicilio y correo',
    (_idioma, textos) => {
      const titular = textos.legalNotice.section1.content;

      expect(titular).toContain('Agustín Estévez Domínguez');
      expect(titular).toContain('76826889N');
      expect(titular).toContain('Germán Adrio Sobrido, 10 - 1D');
      expect(titular).toContain('36003 Pontevedra');
      expect(titular).toContain('hola@comebackgolf.com');
    },
  );

  it.each([
    // 24 nov 2026: el servicio pasa a llamarse Comeback Golf. 1 dic 2026: la
    // RFEG también se consulta al registrarse y al entrar
    ['es', es, '1 de diciembre de 2026'],
    ['en', en, '1 December 2026'],
  ])('A1 (%s): fecha de la última actualización', (_idioma, textos, fecha) => {
    expect(textos.legalNotice.lastUpdated).toContain(fecha);
  });

  it.each([
    ['es', es, /ley española/i, /consumidor/i],
    ['en', en, /Spanish law/i, /consumer/i],
  ])(
    'A1 (%s): ley española sin quitar los derechos del consumidor',
    (_idioma, textos, ley, consumidor) => {
      const texto = textos.legalNotice.section7.content;

      expect(texto).toMatch(ley);
      expect(texto).toMatch(consumidor);
    },
  );

  it.each([
    ['es', es],
    ['en', en],
  ])('F5 (%s): fuentes de datos con sus licencias', (_idioma, textos) => {
    const fuentes = todoElTexto(textos.legalNotice.section6);

    expect(fuentes).toContain('RFEG');
    expect(fuentes).toContain('© OpenStreetMap contributors');
    expect(fuentes).toContain('ODbL');
    expect(fuentes).toContain('PNOA');
    expect(fuentes).toContain('IGN');
    expect(fuentes).toContain('ICGC');
    expect(fuentes).toContain('geoEuskadi');
    expect(fuentes).toContain('IDENA');
    expect(fuentes).toContain('CC BY 4.0');
    expect(fuentes).toContain('MapLibre');
    expect(fuentes).toContain('BSD-3-Clause');
    // La tipografía, servida desde la propia aplicación (revisión). Desde el
    // 22 dic 2026 es Gabarito, la de la marca: Montserrat, Inter y Poppins ya
    // no se distribuyen, y el aviso no puede seguir atribuyéndolas
    expect(fuentes).toContain('Gabarito');
    expect(fuentes).not.toMatch(/Inter\b|Poppins|Montserrat/);
    expect(fuentes).toContain('SIL Open Font License 1.1');
    expect(fuentes).toContain('OFL-1.1');
  });

  it.each([
    ['es', es],
    ['en', en],
  ])(
    'A1 (%s): no presenta el nombre comercial como si fuera la empresa titular',
    (_idioma, textos) => {
      expect(textos.legalNotice.section1.content).not.toMatch(
        /operado por RyderCupFriends|operated by RyderCupFriends/i,
      );
    },
  );
});
