import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import InstallInstructionsModal from './InstallInstructionsModal';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => key,
    i18n: { language: 'es', changeLanguage: vi.fn() },
  }),
}));

const open = (onClose = vi.fn()) =>
  render(<InstallInstructionsModal isOpen onClose={onClose} />);

/**
 * Guia de instalacion paso a paso (FE #335), que queda solo para Safari en el
 * Mac: en iPhone y iPad el aviso lleva a la App Store (9 dic 2026).
 */
describe('InstallInstructionsModal', () => {
  it('renders nothing while closed', () => {
    const { container } = render(
      <InstallInstructionsModal isOpen={false} onClose={vi.fn()} />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('covers desktop Safari through the File menu, in order', () => {
    open();

    const steps = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(steps).toEqual([
      '1installModal.steps.openFileMenu',
      '2installModal.steps.chooseDock',
    ]);
  });

  it('announces itself as a dialog', () => {
    open();

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-labelledby', 'install-modal-title');
  });

  it('closes on the button, on the backdrop and on Escape', () => {
    const onClose = vi.fn();

    const { unmount: closeButton } = open(onClose);
    fireEvent.click(screen.getByText('installModal.gotIt'));
    expect(onClose).toHaveBeenCalledTimes(1);
    closeButton();

    const { unmount: backdrop } = open(onClose);
    // El gesto entero en el fondo: pulsar y soltar ahí
    fireEvent.mouseDown(screen.getByTestId('install-instructions-backdrop'));
    fireEvent.mouseUp(screen.getByTestId('install-instructions-backdrop'));
    fireEvent.click(screen.getByTestId('install-instructions-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(2);
    backdrop();

    open(onClose);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('does not close when the dialog itself is clicked', () => {
    const onClose = vi.fn();
    open(onClose);

    fireEvent.click(screen.getByRole('dialog'));

    expect(onClose).not.toHaveBeenCalled();
  });

  it('moves focus into the dialog on open', () => {
    open();

    expect(document.activeElement).toBe(
      screen.getByLabelText('installModal.close'),
    );
  });

  it('returns focus to whatever opened it', () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();

    const { unmount } = open();
    expect(document.activeElement).not.toBe(trigger);

    unmount();

    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it('keeps Tab inside the dialog', () => {
    open();
    const focusables = screen.getByRole('dialog').querySelectorAll('button');
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it('locks background scroll while open and restores it after', () => {
    document.body.style.overflow = 'scroll';

    const { unmount } = open();
    expect(document.body.style.overflow).toBe('hidden');

    unmount();
    expect(document.body.style.overflow).toBe('scroll');
  });
  it('stays reachable on a short viewport', () => {
    // Encontrado por CodeRabbit: con el fondo bloqueado y sin scroll propio, un
    // movil en horizontal se queda sin ver los ultimos pasos ni el boton
    open();

    const dialog = screen.getByRole('dialog');
    expect(dialog.className).toContain('overflow-y-auto');
    expect(dialog.className).toContain('max-h-[calc(100dvh-2rem)]');
  });
});
