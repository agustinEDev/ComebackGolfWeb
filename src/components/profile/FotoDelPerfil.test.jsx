import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

/**
 * La foto en «Editar perfil», en una franja baja (Agustín, 23 dic 2026).
 *
 *   T1 al entrar                 | la foto en pequeño, el título y «Cambiar foto»; sin galería
 *   T2 «Cambiar foto»            | abre el diálogo con el selector, sin su marco ni su título
 *   T3 lo del selector           | le llega tal cual (opciones, estados y manejadores)
 *   T4 la X / Escape             | cierran el diálogo
 *   T5 elegir una foto           | no cierra el diálogo: se ve el cambio y se puede seguir
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k) => k }),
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

const { default: FotoDelPerfil } = await import('./FotoDelPerfil');

const USUARIO = { id: 'u-1', updated_at: '2026-12-23T10:00:00Z' };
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

describe('FotoDelPerfil', () => {
  beforeEach(() => vi.clearAllMocks());

  it('T1: al entrar, la foto en pequeño y «Cambiar foto»; la galería no se monta', () => {
    render(<FotoDelPerfil user={USUARIO} {...delSelector()} />);

    const franja = screen.getByTestId('foto-del-perfil');
    expect(franja).toHaveTextContent('edit.avatar.title');
    expect(franja).toHaveTextContent('edit.avatar.change');
    expect(mockAvatar).toHaveBeenCalledWith({
      userId: 'u-1',
      size: 'md',
      version: USUARIO.updated_at,
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockSelector).not.toHaveBeenCalled();
  });

  it('T2 + T3: «Cambiar foto» abre el diálogo con el selector, sin su marco, y con todo lo suyo', () => {
    const props = delSelector();
    render(<FotoDelPerfil user={USUARIO} {...props} />);

    fireEvent.click(screen.getByText('edit.avatar.change'));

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
    render(<FotoDelPerfil user={USUARIO} {...delSelector()} />);
    fireEvent.click(screen.getByText('edit.avatar.change'));

    fireEvent.click(screen.getByLabelText('edit.avatar.close'));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('T4b: Escape cierra el diálogo', () => {
    render(<FotoDelPerfil user={USUARIO} {...delSelector()} />);
    fireEvent.click(screen.getByText('edit.avatar.change'));

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('T5: elegir una foto llama a lo suyo y NO cierra: se ve el cambio y se puede seguir', () => {
    const props = delSelector();
    render(<FotoDelPerfil user={USUARIO} {...props} />);
    fireEvent.click(screen.getByText('edit.avatar.change'));

    fireEvent.click(screen.getByText('elegir'));

    expect(props.onSelectPreset).toHaveBeenCalledWith('p-1');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('T6: sin usuario todavía no revienta', () => {
    render(<FotoDelPerfil user={null} {...delSelector()} />);

    expect(mockAvatar).toHaveBeenCalledWith({
      userId: undefined,
      size: 'md',
      version: undefined,
    });
  });
});
