import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ConfirmarDesvincularAppleModal from './ConfirmarDesvincularAppleModal';

/**
 * El «¿seguro?» de desvincular Apple sin contraseña (ADR-016), sobre ModalShell.
 *
 *   #   caso                                  | se espera
 *   ----|---------------------------------------|----------------------------------------
 *   D1  se abre                               | diálogo con su título; el foco en «Cancelar»
 *   D2  Tab desde el último botón             | el foco no sale del diálogo
 *   D3  se cierra (Cancelar o Escape)         | el foco vuelve al botón que lo abrió
 *   D4  «Desvincular»                         | onConfirm
 *   D5  desvinculando                         | botones desactivados; Escape no cierra
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (clave) => clave }),
}));

const Pantalla = ({ onConfirm = vi.fn(), isLoading = false }) => {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAbierta(true)}>
        abrir
      </button>
      <ConfirmarDesvincularAppleModal
        isOpen={abierta}
        isLoading={isLoading}
        onConfirm={onConfirm}
        onCancel={() => setAbierta(false)}
      />
    </>
  );
};

const abre = (props) => {
  render(<Pantalla {...props} />);
  const abrir = screen.getByRole('button', { name: 'abrir' });
  abrir.focus();
  fireEvent.click(abrir);
  return abrir;
};

describe('ConfirmarDesvincularAppleModal', () => {
  it('D1 se abre con el foco en «Cancelar»', async () => {
    abre();
    expect(
      screen.getByRole('dialog', {
        name: 'edit.linkedAccounts.confirmUnlinkAppleTitle',
      }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'edit.linkedAccounts.cancel' }),
      ).toHaveFocus(),
    );
  });

  it('D2 el tabulador no saca el foco del diálogo', async () => {
    abre();
    const confirmar = screen.getByRole('button', {
      name: 'edit.linkedAccounts.confirmUnlinkAppleAction',
    });
    confirmar.focus();
    fireEvent.keyDown(document.activeElement, { key: 'Tab' });
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(
      true,
    );
  });

  it.each([
    [
      'Cancelar',
      () =>
        fireEvent.click(
          screen.getByRole('button', { name: 'edit.linkedAccounts.cancel' }),
        ),
    ],
    ['Escape', () => fireEvent.keyDown(document, { key: 'Escape' })],
  ])('D3 al cerrar con %s el foco vuelve al botón', async (_caso, cierra) => {
    const abrir = abre();
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument());
    cierra();
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(abrir).toHaveFocus());
  });

  it('D4 «Desvincular» confirma', () => {
    const onConfirm = vi.fn();
    abre({ onConfirm });
    fireEvent.click(
      screen.getByRole('button', {
        name: 'edit.linkedAccounts.confirmUnlinkAppleAction',
      }),
    );
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('D5 mientras desvincula, ni botones ni Escape', () => {
    abre({ isLoading: true });
    expect(
      screen.getByRole('button', { name: 'edit.linkedAccounts.cancel' }),
    ).toBeDisabled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
