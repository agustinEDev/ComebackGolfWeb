import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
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
      bloqueada: false,
      alCambiarElEnvio: expect.any(Function),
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

  it('D4: sin «No estoy federado» que ofrecer (el perfil) no sale', () => {
    render(
      <FichaFederativaModal
        isOpen
        onClose={() => {}}
        onConfirmada={() => {}}
      />,
    );

    expect(screen.queryByTestId('ficha-no-federado')).not.toBeInTheDocument();
    expect(
      screen.queryByText('rfegRecord.notFederated'),
    ).not.toBeInTheDocument();
  });

  it('D5: desde Inicio lleva «No estoy federado» DEBAJO de la lista, con su explicación y alto para el dedo', () => {
    const alNoEstar = vi.fn();
    render(
      <FichaFederativaModal
        isOpen
        onClose={() => {}}
        onConfirmada={() => {}}
        alNoEstarFederado={alNoEstar}
      />,
    );

    const pie = screen.getByTestId('ficha-no-federado');
    expect(pie).toHaveTextContent('rfegRecord.notFederatedHelp');
    expect(
      screen.getByTestId('la-lista').compareDocumentPosition(pie) &
        globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const boton = screen.getByRole('button', {
      name: 'rfegRecord.notFederated',
    });
    expect(boton.className).toContain('min-h-11');
    expect(boton).toBeEnabled();
    // No se lo lleva la lista: es del diálogo
    expect(mockLista.mock.lastCall[0]).not.toHaveProperty('alNoEstarFederado');

    fireEvent.click(boton);

    expect(alNoEstar).toHaveBeenCalledTimes(1);
  });

  it('D6: mientras se manda, no se puede pulsar', () => {
    const alNoEstar = vi.fn();
    render(
      <FichaFederativaModal
        isOpen
        onClose={() => {}}
        onConfirmada={() => {}}
        alNoEstarFederado={alNoEstar}
        enviandoNoFederado
      />,
    );

    const boton = screen.getByRole('button', {
      name: 'rfegRecord.notFederated',
    });
    expect(boton).toBeDisabled();
    fireEvent.click(boton);
    expect(alNoEstar).not.toHaveBeenCalled();
  });

  it('D7: cerrado tampoco sale', () => {
    render(
      <FichaFederativaModal
        isOpen={false}
        onClose={() => {}}
        onConfirmada={() => {}}
        alNoEstarFederado={() => {}}
      />,
    );

    expect(screen.queryByTestId('ficha-no-federado')).not.toBeInTheDocument();
  });

  it('D8: mientras se manda «No estoy federado», la lista queda bloqueada: no se confirma una ficha a la vez', () => {
    render(
      <FichaFederativaModal
        isOpen
        onClose={() => {}}
        onConfirmada={() => {}}
        alNoEstarFederado={() => {}}
        enviandoNoFederado
      />,
    );

    expect(mockLista.mock.lastCall[0].bloqueada).toBe(true);
  });

  it('D9: mientras se confirma una ficha, «No estoy federado» no se puede pulsar; al acabar, sí', () => {
    const alNoEstar = vi.fn();
    render(
      <FichaFederativaModal
        isOpen
        onClose={() => {}}
        onConfirmada={() => {}}
        alNoEstarFederado={alNoEstar}
      />,
    );
    const boton = () =>
      screen.getByRole('button', { name: 'rfegRecord.notFederated' });

    act(() => mockLista.mock.lastCall[0].alCambiarElEnvio(true));
    expect(boton()).toBeDisabled();
    fireEvent.click(boton());
    expect(alNoEstar).not.toHaveBeenCalled();

    act(() => mockLista.mock.lastCall[0].alCambiarElEnvio(false));
    expect(boton()).toBeEnabled();
  });
});
