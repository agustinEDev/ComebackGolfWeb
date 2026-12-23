import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

/**
 * Los datos personales, un bloque cada vez (Agustín, 23 dic 2026): los cuatro
 * seguidos eran un scroll muy largo. Y la ficha federativa en el de Hándicap.
 *
 *   S1 los cuatro bloques, con sus nombres            | cuatro pestañas y cuatro paneles
 *   S2 `?seccion=`                                    | arranca en ese; sin él o desconocido, en Datos
 *   S3 con ficha confirmada                           | licencia y «No soy yo», también fuera de España
 *   S4 español sin ficha                              | «Buscar mi ficha» abre «¿Eres tú?»
 *   S5 fuera de España y sin ficha                    | nada de la ficha
 *   S6 «Actualizar desde RFEG» y no le encuentra      | se abre «¿Eres tú?»; si le encuentra, no
 *   S7 el diálogo                                     | abierto y con qué hacer al confirmar, del hook
 *   S8 con ficha, la ayuda de la RFEG                 | dice que se consulta por la licencia
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, v) =>
      v && typeof v === 'object'
        ? `${clave} ${Object.values(v).join(' ')}`
        : clave,
    i18n: { language: 'es' },
  }),
}));
vi.mock('../components/layout/HeaderAuth', () => ({ default: () => null }));
const mockFoto = vi.fn();
vi.mock('../components/profile/CabeceraDelPerfil', () => ({
  default: (props) => {
    mockFoto(props);
    return <div data-testid="la-foto" />;
  },
}));
const mockPais = vi.fn();
vi.mock('../components/ui/CountryAutocomplete', () => ({
  default: (props) => {
    mockPais(props);
    return null;
  },
}));
vi.mock('../components/ui/FullScreenLoader', () => ({ default: () => null }));
vi.mock('../hooks/useAvatar', () => ({ useAvatar: () => ({}) }));

const mockModal = vi.fn();
vi.mock('../components/profile/FichaFederativaModal', () => ({
  default: (props) => {
    mockModal(props);
    return null;
  },
}));

let ficha;
const mockUseFicha = vi.fn();
vi.mock('../hooks/useFichaFederativa', () => ({
  useFichaFederativa: (opciones) => {
    mockUseFicha(opciones);
    return ficha;
  },
}));

let usuario;
const actualizaRfeg = vi.fn();
const refetchUser = vi.fn();
const releeLaSesion = vi.fn();
vi.mock('../hooks/useEditProfile', () => ({
  useEditProfile: () => ({
    user: usuario,
    refetchUser,
    releeLaSesion,
    sinConfirmar: false,
    formData: {
      firstName: '',
      lastName: '',
      alias: '',
      countryCode: '',
      gender: '',
      currentPassword: '',
      email: '',
      newPassword: '',
      confirmPassword: '',
      handicap: '',
    },
    countries: [],
    handleInputChange: vi.fn(),
    handleUpdateHandicapRFEG: actualizaRfeg,
  }),
}));

const EditProfile = (await import('./EditProfile')).default;

const pintar = (ruta = '/profile/edit') =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <EditProfile />
    </MemoryRouter>,
  );
const abierta = () =>
  screen
    .getAllByRole('tab')
    .find((pestana) => pestana.getAttribute('aria-selected') === 'true');

describe('EditProfile · un bloque cada vez y la ficha federativa', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usuario = { id: 'u1', handicap: 14.2, country_code: 'ES' };
    ficha = {
      abierta: false,
      abre: vi.fn(),
      cierra: vi.fn(),
      alConfirmar: vi.fn(),
      noSoyYo: vi.fn(),
      quitando: false,
    };
    actualizaRfeg.mockResolvedValue(false);
  });

  it('S1: cuatro bloques, cada uno con su pestaña y su panel', () => {
    pintar();

    expect(screen.getAllByRole('tab').map((p) => p.textContent)).toEqual([
      'edit.sections.personal',
      'edit.sections.security',
      'edit.sections.handicap',
      'edit.sections.accounts',
    ]);
    const paneles = screen.getAllByRole('tabpanel', { hidden: true });
    expect(paneles).toHaveLength(4);
    expect(paneles[0]).toHaveTextContent('edit.personalInfo.title');
    expect(paneles[1]).toHaveTextContent('edit.security.title');
    expect(paneles[2]).toHaveTextContent('edit.handicap.title');
    expect(paneles[3]).toHaveTextContent('edit.linkedAccounts.title');
  });

  it.each([
    ['/profile/edit', 'edit.sections.personal'],
    ['/profile/edit?seccion=datos', 'edit.sections.personal'],
    ['/profile/edit?seccion=seguridad', 'edit.sections.security'],
    ['/profile/edit?seccion=handicap', 'edit.sections.handicap'],
    ['/profile/edit?seccion=cuentas', 'edit.sections.accounts'],
    ['/profile/edit?seccion=otra', 'edit.sections.personal'],
  ])('S2: %s arranca en %s', (ruta, nombre) => {
    pintar(ruta);

    expect(abierta()).toHaveTextContent(nombre);
  });

  it.each([['ES'], ['FR'], [null]])(
    'S3: con ficha confirmada (país %s) se ve su licencia y «No soy yo»',
    (pais) => {
      usuario = { ...usuario, country_code: pais, rfeg_licence: 'GC01234567' };
      pintar();

      expect(
        screen.getByText('rfegRecord.licence GC01234567'),
      ).toBeInTheDocument();
      fireEvent.click(screen.getByText('rfegRecord.notMe'));
      expect(ficha.noSoyYo).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('rfegRecord.find')).not.toBeInTheDocument();
    },
  );

  it('S3b: mientras se quita la ficha, el botón lo dice', () => {
    usuario = { ...usuario, rfeg_licence: 'GC01234567' };
    ficha.quitando = true;
    pintar();

    expect(screen.getByText('rfegRecord.removing')).toBeDisabled();
  });

  it('S4: español sin ficha: «Buscar mi ficha» abre «¿Eres tú?»', () => {
    pintar();

    fireEvent.click(screen.getByText('rfegRecord.find'));

    expect(ficha.abre).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('rfegRecord.notMe')).not.toBeInTheDocument();
  });

  it.each([['FR'], [null]])(
    'S5: fuera de España (%s) y sin ficha, nada de la ficha',
    (pais) => {
      usuario = { ...usuario, country_code: pais };
      pintar();

      expect(
        screen.queryByTestId('ficha-federativa-del-perfil'),
      ).not.toBeInTheDocument();
    },
  );

  it('S6: «Actualizar desde RFEG» y no le encuentra: se abre «¿Eres tú?»', async () => {
    actualizaRfeg.mockResolvedValue(true);
    pintar();

    fireEvent.click(screen.getByText('edit.handicap.updateFromRFEG'));

    await waitFor(() => expect(ficha.abre).toHaveBeenCalledTimes(1));
    expect(actualizaRfeg).toHaveBeenCalledTimes(1);
  });

  it('S6b: si le encuentra (o es otro fallo), no se abre nada', async () => {
    pintar();

    fireEvent.click(screen.getByText('edit.handicap.updateFromRFEG'));

    await waitFor(() => expect(actualizaRfeg).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    expect(ficha.abre).not.toHaveBeenCalled();
  });

  it('S9: el desplegable de país va en el flujo: el carrusel recorta lo que sobresale', () => {
    pintar();

    expect(mockPais).toHaveBeenCalled();
    expect(mockPais.mock.lastCall[0].desplegableEnElFlujo).toBe(true);
  });

  it('S10: la cabecera (foto y de quién es la cuenta) va ENCIMA de las secciones, con lo del selector', () => {
    pintar();

    const foto = screen.getByTestId('la-foto');
    const pestana = screen.getAllByRole('tab')[0];
    expect(
      foto.compareDocumentPosition(pestana) &
        globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(mockFoto.mock.lastCall[0]).toHaveProperty('user');
    expect(Object.keys(mockFoto.mock.lastCall[0])).toEqual(
      expect.arrayContaining([
        'presets',
        'uploads',
        'onSelectPreset',
        'onUpload',
        'onActivateUpload',
        'onRemove',
      ]),
    );
  });

  it('S11: las secciones van en una barra, cada una con su icono, y el carrusel mide lo que el bloque que se ve', () => {
    pintar();

    const lista = screen.getByRole('tablist');
    expect(lista.style.gridTemplateColumns).toBe('repeat(4, minmax(0px, 1fr))');
    screen
      .getAllByRole('tab')
      .forEach((nombre) => expect(nombre.querySelector('svg')).not.toBeNull());
    const carril = screen.getByTestId('carril-de-tarjetas');
    expect(carril.className).toContain('items-start');
    // Y al tocar otra sección, el bloque aparece con su fundido
    fireEvent.click(screen.getAllByRole('tab')[2]);
    expect(carril.children[2].className).toContain('bloque-que-aparece');
  });

  it('S7: el diálogo sale del hook, que relee el usuario de esta pantalla', () => {
    ficha.abierta = true;
    pintar();

    // Con la relectura que no se lleva lo escrito en los otros bloques
    expect(mockUseFicha).toHaveBeenCalledWith({ refetchUser: releeLaSesion });
    expect(mockModal).toHaveBeenLastCalledWith({
      isOpen: true,
      onClose: ficha.cierra,
      onConfirmada: ficha.alConfirmar,
    });
  });

  it('S7b: cerrado, el diálogo está cerrado', () => {
    pintar();

    expect(mockModal).toHaveBeenLastCalledWith(
      expect.objectContaining({ isOpen: false }),
    );
  });

  it('S8: con ficha, la ayuda dice que se consulta por la licencia; sin ella, por el nombre', () => {
    const sinFicha = pintar();
    expect(screen.getByText('edit.handicap.rfegHelp')).toBeInTheDocument();
    expect(
      screen.queryByText('edit.handicap.rfegHelpWithRecord'),
    ).not.toBeInTheDocument();
    sinFicha.unmount();

    usuario = { ...usuario, rfeg_licence: 'GC01234567' };
    pintar();
    expect(
      screen.getByText('edit.handicap.rfegHelpWithRecord'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('edit.handicap.rfegHelp'),
    ).not.toBeInTheDocument();
  });
});
