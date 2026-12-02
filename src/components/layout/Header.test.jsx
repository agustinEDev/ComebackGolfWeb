import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import Header from './Header';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => key,
    i18n: { language: 'es', changeLanguage: vi.fn() },
  }),
}));

vi.mock('../ui/LanguageSwitcher', () => ({
  default: () => <div data-testid="language-switcher" />,
}));

const renderHeader = (ruta = '/', props = {}) =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Header {...props} />
    </MemoryRouter>,
  );

/**
 * «Registrarse» y «Entrar» (FE #314; 2 dic 2026, letra grande de Android):
 *
 *   #   ancho        | dónde están                  | el logo
 *   ----|--------------|------------------------------|------------------------
 *   M1  móvil (<md)  | DENTRO del menú, los primeros | una línea, 42/50 px
 *   M2  md a lg      | en la barra, junto al menú;   | monograma + nombre
 *                    | en el menú se esconden        |
 *   M3  desde lg     | en la barra completa          | monograma + nombre
 *   M4  el menú      | al pulsar una acción se cierra; sigue siendo el botón
 *                    | con su nombre accesible de siempre
 *   M5  el botón     | dice si está abierto (`aria-expanded`) y qué abre
 *                    | (`aria-controls`, el id del menú)
 *   M6  Escape con el foco DENTRO del menú | lo cierra y el foco vuelve
 *                    | al botón (revisión de la PR #121)
 *   M6c Escape con el foco en el botón | lo cierra; el foco sigue ahí
 *   M6d Escape con el foco FUERA (en otro componente) | no lo toca: el
 *                    | manejador va en el envoltorio, no en `document`
 *                    | (CodeRabbit, PR #121)
 */
