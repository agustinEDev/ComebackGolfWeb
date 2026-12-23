import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FichaFederativaModal from './FichaFederativaModal';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, valores) =>
      valores ? `${clave} ${Object.values(valores).join(' ')}` : clave,
    i18n: { language: 'es' },
  }),
}));

const mockLista = vi.fn();
vi.mock('./FichasFederativas', () => ({
  default: (props) => {
    mockLista(props);
    return <div data-testid="la-lista" />;
  },
}));

describe('FichaFederativaModal (23 dic 2026)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('D1: cerrado no monta la lista: abrirlo es lo que pregunta a la RFEG', () => {
    render(
      <FichaFederativaModal
        isOpen={false}
        onClose={() => {}}
        onConfirmada={() => {}}
      />,
    );

    expect(screen.queryByTestId('la-lista')).not.toBeInTheDocument();
    expect(mockLista).not.toHaveBeenCalled();
  });

  it('D2: abierto es un diálogo con su título y le pasa a la lista lo suyo', () => {
    const onConfirmada = vi.fn();
    const alRevisar = vi.fn();
    render(
      <FichaFederativaModal
        isOpen
        onClose={() => {}}
        onConfirmada={onConfirmada}
        alRevisarElNombre={alRevisar}
      />,
    );

    expect(
      screen.getByRole('dialog', { name: 'rfegRecord.modalTitle' }),
    ).toBeInTheDocument();
    expect(mockLista).toHaveBeenCalledWith({
      onConfirmada,
      alRevisarElNombre: alRevisar,
    });
  });

  it('D3: la X lo cierra', () => {
    const onClose = vi.fn();
    render(
      <FichaFederativaModal isOpen onClose={onClose} onConfirmada={() => {}} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'rfegRecord.close' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockLista).toHaveBeenCalledWith(
      expect.objectContaining({ alRevisarElNombre: null }),
    );
  });
});
