// src/components/ui/CountryAutocomplete.test.jsx

import { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import CountryAutocomplete from './CountryAutocomplete';
import ModalShell from './ModalShell';
// Los 200 países tal y como los devuelve la API de producción. Con cuatro, el
// elegido siempre cae dentro del tope de 50 y el posicionamiento no puede fallar
import CATALOGO from './__fixtures__/countries.json';

// El idioma vive en un objeto mutable en vez de fijo: el orden de la lista
// depende de él, así que hay que poder cambiarlo dentro de un test. vi.hoisted
// es lo que permite que la fábrica del mock, que se iza, lo alcance.
const i18nState = vi.hoisted(() => ({ language: 'es' }));

// Se imita a i18next: con defaultValue se usa ese texto. El idioma por defecto
// es español, que es justo el caso donde el componente antiguo enseñaba los
// nombres en inglés
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    // Con opciones, su defaultValue con {{count}} ya sustituido: los avisos de
    // «N países más / antes» se comprueban por la cifra que dicen
    t: (key, fallback) => {
      if (typeof fallback === 'string') return fallback;
      if (fallback?.defaultValue)
        return fallback.defaultValue.replace('{{count}}', fallback.count);
      return key;
    },
    i18n: { language: i18nState.language },
  }),
}));

afterEach(() => {
  i18nState.language = 'es';
});

const COUNTRIES = [
  { code: 'ES', name_en: 'Spain', name_es: 'España' },
  { code: 'PT', name_en: 'Portugal', name_es: 'Portugal' },
  { code: 'FR', name_en: 'France', name_es: 'Francia' },
  { code: 'DE', name_en: 'Germany', name_es: 'Alemania' },
];

const renderSelect = (props = {}) =>
  render(
    <CountryAutocomplete
      countries={COUNTRIES}
      value=""
      onChange={vi.fn()}
      {...props}
    />,
  );

const open = () =>
  fireEvent.click(screen.getByTestId('country-autocomplete-trigger'));
const type = (text) =>
  fireEvent.change(screen.getByTestId('country-autocomplete-search'), {
    target: { value: text },
  });

/** Nombres de país visibles en la lista desplegada. */
const visibleOptions = () =>
  screen.getAllByRole('option').map((option) => option.textContent);

/** Igual, pero sin el código de país que cada opción lleva al final. */
const visibleNames = () =>
  screen
    .getAllByRole('option')
    .map((option) => option.querySelector('.truncate')?.textContent);

// El control es controlado: quien lo usa decide el país elegido
const Controlled = ({ onChange }) => {
  const [value, setValue] = useState('');
  return (
    <CountryAutocomplete
      countries={COUNTRIES}
      value={value}
      onChange={(code) => {
        setValue(code);
        onChange(code);
      }}
    />
  );
};

