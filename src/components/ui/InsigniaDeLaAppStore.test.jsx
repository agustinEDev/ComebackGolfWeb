import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import InsigniaDeLaAppStore from './InsigniaDeLaAppStore';

/**
 * La insignia oficial de Apple, tal cual, con su enlace a la ficha de la app.
 *
 *   #   qué se mira          | qué tiene que pasar
 *   ----|---------------------|-----------------------------------------------
 *   I1  el enlace            | a la ficha de la App Store, en otra pestaña y
 *                            | sin dar acceso a esta (`noopener noreferrer`);
 *                            | se anuncia una vez, con el texto de la insignia
 *   I2  el idioma            | la insignia en el suyo
 *   I3  mientras carga       | ancho y alto fijos (40 px de alto, el mínimo
 *                            | de Apple): la página no salta
 *   I4  el tema              | negra en claro y blanca en oscuro; el CSS
 *                            | esconde la que no toca (`solo-claro`,
 *                            | `solo-oscuro`), como el logo
 *   I5  sobre un fondo que   | al revés: blanca en claro y negra en oscuro
 *       se invierte con el   | (el bloque final de la landing)
 *       tema                 |
 *   I6  sobre un fondo       | solo la blanca (el aviso de abajo, verde
 *       siempre oscuro       | oscuro en los dos temas)
 *   I7  la escondida         | no se descarga: `loading="lazy"`, y el
 *                            | navegador no pide una imagen que no se pinta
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

const imagenes = (container) => [...container.querySelectorAll('img')];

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

  it('I1: las imágenes no se anuncian por su cuenta: lo dice el enlace, una vez', () => {
    const { container } = render(<InsigniaDeLaAppStore />);

    expect(screen.queryAllByRole('img')).toHaveLength(0);
    imagenes(container).forEach((img) => {
      expect(img).toHaveAttribute('alt', '');
    });
  });

  it('I2 e I4: en español, la negra para el tema claro y la blanca para el oscuro', () => {
    const { container } = render(<InsigniaDeLaAppStore />);

    const [negra, blanca] = imagenes(container);
    expect(negra).toHaveAttribute(
      'src',
      '/images/tiendas/app-store-negra-es.svg',
    );
    expect(negra).toHaveClass('solo-claro');
    expect(blanca).toHaveAttribute(
      'src',
      '/images/tiendas/app-store-blanca-es.svg',
    );
    expect(blanca).toHaveClass('solo-oscuro');
  });

  it('I2: en inglés, las inglesas', () => {
    idioma = 'en';
    const { container } = render(<InsigniaDeLaAppStore />);

    expect(screen.getByRole('link')).toHaveAccessibleName(
      'Download on the App Store',
    );
    expect(imagenes(container).map((img) => img.getAttribute('src'))).toEqual([
      '/images/tiendas/app-store-negra-en.svg',
      '/images/tiendas/app-store-blanca-en.svg',
    ]);
  });

  it('I3: cada imagen trae su tamaño, 40 px de alto', () => {
    const { container } = render(<InsigniaDeLaAppStore />);

    imagenes(container).forEach((img) => {
      expect(img).toHaveAttribute('height', '40');
      expect(img).toHaveAttribute('width', '120');
    });
  });

  it('I5: sobre un fondo que se invierte con el tema, al revés', () => {
    const { container } = render(<InsigniaDeLaAppStore fondo="invertido" />);

    const [negra, blanca] = imagenes(container);
    expect(negra).toHaveAttribute(
      'src',
      '/images/tiendas/app-store-negra-es.svg',
    );
    expect(negra).toHaveClass('solo-oscuro');
    expect(blanca).toHaveClass('solo-claro');
  });

  it('I6: sobre un fondo siempre oscuro, solo la blanca', () => {
    const { container } = render(<InsigniaDeLaAppStore fondo="oscuro" />);

    const todas = imagenes(container);
    expect(todas).toHaveLength(1);
    expect(todas[0]).toHaveAttribute(
      'src',
      '/images/tiendas/app-store-blanca-es.svg',
    );
    expect(todas[0]).not.toHaveClass('solo-claro');
    expect(todas[0]).not.toHaveClass('solo-oscuro');
  });

  it('I7: las imágenes se cargan en diferido: la escondida no se descarga', () => {
    const { container } = render(<InsigniaDeLaAppStore />);

    imagenes(container).forEach((img) => {
      expect(img).toHaveAttribute('loading', 'lazy');
    });
  });

  it('un fondo desconocido no rompe nada: se usa el de la página', () => {
    const { container } = render(<InsigniaDeLaAppStore fondo="raro" />);

    expect(imagenes(container)).toHaveLength(2);
    expect(imagenes(container)[0]).toHaveClass('solo-claro');
  });

  it('I3: más grande cuando se pide, con sus proporciones (52 px, 156 de ancho)', () => {
    const { container } = render(<InsigniaDeLaAppStore alto={52} />);

    imagenes(container).forEach((img) => {
      expect(img).toHaveAttribute('height', '52');
      expect(img).toHaveAttribute('width', '156');
      // En rem: crece con la letra que elija el usuario, como el texto
      expect(img.style.height).toBe('3.25rem');
    });
  });

  it('I3: nunca por debajo de los 40 px que pide Apple, ni con un alto raro', () => {
    const { container: pequeña } = render(<InsigniaDeLaAppStore alto={30} />);
    const { container: rara } = render(<InsigniaDeLaAppStore alto="grande" />);

    [...imagenes(pequeña), ...imagenes(rara)].forEach((img) => {
      expect(img).toHaveAttribute('height', '40');
      expect(img).toHaveAttribute('width', '120');
    });
  });
});
