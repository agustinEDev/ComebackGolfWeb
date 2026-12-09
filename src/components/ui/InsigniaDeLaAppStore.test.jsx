import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import InsigniaDeLaAppStore from './InsigniaDeLaAppStore';

/**
 * La insignia oficial de Apple, tal cual, con su enlace a la ficha de la app.
 *
 *   #   qué se mira          | qué tiene que pasar
 *   ----|---------------------|-----------------------------------------------
 *   I1  el enlace            | a la ficha de la App Store, en otra pestaña y
 *                            | sin dar acceso a esta (`noopener noreferrer`)
 *   I2  el idioma            | la insignia y su texto alternativo, en el suyo
 *   I3  mientras carga       | ancho y alto fijos (40 px de alto, el mínimo
 *                            | de Apple): la página no salta
 */
let idioma = 'es';
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k) =>
      ({
        'appStore.badgeAlt':
          idioma === 'es'
            ? 'Consíguelo en el App Store'
            : 'Download on the App Store',
      })[k] ?? k,
    i18n: { language: idioma },
  }),
}));

describe('InsigniaDeLaAppStore', () => {
  beforeEach(() => {
    idioma = 'es';
  });

  it('I1: enlaza a la ficha de la App Store en otra pestaña, sin opener ni referer', () => {
    render(<InsigniaDeLaAppStore />);

    const enlace = screen.getByRole('link', {
      name: 'Consíguelo en el App Store',
    });
    expect(enlace).toHaveAttribute(
      'href',
      'https://apps.apple.com/app/comeback-golf/id6842559469',
    );
    expect(enlace).toHaveAttribute('target', '_blank');
    expect(enlace).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('I2: en español, la insignia española', () => {
    render(<InsigniaDeLaAppStore />);

    expect(
      screen.getByRole('img', { name: 'Consíguelo en el App Store' }),
    ).toHaveAttribute('src', '/images/tiendas/app-store-es.svg');
  });

  it('I2: en inglés, la inglesa', () => {
    idioma = 'en';
    render(<InsigniaDeLaAppStore />);

    expect(
      screen.getByRole('img', { name: 'Download on the App Store' }),
    ).toHaveAttribute('src', '/images/tiendas/app-store-en.svg');
  });

  it('I3: la imagen trae su tamaño, 40 px de alto', () => {
    render(<InsigniaDeLaAppStore />);

    const imagen = screen.getByRole('img');
    expect(imagen).toHaveAttribute('height', '40');
    expect(imagen).toHaveAttribute('width');
  });
});