describe('CountryAutocomplete', () => {
  it('la lista flota sobre lo de debajo, como siempre', () => {
    renderSelect();
    open();

    const lista = screen.getByTestId('country-autocomplete-desplegable');
    expect(lista.className).toContain('absolute');
    expect(lista.className).not.toContain('relative');
  });

  it('dentro de algo que recorta (el carrusel del perfil) va en el flujo y empuja lo de debajo', () => {
    renderSelect({ desplegableEnElFlujo: true });
    open();

    const lista = screen.getByTestId('country-autocomplete-desplegable');
    expect(lista.className).toContain('relative');
    expect(lista.className).not.toContain('absolute');
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('no despliega nada hasta que se abre', () => {
    renderSelect();

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('afina la lista según se escribe', () => {
    // Es la razón de ser del componente: con 200 países, el select nativo
    // obligaba a recorrer el mundo entero para llegar a Portugal
    renderSelect();
    open();
    expect(visibleOptions()).toHaveLength(4);

    type('Por');

    expect(visibleOptions()).toHaveLength(1);
    expect(screen.getByRole('option')).toHaveTextContent('Portugal');
  });

  it('encuentra por el nombre en inglés aunque la aplicación esté en español', () => {
    renderSelect();
    open();

    type('Spain');

    expect(visibleOptions()).toHaveLength(1);
    expect(screen.getByRole('option')).toHaveTextContent('España');
  });

  it('encuentra por el código de país', () => {
    renderSelect();
    open();

    type('de');

    // "de" aparece en el código DE y dentro de nombres largos: lo que importa
    // es que Alemania esté entre los resultados
    expect(visibleOptions().join(' ')).toContain('Alemania');
  });

  it('enseña el nombre en el idioma activo, no siempre en inglés', () => {
    renderSelect();
    open();

    const names = visibleOptions().join(' ');
    expect(names).toContain('España');
    expect(names).toContain('Alemania');
    expect(names).not.toContain('Germany');
  });

  // El listado llega del backend ordenado por el nombre en inglés, y se pinta el
  // del idioma activo. Estos cuatro son el ejemplo exacto de la issue: en inglés
  // van seguidos, en español quedan entreverados.
  const ORDENADOS_EN_INGLES = [
    { code: 'ZA', name_en: 'South Africa', name_es: 'Sudáfrica' },
    { code: 'KR', name_en: 'South Korea', name_es: 'Corea del Sur' },
    { code: 'SS', name_en: 'South Sudan', name_es: 'Sudán del Sur' },
    { code: 'ES', name_en: 'Spain', name_es: 'España' },
  ];

  it('ordena la lista por el nombre que se ve, no por el inglés', () => {
    render(
      <CountryAutocomplete
        countries={ORDENADOS_EN_INGLES}
        value=""
        onChange={vi.fn()}
      />,
    );
    open();

    // Sin ordenar saldrían tal cual llegan: Sudáfrica, Corea del Sur, Sudán del
    // Sur, España. Quien recorre la lista con el dedo no puede usar el alfabeto
    expect(visibleNames()).toEqual([
      'Corea del Sur',
      'España',
      'Sudáfrica',
      'Sudán del Sur',
    ]);
  });

  it('reordena la lista al cambiar de idioma', () => {
    // Se cambia el idioma con el componente ya montado: montarlo directamente
    // en inglés solo probaría que arranca ordenado, y seguiría pasando aunque
    // el orden se calculase una vez y se quedase fijo. Cada pasada crea además
    // un elemento nuevo, porque repetir el mismo objeto hace que React se salte
    // la reconciliación y entonces el test tampoco probaría nada.
    const lista = () => (
      <CountryAutocomplete
        countries={ORDENADOS_EN_INGLES}
        value=""
        onChange={vi.fn()}
      />
    );
    const { rerender } = render(lista());
    open();
    expect(visibleNames()).toEqual([
      'Corea del Sur',
      'España',
      'Sudáfrica',
      'Sudán del Sur',
    ]);

    i18nState.language = 'en';
    rerender(lista());

    // Ordenar en el componente y no en el servidor es lo que hace que el cambio
    // de idioma se note sin volver a pedir la lista
    expect(visibleNames()).toEqual([
      'South Africa',
      'South Korea',
      'South Sudan',
      'Spain',
    ]);
  });

  it('coloca los acentos donde los busca un hispanohablante', () => {
    // Comparando por código de carácter, "á" (U+00E1) va detrás de cualquier
    // letra ASCII y Suecia adelantaría a Sudán. localeCompare con el idioma
    // activo es lo que trata la tilde como la vocal que es
    const conTilde = [
      { code: 'SE', name_en: 'Sweden', name_es: 'Suecia' },
      { code: 'SS', name_en: 'South Sudan', name_es: 'Sudán del Sur' },
    ];
    render(
      <CountryAutocomplete countries={conTilde} value="" onChange={vi.fn()} />,
    );
    open();

    expect(visibleNames()).toEqual(['Sudán del Sur', 'Suecia']);
  });

  it('avisa cuando la búsqueda no encuentra nada', () => {
    renderSelect();
    open();

    type('zzzz');

    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(
      screen.getByText('No countries match your search'),
    ).toBeInTheDocument();
  });

  it('devuelve el código del país elegido y cierra la lista', () => {
    const onChange = vi.fn();
    renderSelect({ onChange });
    open();

    fireEvent.click(screen.getByRole('option', { name: /Francia/ }));

    expect(onChange).toHaveBeenCalledWith('FR');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('enseña el país elegido con su bandera', () => {
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    open();
    fireEvent.click(screen.getByRole('option', { name: /España/ }));

    const trigger = screen.getByTestId('country-autocomplete-trigger');
    expect(trigger).toHaveTextContent('España');
    // La bandera la pintaba el select anterior: perderla sería una regresión
    expect(trigger.querySelector('img, span[role="img"]')).toBeTruthy();
  });

  it('deja quitar el país elegido', () => {
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    open();
    fireEvent.click(screen.getByRole('option', { name: /España/ }));

    fireEvent.click(screen.getByTestId('country-autocomplete-clear'));

    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('se maneja con el teclado', () => {
    // El componente anterior usaba <div onClick>, que ni recibe el foco con el
    // tabulador ni responde a Enter: el control entero quedaba fuera del
    // alcance de quien no usa ratón
    renderSelect();

    const trigger = screen.getByTestId('country-autocomplete-trigger');
    expect(trigger.tagName).toBe('BUTTON');

    trigger.focus();
    expect(trigger).toHaveFocus();
  });

  it('cierra con Escape sin elegir nada', () => {
    const onChange = vi.fn();
    renderSelect({ onChange });
    open();

    fireEvent.keyDown(screen.getByTestId('country-autocomplete-search'), {
      key: 'Escape',
    });

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('no se abre estando deshabilitado', () => {
    renderSelect({ disabled: true });

    open();

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('marca como elegida la opción que lo está', () => {
    renderSelect({ value: 'PT' });
    open();

    const selected = screen.getByRole('option', { name: /Portugal/ });
    expect(selected).toHaveAttribute('aria-selected', 'true');
  });

  it('abre posicionado en el país elegido', () => {
    // El select nativo lo hacía solo. Sin esto, quien tiene España guardada
    // abre y ve Afganistán, con su país fuera de la vista
    const scrollIntoView = vi.fn();
    globalThis.Element.prototype.scrollIntoView = scrollIntoView;

    renderSelect({ value: 'DE' });
    open();

    expect(scrollIntoView).toHaveBeenCalled();
    const scrolled = screen.getByRole('option', { name: /Alemania/ });
    expect(scrolled).toHaveAttribute('aria-selected', 'true');
  });

  it('no intenta posicionarse cuando no hay nada elegido', () => {
    const scrollIntoView = vi.fn();
    globalThis.Element.prototype.scrollIntoView = scrollIntoView;

    renderSelect({ value: '' });
    open();

    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('corta el Enter en la búsqueda para que no envíe el formulario', () => {
    // La casilla vive dentro del <form> de las cinco pantallas que montan el
    // componente, y todas tienen botón de envío: sin cortarlo, teclear y
    // confirmar no elegía país y enviaba el formulario. En Registro eso daba
    // de alta la cuenta
    renderSelect();
    open();
    type('Portu');

    const seguirian = fireEvent.keyDown(
      screen.getByTestId('country-autocomplete-search'),
      {
        key: 'Enter',
      },
    );

    expect(seguirian).toBe(false); // preventDefault: no hay envío implícito
  });

  it('elige el primer resultado al confirmar lo tecleado', () => {
    const onChange = vi.fn();
    renderSelect({ onChange });
    open();
    type('Portu');

    fireEvent.keyDown(screen.getByTestId('country-autocomplete-search'), {
      key: 'Enter',
    });

    expect(onChange).toHaveBeenCalledWith('PT');
  });

  it('no elige nada al confirmar sin haber buscado', () => {
    // Quedarse con el primero de los 200 sería elegir por el usuario
    const onChange = vi.fn();
    renderSelect({ onChange });
    open();

    fireEvent.keyDown(screen.getByTestId('country-autocomplete-search'), {
      key: 'Enter',
    });

    expect(onChange).not.toHaveBeenCalled();
  });

  it('recorre la lista con las flechas y elige la resaltada', () => {
    // El <select> daba flechas gratis; sin esto había que tabular por 200
    // botones para llegar al país
    const onChange = vi.fn();
    renderSelect({ onChange });
    open();

    const search = screen.getByTestId('country-autocomplete-search');
    // La lista va ordenada por el nombre en español: Alemania, España,
    // Francia, Portugal
    fireEvent.keyDown(search, { key: 'ArrowDown' }); // Alemania
    fireEvent.keyDown(search, { key: 'ArrowDown' }); // España
    fireEvent.keyDown(search, { key: 'Enter' });

    expect(onChange).toHaveBeenCalledWith('ES');
  });

  it('suelta el resaltado cuando la lista se reordena bajo él', () => {
    // Cambiar de idioma con la lista abierta la reordena: el índice resaltado
    // seguiría siendo válido, pero apuntando a otro país. Enter elegiría uno
    // que nadie señaló
    const onChange = vi.fn();
    const lista = () => (
      <CountryAutocomplete
        countries={ORDENADOS_EN_INGLES}
        value=""
        onChange={onChange}
      />
    );
    const { rerender } = render(lista());
    open();

    const search = screen.getByTestId('country-autocomplete-search');
    fireEvent.keyDown(search, { key: 'ArrowDown' }); // Corea del Sur, en español

    i18nState.language = 'en';
    rerender(lista());

    fireEvent.keyDown(screen.getByTestId('country-autocomplete-search'), {
      key: 'Enter',
    });

    // En inglés la primera posición es Sudáfrica: sin soltar el resaltado, ese
    // Enter habría elegido ZA sin que nadie lo señalara
    expect(onChange).not.toHaveBeenCalled();
  });

  it('T3-13: llega otra lista con la misma abierta: también suelta el resaltado', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <CountryAutocomplete
        countries={ORDENADOS_EN_INGLES}
        value=""
        onChange={onChange}
      />,
    );
    open();
    fireEvent.keyDown(screen.getByTestId('country-autocomplete-search'), {
      key: 'ArrowDown',
    });

    rerender(
      <CountryAutocomplete
        countries={[...ORDENADOS_EN_INGLES]}
        value=""
        onChange={onChange}
      />,
    );
    fireEvent.keyDown(screen.getByTestId('country-autocomplete-search'), {
      key: 'Enter',
    });

    expect(onChange).not.toHaveBeenCalled();
  });

  it('T3-13: soltado por otra lista, la flecha empieza otra vez por el principio', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <CountryAutocomplete
        countries={ORDENADOS_EN_INGLES}
        value=""
        onChange={onChange}
      />,
    );
    open();
    const search = () => screen.getByTestId('country-autocomplete-search');
    fireEvent.keyDown(search(), { key: 'ArrowDown' });
    fireEvent.keyDown(search(), { key: 'ArrowDown' });

    rerender(
      <CountryAutocomplete
        countries={[...ORDENADOS_EN_INGLES]}
        value=""
        onChange={onChange}
      />,
    );
    fireEvent.keyDown(search(), { key: 'ArrowDown' });
    fireEvent.keyDown(search(), { key: 'Enter' });

    // La primera en español, no la tercera que saldría siguiendo el índice viejo
    expect(onChange).toHaveBeenCalledWith('KR');
  });

  it('T3-13: otra pintada sin cambiar la lista conserva el resaltado', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <CountryAutocomplete
        countries={ORDENADOS_EN_INGLES}
        value=""
        onChange={onChange}
      />,
    );
    open();
    fireEvent.keyDown(screen.getByTestId('country-autocomplete-search'), {
      key: 'ArrowDown',
    });

    rerender(
      <CountryAutocomplete
        countries={ORDENADOS_EN_INGLES}
        value=""
        onChange={onChange}
        error
      />,
    );
    fireEvent.keyDown(screen.getByTestId('country-autocomplete-search'), {
      key: 'Enter',
    });

    // En español la primera es Corea del Sur
    expect(onChange).toHaveBeenCalledWith('KR');
  });

  it('vuelve al final de la lista al subir desde el principio', () => {
    const onChange = vi.fn();
    renderSelect({ onChange });
    open();

    const search = screen.getByTestId('country-autocomplete-search');
    fireEvent.keyDown(search, { key: 'ArrowUp' });
    fireEvent.keyDown(search, { key: 'Enter' });

    expect(onChange).toHaveBeenCalledWith('PT'); // el último por nombre en español
  });

  it('salta al principio y al final con Home y End', () => {
    const onChange = vi.fn();
    renderSelect({ onChange });
    open();

    const search = screen.getByTestId('country-autocomplete-search');
    fireEvent.keyDown(search, { key: 'End' });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith('PT'); // Portugal cierra la lista

    open();
    fireEvent.keyDown(screen.getByTestId('country-autocomplete-search'), {
      key: 'Home',
    });
    fireEvent.keyDown(screen.getByTestId('country-autocomplete-search'), {
      key: 'Enter',
    });
    expect(onChange).toHaveBeenLastCalledWith('DE'); // Alemania la abre
  });

  it('anuncia con aria-activedescendant la opción resaltada', () => {
    renderSelect();
    open();

    const search = screen.getByTestId('country-autocomplete-search');
    expect(search).not.toHaveAttribute('aria-activedescendant');

    fireEvent.keyDown(search, { key: 'ArrowDown' });

    const activo = search.getAttribute('aria-activedescendant');
    expect(activo).toBeTruthy();
    expect(document.getElementById(activo)).toHaveAttribute('role', 'option');
  });

  it('saca la X de limpiar fuera del disparador', () => {
    // Anidada era un <span role="button"> dentro de un <button>: HTML inválido,
    // y WebKit reasigna ese clic al botón padre, así que en iOS tocar la X
    // abría la lista en vez de limpiar
    render(
      <CountryAutocomplete
        countries={COUNTRIES}
        value="ES"
        onChange={vi.fn()}
      />,
    );

    const clear = screen.getByTestId('country-autocomplete-clear');
    const trigger = screen.getByTestId('country-autocomplete-trigger');

    expect(clear.tagName).toBe('BUTTON');
    expect(trigger.contains(clear)).toBe(false);
  });

  it('devuelve el foco al disparador al elegir', () => {
    // close() desmonta la casilla de búsqueda, que es donde estaba el foco: sin
    // devolverlo, el siguiente Tab reempieza arriba de la página
    renderSelect();
    open();

    fireEvent.click(screen.getByRole('option', { name: /España/ }));

    expect(screen.getByTestId('country-autocomplete-trigger')).toHaveFocus();
  });

  it('devuelve el foco al disparador al cerrar con Escape', () => {
    renderSelect();
    open();

    fireEvent.keyDown(screen.getByTestId('country-autocomplete-search'), {
      key: 'Escape',
    });

    expect(screen.getByTestId('country-autocomplete-trigger')).toHaveFocus();
  });

  it('cuelga las opciones directas del listbox, sin <li> por medio', () => {
    // Un <li> entre el role="listbox" y las role="option" no es una estructura
    // que ARIA admita
    renderSelect();
    open();

    const listbox = screen.getByRole('listbox');
    expect(listbox.querySelector('li')).toBeNull();
    for (const option of screen.getAllByRole('option')) {
      expect(option.parentElement).toBe(listbox);
    }
  });

  it('tapa la lista para no pedir 200 banderas de golpe', () => {
    // Cada opción monta un <img> de flagcdn: sin tope, abrir dispara ~200
    // peticiones a un CDN externo a la vez
    const muchos = Array.from({ length: 70 }, (_, i) => ({
      code: `X${i.toString().padStart(2, '0')}`,
      name_en: `Country ${i}`,
      name_es: `País ${i}`,
    }));

    render(
      <CountryAutocomplete countries={muchos} value="" onChange={vi.fn()} />,
    );
    open();

    expect(screen.getAllByRole('option')).toHaveLength(50);
    expect(screen.getByTestId('country-autocomplete-more')).toBeInTheDocument();
  });

  it('devuelve el foco al disparador al limpiar el país', () => {
    // La X solo existe mientras hay país elegido: limpiar la desmonta con el
    // foco dentro, y sin devolverlo se cae al <body>
    render(<Controlled onChange={vi.fn()} />);
    open();
    fireEvent.click(screen.getByRole('option', { name: /España/ }));

    fireEvent.click(screen.getByTestId('country-autocomplete-clear'));

    expect(screen.getByTestId('country-autocomplete-trigger')).toHaveFocus();
  });

  it('anuncia el error y la obligatoriedad, no solo los pinta', () => {
    // El borde rojo y el asterisco solo existen para quien ve la pantalla
    renderSelect({ error: true, required: true, label: 'País' });

    const trigger = screen.getByTestId('country-autocomplete-trigger');
    expect(trigger).toHaveAttribute('aria-invalid', 'true');
    expect(trigger).toHaveAttribute('aria-required', 'true');
  });

  it('apunta al listbox con aria-controls solo mientras está abierto', () => {
    renderSelect();
    const trigger = screen.getByTestId('country-autocomplete-trigger');
    expect(trigger).not.toHaveAttribute('aria-controls');

    open();

    expect(trigger.getAttribute('aria-controls')).toBe(
      screen.getByRole('listbox').id,
    );
  });

  it('usa la etiqueta como nombre accesible del control', () => {
    // Como <label htmlFor> externo sobre un <button>, el <label> nativo gana a
    // name-from-content: se anunciaba "Nacionalidad" y nunca el país elegido
    render(
      <CountryAutocomplete
        countries={COUNTRIES}
        value="ES"
        onChange={vi.fn()}
        label="Nacionalidad"
      />,
    );

    expect(
      screen.getByTestId('country-autocomplete-trigger'),
    ).toHaveAccessibleName(/Nacionalidad/);
  });
});

describe('CountryAutocomplete con el catálogo real, más largo que el tope', () => {
  // Ordenados en español: Alemania es el 2, España el 59, Portugal el 147,
  // Reino Unido el 148 y Zimbabue el 199. Lo que pase de 50 no se pintaba
  const renderCatalogo = (props = {}) =>
    render(
      <CountryAutocomplete
        countries={CATALOGO}
        value=""
        onChange={vi.fn()}
        {...props}
      />,
    );
  const search = () => screen.getByTestId('country-autocomplete-search');
  const press = (key) => fireEvent.keyDown(search(), { key });

  /** Espía scrollIntoView y apunta sobre qué elemento se llamó. */
  const espiarScroll = () => {
    const desplazados = [];
    globalThis.Element.prototype.scrollIntoView = vi.fn(
      function scrollIntoView() {
        desplazados.push(this);
      },
    );
    return desplazados;
  };

  it('abre con España a la vista aunque quede pasado el tope', () => {
    const desplazados = espiarScroll();
    renderCatalogo({ value: 'ES' });
    open();

    const espana = screen.getByRole('option', { name: /España/ });
    expect(espana).toHaveAttribute('aria-selected', 'true');
    expect(desplazados).toContain(espana);
  });

  it('abre posicionado también en Portugal y en Reino Unido', () => {
    for (const [code, nombre] of [
      ['PT', /Portugal/],
      ['GB', /Reino Unido/],
    ]) {
      const desplazados = espiarScroll();
      const { unmount } = renderCatalogo({ value: code });
      open();

      const elegido = screen.getByRole('option', { name: nombre });
      expect(elegido).toHaveAttribute('aria-selected', 'true');
      expect(desplazados).toContain(elegido);
      unmount();
    }
  });

  it('sigue abriendo posicionado si el elegido está entre los primeros', () => {
    const desplazados = espiarScroll();
    renderCatalogo({ value: 'DE' });
    open();

    const alemania = screen.getByRole('option', { name: /Alemania/ });
    expect(desplazados).toContain(alemania);
    // Sin nada que centrar por arriba, la lista empieza donde siempre
    expect(visibleNames()[0]).toBe('Afganistán');
  });

  it('sin nada elegido abre por arriba y sin desplazarse', () => {
    const desplazados = espiarScroll();
    renderCatalogo();
    open();

    expect(visibleNames()[0]).toBe('Afganistán');
    expect(desplazados).toHaveLength(0);
  });

  it('no pinta nunca más de 50 opciones, tampoco alrededor del elegido', () => {
    for (const code of ['ES', 'PT', 'ZW', 'DE', '']) {
      const { unmount } = renderCatalogo({ value: code });
      open();

      expect(screen.getAllByRole('option')).toHaveLength(50);
      unmount();
    }
  });

  it('con el último país elegido, la lista sigue llena hasta él', () => {
    renderCatalogo({ value: 'ZW' });
    open();

    const nombres = visibleNames();
    expect(nombres).toHaveLength(50);
    expect(nombres.at(-1)).toBe('Zimbabue');
  });

  it('la flecha abajo sigue desde el elegido y Enter elige ese', () => {
    const onChange = vi.fn();
    renderCatalogo({ value: 'ES', onChange });
    open();

    press('ArrowDown');

    const activo = search().getAttribute('aria-activedescendant');
    expect(document.getElementById(activo)).toHaveTextContent('Estados Unidos');
    press('Enter');
    expect(onChange).toHaveBeenCalledWith('US');
  });

  it('la flecha arriba va al anterior al elegido', () => {
    const onChange = vi.fn();
    renderCatalogo({ value: 'ES', onChange });
    open();

    press('ArrowUp');
    press('Enter');

    expect(onChange).toHaveBeenCalledWith('SI'); // Eslovenia
  });

  it('las flechas también siguen desde un elegido de los primeros', () => {
    const onChange = vi.fn();
    renderCatalogo({ value: 'DE', onChange });
    open();

    press('ArrowUp');
    press('Enter');

    expect(onChange).toHaveBeenCalledWith('AL'); // Albania
  });

  it('al abrir no resalta nada: Enter sin moverse no elige', () => {
    const onChange = vi.fn();
    renderCatalogo({ value: 'ES', onChange });
    open();

    expect(search()).not.toHaveAttribute('aria-activedescendant');
    press('Enter');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('al buscar filtra desde el principio, como siempre, aunque haya elegido', () => {
    const onChange = vi.fn();
    renderCatalogo({ value: 'ES', onChange });
    open();

    type('Esta');

    // Solo Estados Unidos coincide en nombre; el resto de resultados no
    // depende de dónde caiga España
    expect(visibleNames()[0]).toBe('Estados Unidos');
    press('ArrowDown');
    press('Enter');
    expect(onChange).toHaveBeenCalledWith('US');
  });

  it('al buscar, la flecha abajo empieza por el primer resultado y no por el elegido', () => {
    // "es" encuentra España entre otros: si las flechas siguieran desde el
    // elegido, el primer ArrowDown saltaría al siguiente a España
    const onChange = vi.fn();
    renderCatalogo({ value: 'ES', onChange });
    open();
    type('es');
    const primero = screen.getAllByRole('option')[0];

    press('ArrowDown');

    expect(search().getAttribute('aria-activedescendant')).toBe(primero.id);
  });

  // Centrada en el elegido, la ventana deja países por ENCIMA a los que no se
  // llega desplazando: se avisa también arriba, y abajo solo cuentan los de
  // después. España es el 59 (desde 0): ventana del 34 al 83 de 200.
  const avisoDeAntes = () =>
    screen.queryByTestId('country-autocomplete-earlier');
  const avisoDeDespues = () =>
    screen.queryByTestId('country-autocomplete-more');

  it('con España elegida avisa arriba de los 34 países que quedan antes', () => {
    renderCatalogo({ value: 'ES' });
    open();

    expect(avisoDeAntes()).toHaveTextContent(/^34 before — type to find them$/);
    expect(visibleNames()[0]).toBe(
      [...CATALOGO].sort((a, b) => a.name_es.localeCompare(b.name_es, 'es'))[34]
        .name_es,
    );
  });

  it('con España elegida el aviso de abajo cuenta solo los de después', () => {
    renderCatalogo({ value: 'ES' });
    open();

    // 200 - 34 antes - 50 a la vista
    expect(avisoDeDespues()).toHaveTextContent(
      /^116 more — keep typing to narrow it down$/,
    );
  });

  it('el aviso de antes va encima de la lista y fuera del listbox', () => {
    renderCatalogo({ value: 'ES' });
    open();

    const listbox = screen.getByRole('listbox');
    expect(listbox.contains(avisoDeAntes())).toBe(false);
    expect(
      avisoDeAntes().compareDocumentPosition(listbox) &
        globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('con el último elegido avisa arriba de todos los de antes y abajo de nada', () => {
    renderCatalogo({ value: 'ZW' });
    open();

    expect(avisoDeAntes()).toHaveTextContent(/^150 before/);
    expect(avisoDeDespues()).not.toBeInTheDocument();
  });

  it('sin nada antes de la ventana no hay aviso arriba', () => {
    for (const code of ['DE', '']) {
      const { unmount } = renderCatalogo({ value: code });
      open();

      expect(avisoDeAntes()).not.toBeInTheDocument();
      expect(avisoDeDespues()).toHaveTextContent(/^150 more/);
      unmount();
    }
  });

  it('con un solo país antes de la ventana también se avisa', () => {
    // El 27.º centra la ventana en el 1: queda fuera justo el primero
    const setenta = Array.from({ length: 70 }, (_, i) => {
      const n = i.toString().padStart(2, '0');
      return { code: `X${n}`, name_en: `Country ${n}`, name_es: `País ${n}` };
    });
    render(
      <CountryAutocomplete
        countries={setenta}
        value="X26"
        onChange={vi.fn()}
      />,
    );
    open();

    expect(visibleNames()[0]).toBe('País 01');
    expect(avisoDeAntes()).toHaveTextContent(/^1 before/);
    expect(avisoDeDespues()).toHaveTextContent(/^19 more/);
  });

  it('al buscar no hay aviso arriba, aunque haya elegido', () => {
    renderCatalogo({ value: 'ES' });
    open();
    type('a');

    expect(avisoDeAntes()).not.toBeInTheDocument();
    expect(avisoDeDespues()).toHaveTextContent(/^128 more/);
  });

  it('al borrar la búsqueda vuelve a enseñar el elegido', () => {
    renderCatalogo({ value: 'PT' });
    open();
    type('Ale');
    type('');

    expect(screen.getByRole('option', { name: /Portugal/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });
});

describe('CountryAutocomplete · anillo de foco (22 oct)', () => {
  it('F2: disparador y X enseñan el anillo con el teclado y no al pulsar', () => {
    renderSelect({ value: 'ES' });
    const disparador = screen.getByTestId('country-autocomplete-trigger');
    const x = screen.getByTestId('country-autocomplete-clear');
    expect(disparador).toHaveClass(
      'focus-visible:ring-2',
      'focus-visible:ring-primary',
    );
    expect(x).toHaveClass('focus-visible:ring-2', 'focus-visible:ring-primary');
    for (const el of [disparador, x])
      expect(el.className).not.toMatch(/(^|\s)focus:ring/);
  });

  it('F2: con error, el anillo rojo también solo con el teclado', () => {
    renderSelect({ value: 'ES', error: true });
    const disparador = screen.getByTestId('country-autocomplete-trigger');
    expect(disparador).toHaveClass('focus-visible:ring-red-200');
    expect(disparador.className).not.toMatch(/(^|\s)focus:ring/);
  });
});

/**
 * Dentro de un diálogo (el formulario de campos va en GolfCourses y en
 * GolfCourseRequestModal): con la lista abierta, tocar fuera cierra SOLO la
 * lista, igual que su Escape; el toque siguiente ya cierra el diálogo
 * (revisión, 23 nov 2026).
 */
describe('CountryAutocomplete dentro de un diálogo', () => {
  const tocar = (donde) => {
    fireEvent.mouseDown(donde);
    fireEvent.mouseUp(donde);
    fireEvent.click(donde);
  };
  const enUnDialogo = (onClose) =>
    render(
      <ModalShell isOpen onClose={onClose} testId="dialogo" labelledBy="t">
        <h2 id="t">Campo</h2>
        <CountryAutocomplete
          countries={COUNTRIES}
          value=""
          onChange={vi.fn()}
        />
      </ModalShell>,
    );

  it('con la lista abierta, tocar fuera cierra solo la lista', () => {
    const onClose = vi.fn();
    enUnDialogo(onClose);
    open();

    tocar(screen.getByTestId('dialogo'));

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    tocar(screen.getByTestId('dialogo'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('con la lista cerrada, el primer toque fuera ya cierra el diálogo', () => {
    const onClose = vi.fn();
    enUnDialogo(onClose);

    tocar(screen.getByTestId('dialogo'));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