describe('Header', () => {
  it('L3: en la portada el idioma sigue en la barra', () => {
    // Quien llega por primera vez no tiene un desplegable de cuenta donde
    // buscarlo; en la cabecera con sesión sí se movió ahí (FE #680)
    renderHeader();

    expect(screen.getAllByTestId('language-switcher').length).toBeGreaterThan(
      0,
    );
  });

  it('M2/M3: fuera del menú, en la barra desde md', () => {
    renderHeader();

    const loginLinks = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href') === '/login');
    const registerLinks = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href') === '/register');

    // una en la barra completa (lg) y otra en la compacta (md a lg)
    expect(loginLinks).toHaveLength(2);
    expect(registerLinks).toHaveLength(2);
    expect(
      screen.getByTestId('acciones-compactas').className.split(' '),
    ).toEqual(expect.arrayContaining(['hidden', 'md:flex', 'lg:hidden']));
    // Un enlace con aspecto de botón, sin un botón dentro: eran dos paradas del
    // tabulador por acción y HTML no válido (revisión, 26 nov 2026)
    for (const enlace of [...loginLinks, ...registerLinks]) {
      expect(enlace.querySelector('button')).toBeNull();
      expect(enlace.className).toContain('rounded-none');
    }
  });

  it('M1: en el móvil, las dos acciones dentro del menú, las primeras', () => {
    renderHeader();

    fireEvent.click(screen.getByLabelText('header.toggleMenu'));

    const menu = screen.getByTestId('mobile-menu');
    const menuLinks = within(menu)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'));

    expect(menuLinks.slice(0, 2)).toEqual(['/register', '/login']);
    expect(menuLinks).toContain('/pricing');
    expect(menuLinks).toContain('/contact');
    // Con el nombre corto, el de la barra
    expect(within(menu).getByText('header.signInShort')).toBeInTheDocument();
    expect(within(menu).getByText('header.register')).toBeInTheDocument();
  });

  it('M2: desde md, en el menú se esconden (ya están en la barra)', () => {
    renderHeader();

    fireEvent.click(screen.getByLabelText('header.toggleMenu'));

    expect(
      screen.getByTestId('acciones-en-el-menu').className.split(' '),
    ).toContain('md:hidden');
  });

  it('M5: el botón dice si está abierto y qué abre', () => {
    renderHeader();
    const boton = screen.getByRole('button', { name: 'header.toggleMenu' });

    expect(boton).toHaveAttribute('aria-expanded', 'false');
    expect(boton).not.toHaveAttribute('aria-controls');

    fireEvent.click(boton);

    expect(boton).toHaveAttribute('aria-expanded', 'true');
    expect(boton.getAttribute('aria-controls')).toBe(
      screen.getByTestId('mobile-menu').id,
    );
  });

  it('M6: Escape cierra el menú y el foco vuelve al botón', () => {
    renderHeader();
    const boton = screen.getByRole('button', { name: 'header.toggleMenu' });
    fireEvent.click(boton);
    const registrarse = within(screen.getByTestId('mobile-menu')).getByText(
      'header.register',
    );
    registrarse.focus();

    fireEvent.keyDown(registrarse, { key: 'Escape' });

    expect(screen.queryByTestId('mobile-menu')).not.toBeInTheDocument();
    expect(boton).toHaveFocus();
    expect(boton).toHaveAttribute('aria-expanded', 'false');
  });

  it('M6b: otra tecla no lo cierra', () => {
    renderHeader();
    const boton = screen.getByRole('button', { name: 'header.toggleMenu' });
    fireEvent.click(boton);

    fireEvent.keyDown(boton, { key: 'Enter' });

    expect(screen.getByTestId('mobile-menu')).toBeInTheDocument();
  });

  it('M6c: con el foco en el botón, Escape lo cierra y el foco se queda', () => {
    renderHeader();
    const boton = screen.getByRole('button', { name: 'header.toggleMenu' });
    fireEvent.click(boton);
    boton.focus();

    fireEvent.keyDown(boton, { key: 'Escape' });

    expect(screen.queryByTestId('mobile-menu')).not.toBeInTheDocument();
    expect(boton).toHaveFocus();
  });

  it('M6d: un Escape de otro componente no lo cierra ni mueve el foco', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Header />
        <input aria-label="otro" />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'header.toggleMenu' }));
    const otro = screen.getByLabelText('otro');
    otro.focus();

    fireEvent.keyDown(otro, { key: 'Escape' });
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.getByTestId('mobile-menu')).toBeInTheDocument();
    expect(otro).toHaveFocus();
  });

  it('M4: pulsar una acción del menú lo cierra', () => {
    renderHeader('/pricing');

    fireEvent.click(screen.getByLabelText('header.toggleMenu'));
    fireEvent.click(
      within(screen.getByTestId('mobile-menu')).getByText('header.register'),
    );

    expect(screen.queryByTestId('mobile-menu')).not.toBeInTheDocument();
  });

  // Por defecto va el wordmark, que ya es el nombre: no hay texto al lado. En
  // el móvil, el de una línea y grande, como en la cabecera de la app: los
  // botones se fueron al menú (M1). En ancho, también el de una línea
  it.each(['/', '/pricing'])(
    'en %s, por defecto: el wordmark en una línea, grande en el móvil',
    (ruta) => {
      renderHeader(ruta);

      const [logo] = screen
        .getByTestId('nombre-en-movil')
        .querySelectorAll('img');
      expect(logo).toHaveAttribute('src', '/brand/wordmark-linea-deep.svg');
      expect(logo).toHaveAttribute('alt', 'brandMarkAlt');
      expect(logo.className.split(' ')).toEqual(
        expect.arrayContaining(['h-[42px]', 'min-[360px]:h-[50px]']),
      );
      expect(
        screen.getByTestId('nombre-en-ancho').querySelector('img'),
      ).toHaveAttribute('src', '/brand/wordmark-linea-deep.svg');
      expect(
        screen.queryByText(/RyderCup|Comeback Golf/),
      ).not.toBeInTheDocument();
    },
  );

  // La página que ya enseña el nombre en grande —la portada, en su título— pide
  // la cabecera con el monograma solo, para no repetir el logo en la pantalla
  // (Agustín, 25 nov 2026). Lo pide ella: la cabecera no lo deduce de la ruta
  it.each(['/', '/pricing'])(
    'en %s, con `soloMonograma`: el monograma, que lleva el nombre de la marca',
    (ruta) => {
      renderHeader(ruta, { soloMonograma: true });

      expect(screen.queryByTestId('nombre-en-movil')).not.toBeInTheDocument();
      expect(screen.queryByTestId('nombre-en-ancho')).not.toBeInTheDocument();
      const [monograma] = screen
        .getByTestId('monograma-de-cabecera')
        .querySelectorAll('img');
      expect(monograma).toHaveAttribute('src', '/brand/stamp-deep.svg');
      expect(monograma).toHaveAttribute('alt', 'brandMarkAlt');
    },
  );

  /**
   * La versión completa necesita 928 px en español, y aparecía desde 768: entre
   * medias la página se desplazaba en horizontal (FE #689). El modo compacto
   * —marca, «Registrarse», «Entrar» y el menú— se mantiene hasta lg.
   */
  describe('el modo compacto llega hasta lg (FE #689)', () => {
    it('C1: la versión completa, solo desde lg', () => {
      // jsdom no mide anchos: se vigila el contrato de clases. Que de verdad
      // quepa se midió con Playwright en los anchos que importan
      renderHeader();

      expect(screen.getByTestId('cabecera-completa')).toHaveClass(
        'hidden',
        'lg:flex',
      );
    });

    it('C2: las dos acciones y el menú compactos, hasta lg', () => {
      renderHeader();

      expect(screen.getByTestId('acciones-compactas')).toHaveClass('lg:hidden');
      expect(
        screen.getByLabelText('header.toggleMenu').parentElement,
      ).toHaveClass('lg:hidden');
    });
  });
});
