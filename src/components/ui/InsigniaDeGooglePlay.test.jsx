import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import InsigniaDeGooglePlay from './InsigniaDeGooglePlay';

/**
 * La insignia oficial de Google, tal cual, con su enlace a la ficha de la app.
 *
 *   #   qué se mira          | qué tiene que pasar
 *   ----|---------------------|-----------------------------------------------
 *   P1  el enlace            | a la ficha de Google Play, en otra pestaña y
 *                            | sin dar acceso a esta (`noopener noreferrer`);
 *                            | se anuncia una vez, con el texto de la insignia
 *   P2  el idioma            | la insignia en el suyo
 *   P3  mientras carga       | ancho y alto fijos (40 px de alto por defecto,
 *                            | nunca menos): la página no salta
 *   P4  el tema              | una sola imagen, la misma en claro y en oscuro
 *   P5  el alto              | en `rem`: crece con la letra del usuario
 *   P6  otra ficha           | la que se le diga (la usan las páginas de un
 *                            | enlace en sus pruebas)
 */
let idioma = 'es';
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k) =>
      ({
        'googlePlay.badgeAlt':
          idioma === 'es'
            ? 'Disponible en Google Play'
            : 'Get it on Google Play',
      })[k] ?? k,
    i18n: { language: idioma },
  }),
}));

const imagenes = (container) => [...container.querySelectorAll('img')];

describe('InsigniaDeGooglePlay', () => {
  beforeEach(() => {
    idioma = 'es';
  });

  it('P1: enlaza a la ficha de Google Play en otra pestaña, sin opener ni referer', () => {
    render(<InsigniaDeGooglePlay />);

    const enlace = screen.getByRole('link', {
      name: 'Disponible en Google Play',
    });
    expect(enlace).toHaveAttribute(
      'href',
      'https://play.google.com/store/apps/details?id=com.comebackgolf.app',
    );
    expect(enlace).toHaveAttribute('target', '_blank');
    expect(enlace).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('P1: la imagen no se anuncia por su cuenta: lo dice el enlace, una vez', () => {
    const { container } = render(<InsigniaDeGooglePlay />);

    expect(screen.queryAllByRole('img')).toHaveLength(0);
    expect(imagenes(container)[0]).toHaveAttribute('alt', '');
  });

  it('P2 y P4: en español, una sola imagen, la española, sin clases de tema', () => {
    const { container } = render(<InsigniaDeGooglePlay />);

    const todas = imagenes(container);
    expect(todas).toHaveLength(1);
    expect(todas[0]).toHaveAttribute(
      'src',
      '/images/tiendas/google-play-es.png',
    );
    expect(todas[0]).not.toHaveClass('solo-claro');
    expect(todas[0]).not.toHaveClass('solo-oscuro');
  });

  it('P2: en inglés, la inglesa', () => {
    idioma = 'en';
    const { container } = render(<InsigniaDeGooglePlay />);

    expect(screen.getByRole('link')).toHaveAccessibleName(
      'Get it on Google Play',
    );
    expect(imagenes(container)[0]).toHaveAttribute(
      'src',
      '/images/tiendas/google-play-en.png',
    );
  });

  it('P3: trae su tamaño, 40 px de alto y el ancho de sus proporciones', () => {
    const { container } = render(<InsigniaDeGooglePlay />);

    expect(imagenes(container)[0]).toHaveAttribute('height', '40');
    expect(imagenes(container)[0]).toHaveAttribute('width', '134');
  });

  it.each([
    [52, '52', '175', '3.25rem'],
    [20, '40', '134', '2.5rem'],
    ['grande', '40', '134', '2.5rem'],
  ])('P3 y P5: con alto %s, %s × %s y %s', (alto, altura, ancho, rem) => {
    const { container } = render(<InsigniaDeGooglePlay alto={alto} />);

    const [imagen] = imagenes(container);
    expect(imagen).toHaveAttribute('height', altura);
    expect(imagen).toHaveAttribute('width', ancho);
    expect(imagen.style.height).toBe(rem);
  });

  it('P6: con otra ficha, enlaza a esa', () => {
    render(<InsigniaDeGooglePlay enlace="https://play.google.com/x" />);

    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      'https://play.google.com/x',
    );
  });
});
