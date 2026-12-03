import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

/**
 * La fila de Apple en «Cuentas vinculadas» (ADR-016).
 *
 *   #   estado                                     | se ve
 *   ----|------------------------------------------|----------------------------------------------
 *   F1  Apple disponible, sin vincular             | fila ENCIMA de Google, «Vincular Apple»
 *   F2  vinculado y se puede quitar                | «Conectada» y «Desvincular»
 *   F3  vinculado sin otra forma de entrar         | «Desvincular» desactivado, con el motivo
 *   F4  sin Apple aquí y sin vincular              | sin fila
 *   F5  sin Apple aquí pero vinculado              | la fila, para poder quitarlo
 *   F6  la ventana de la contraseña                | recibe el proveedor
 *   F7  cuenta sin contraseña                      | la ventana pide el código: recibe conCodigo,
 *                                                  | el correo y cómo pedirlo (ADR-061)
 *   F8  fila de Google, sin contraseña, con Apple  | se puede desvincular (ADR-061)
 *   F9  fila de Google, sin contraseña ni Apple    | el motivo de siempre: único método
 *       (F3, F9: el botón se llama «Desvincular», como se ve; el motivo va
 *       como su descripción accesible)
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave, i18n: { language: 'es' } }),
}));
vi.mock('../components/layout/HeaderAuth', () => ({ default: () => null }));
vi.mock('../components/profile/AvatarPicker', () => ({ default: () => null }));
vi.mock('../components/ui/CountryAutocomplete', () => ({
  default: () => null,
}));
vi.mock('../components/ui/FullScreenLoader', () => ({ default: () => null }));
vi.mock('../hooks/useAvatar', () => ({ useAvatar: () => ({}) }));
const ventana = vi.hoisted(() => ({ props: null }));
vi.mock('../components/profile/ContrasenaParaGoogleModal', () => ({
  default: (props) => {
    ventana.props = props;
    return null;
  },
}));

const estado = vi.hoisted(() => ({}));
vi.mock('../hooks/useEditProfile', () => ({
  useEditProfile: () => estado,
}));

const EditProfile = (await import('./EditProfile')).default;

const pintar = (extra) => {
  Object.assign(estado, {
    user: { handicap: null, handicap_updated_at: null },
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
    hasPassword: true,
    isGoogleLinked: false,
    modoDeApple: 'web',
    isAppleLinked: false,
    canUnlinkApple: true,
    canUnlinkGoogle: true,
    handleLinkApple: vi.fn(),
    handleUnlinkApple: vi.fn(),
    proveedorDeLaVentana: 'apple',
    ...extra,
  });
  render(
    <MemoryRouter>
      <EditProfile />
    </MemoryRouter>,
  );
};

describe('EditProfile · la fila de Apple (ADR-016)', () => {
  beforeEach(() => {
    for (const clave of Object.keys(estado)) delete estado[clave];
  });

  it('F1 sin vincular: encima de Google, con «Vincular Apple»', () => {
    pintar();
    const apple = screen.getByTestId('cuenta-de-apple');
    const google = screen.getByTestId('cuenta-de-google');
    expect(
      apple.compareDocumentPosition(google) &
        globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      within(apple).getByText('edit.linkedAccounts.notLinked'),
    ).toBeInTheDocument();
    fireEvent.click(
      within(apple).getByRole('button', {
        name: 'edit.linkedAccounts.linkApple',
      }),
    );
    expect(estado.handleLinkApple).toHaveBeenCalled();
  });

  it('F2 vinculado: conectada y se puede desvincular', () => {
    pintar({ isAppleLinked: true });
    const apple = screen.getByTestId('cuenta-de-apple');
    expect(
      within(apple).getByText('edit.linkedAccounts.linked'),
    ).toBeInTheDocument();
    fireEvent.click(
      within(apple).getByRole('button', { name: 'edit.linkedAccounts.unlink' }),
    );
    expect(estado.handleUnlinkApple).toHaveBeenCalled();
  });

  it('F3 vinculado sin otra forma de entrar: no se puede quitar', () => {
    pintar({ isAppleLinked: true, canUnlinkApple: false });
    // Se llama como se ve; el motivo es su descripción
    const boton = within(screen.getByTestId('cuenta-de-apple')).getByRole(
      'button',
      { name: 'edit.linkedAccounts.unlink' },
    );
    expect(boton).toBeDisabled();
    expect(boton).toHaveAccessibleDescription(
      'edit.linkedAccounts.cannotUnlinkOnly',
    );
  });

  it('F4 sin Apple en este sitio y sin vincular: sin fila', () => {
    pintar({ modoDeApple: null });
    expect(screen.queryByTestId('cuenta-de-apple')).not.toBeInTheDocument();
    expect(screen.getByTestId('cuenta-de-google')).toBeInTheDocument();
  });

  it('F5 sin Apple en este sitio pero vinculado: la fila, para quitarlo', () => {
    pintar({ modoDeApple: null, isAppleLinked: true });
    expect(
      within(screen.getByTestId('cuenta-de-apple')).getByRole('button', {
        name: 'edit.linkedAccounts.unlink',
      }),
    ).toBeInTheDocument();
  });

  it('F6 la ventana de la contraseña sabe de quién es', () => {
    pintar();
    expect(ventana.props.proveedor).toBe('apple');
  });

  it('F7 Dada una cuenta sin contraseña, Cuando se pinta, Entonces la ventana pide el código', () => {
    const pide = vi.fn();
    pintar({
      confirmaConCodigo: true,
      correoDeLaCuenta: 'ana@example.com',
      pideElCodigoDeConfirmacion: pide,
      yaConfirmado: true,
    });
    expect(ventana.props.conCodigo).toBe(true);
    expect(ventana.props.yaConfirmado).toBe(true);
    expect(ventana.props.correo).toBe('ana@example.com');
    expect(ventana.props.alPedirElCodigo).toBe(pide);
  });

  it('F7b Dada una cuenta con contraseña, Cuando se pinta, Entonces la ventana pide la contraseña', () => {
    pintar({ confirmaConCodigo: false });
    expect(ventana.props.conCodigo).toBe(false);
  });

  it('F8 Dada una cuenta sin contraseña con Apple, Cuando se pinta Google, Entonces se puede desvincular', () => {
    pintar({
      isGoogleLinked: true,
      isAppleLinked: true,
      canUnlinkGoogle: true,
      handleUnlinkGoogle: vi.fn(),
    });
    const boton = within(screen.getByTestId('cuenta-de-google')).getByRole(
      'button',
      { name: 'edit.linkedAccounts.unlink' },
    );
    expect(boton).toBeEnabled();
    fireEvent.click(boton);
    expect(estado.handleUnlinkGoogle).toHaveBeenCalled();
  });

  it('F9 Dada una cuenta sin contraseña ni Apple, Cuando se pinta Google, Entonces no se puede quitar', () => {
    pintar({ isGoogleLinked: true, canUnlinkGoogle: false });
    const boton = within(screen.getByTestId('cuenta-de-google')).getByRole(
      'button',
      { name: 'edit.linkedAccounts.unlink' },
    );
    expect(boton).toBeDisabled();
    expect(boton).toHaveAccessibleDescription(
      'edit.linkedAccounts.cannotUnlinkOnly',
    );
  });
});
