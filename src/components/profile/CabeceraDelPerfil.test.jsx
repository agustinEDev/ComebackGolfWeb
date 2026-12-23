import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

/**
 * La cabecera de «Editar perfil» (Agustín, 23 dic 2026).
 *
 *   T1 al entrar                  | la foto con su cámara, nombre y correo; sin galería
 *   T2 hándicap y ficha           | cada uno, su etiqueta; sin ellos (sin red), ninguna
 *   T3 tocar la foto              | abre el diálogo con el selector, sin su marco, con todo lo suyo
 *   T4 la X / Escape              | cierran el diálogo
 *   T5 elegir una foto            | no cierra el diálogo: se ve el cambio y se puede seguir
 *   T6 la licencia                | no se pinta en ningún sitio
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k, v) => (v ? `${k}:${JSON.stringify(v)}` : k),
    i18n: { language: 'es' },
  }),
}));
const mockAvatar = vi.fn();
vi.mock('../ui/Avatar', () => ({
  default: (props) => {
    mockAvatar(props);
    return <span data-testid="avatar" />;
  },
}));
const mockSelector = vi.fn();
vi.mock('./AvatarPicker', () => ({
  default: (props) => {
    mockSelector(props);
    return (
      <button type="button" onClick={() => props.onSelectPreset('p-1')}>
        elegir
      </button>
    );
  },
}));

const { default: CabeceraDelPerfil } = await import('./CabeceraDelPerfil');

const USUARIO = {
  id: 'u-1',
  updated_at: '2026-12-23T10:00:00Z',
  first_name: 'Lucas',
  last_name: 'Prado-Torres Calvo',
  email: 'lucas@example.com',
};
const delSelector = () => ({
  presets: [{ id: 'p-1' }],
  uploads: [],
  isLoadingOptions: false,
  isSettingPreset: false,
  isUploading: true,
  isRemoving: false,
  onSelectPreset: vi.fn(),
  onUpload: vi.fn(),
  onActivateUpload: vi.fn(),
  onRemove: vi.fn(),
});
const laFoto = () => screen.getByRole('button', { name: 'edit.avatar.change' });

describe('CabeceraDelPerfil', () => {
  beforeEach(() => vi.clearAllMocks());

  it('T1: al entrar, la foto con su cámara, el nombre y el correo; la galería no se monta', () => {
    render(<CabeceraDelPerfil user={USUARIO} {...delSelector()} />);

    const cabecera = screen.getByTestId('cabecera-del-perfil');
    expect(cabecera).toHaveTextContent('Lucas Prado-Torres Calvo');
    expect(cabecera).toHaveTextContent('lucas@example.com');
    expect(mockAvatar).toHaveBeenCalledWith({
      userId: 'u-1',
      size: 'perfil',
      version: USUARIO.updated_at,
    });
    // La foto ES el botón: el dedo tiene los 80 px, no solo la cámara
    expect(laFoto()).toContainElement(screen.getByTestId('avatar'));
    expect(laFoto().querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockSelector).not.toHaveBeenCalled();
  });

  it('T1b: un nombre largo se parte y un correo largo se corta: no ensanchan la página', () => {
    render(<CabeceraDelPerfil user={USUARIO} {...delSelector()} />);

    expect(screen.getByText('Lucas Prado-Torres Calvo').className).toContain(
      'break-words',
    );
    expect(screen.getByText('lucas@example.com').className).toContain(
      'truncate',
    );
    expect(
      screen.getByText('lucas@example.com').parentElement.className,
    ).toContain('min-w-0');
  });

  it('T2: sin hándicap ni ficha (sin red no se guardan) no hay etiquetas', () => {
    render(<CabeceraDelPerfil user={USUARIO} {...delSelector()} />);

    expect(screen.queryByTestId('cabecera-handicap')).not.toBeInTheDocument();
    expect(screen.queryByTestId('cabecera-ficha')).not.toBeInTheDocument();
  });

  it('T2b: con hándicap, su etiqueta, con la coma del idioma', () => {
    render(
      <CabeceraDelPerfil
        user={{ ...USUARIO, handicap: 25.6 }}
        {...delSelector()}
      />,
    );

    expect(screen.getByTestId('cabecera-handicap')).toHaveTextContent(
      'rfegRecord.handicap:{"handicap":"25,6"}',
    );
    expect(screen.queryByTestId('cabecera-ficha')).not.toBeInTheDocument();
  });

  it('T2c: el hándicap 0 también es hándicap', () => {
    render(
      <CabeceraDelPerfil
        user={{ ...USUARIO, handicap: 0 }}
        {...delSelector()}
      />,
    );

    expect(screen.getByTestId('cabecera-handicap')).toBeInTheDocument();
  });

  it('T2d: sin hándicap (null) no hay etiqueta', () => {
    render(
      <CabeceraDelPerfil
        user={{ ...USUARIO, handicap: null }}
        {...delSelector()}
      />,
    );

    expect(screen.queryByTestId('cabecera-handicap')).not.toBeInTheDocument();
  });

  it('T2e + T6: con la ficha confirmada, la etiqueta de la RFEG; la licencia no se pinta', () => {
    const { container } = render(
      <CabeceraDelPerfil
        user={{ ...USUARIO, rfeg_licence: 'GC01234567' }}
        {...delSelector()}
      />,
    );

    expect(screen.getByTestId('cabecera-ficha')).toHaveTextContent(
      'edit.avatar.federated',
    );
    expect(screen.queryByTestId('cabecera-handicap')).not.toBeInTheDocument();
    expect(container.innerHTML).not.toContain('GC01234567');
  });

  it('T3: tocar la foto abre el diálogo con el selector, sin su marco, y con todo lo suyo', () => {
    const props = delSelector();
    render(<CabeceraDelPerfil user={USUARIO} {...props} />);

    fireEvent.click(laFoto());

    const dialogo = screen.getByRole('dialog');
    expect(dialogo).toHaveAttribute(
      'aria-labelledby',
      'foto-del-perfil-titulo',
    );
    expect(
      screen.getByRole('heading', { name: 'edit.avatar.title' }),
    ).toHaveAttribute('id', 'foto-del-perfil-titulo');
    // Alto: el fondo se desplaza, o en un móvil apaisado no se llega a subir
    expect(dialogo.className).toContain('overflow-y-auto');
    expect(mockSelector).toHaveBeenLastCalledWith({
      user: USUARIO,
      ...props,
      enDialogo: true,
    });
  });

  it('T4: la X cierra el diálogo', () => {
    render(<CabeceraDelPerfil user={USUARIO} {...delSelector()} />);
    fireEvent.click(laFoto());

    fireEvent.click(screen.getByLabelText('edit.avatar.close'));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('T4b: Escape cierra el diálogo', () => {
    render(<CabeceraDelPerfil user={USUARIO} {...delSelector()} />);
    fireEvent.click(laFoto());

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('T5: elegir una foto llama a lo suyo y NO cierra: se ve el cambio y se puede seguir', () => {
    const props = delSelector();
    render(<CabeceraDelPerfil user={USUARIO} {...props} />);
    fireEvent.click(laFoto());

    fireEvent.click(screen.getByText('elegir'));

    expect(props.onSelectPreset).toHaveBeenCalledWith('p-1');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('T7: sin usuario todavía no revienta ni pinta nombre o correo vacíos', () => {
    render(<CabeceraDelPerfil user={null} {...delSelector()} />);

    expect(mockAvatar).toHaveBeenCalledWith({
      userId: undefined,
      size: 'perfil',
      version: undefined,
    });
    expect(
      screen.getByTestId('cabecera-del-perfil').querySelectorAll('p'),
    ).toHaveLength(0);
  });

  it('T7b: solo con nombre, sin apellido, sin espacios de más', () => {
    render(
      <CabeceraDelPerfil
        user={{ id: 'u-1', first_name: 'Lucas' }}
        {...delSelector()}
      />,
    );

    expect(
      screen.getByTestId('cabecera-del-perfil').querySelector('p').textContent,
    ).toBe('Lucas');
  });
});
