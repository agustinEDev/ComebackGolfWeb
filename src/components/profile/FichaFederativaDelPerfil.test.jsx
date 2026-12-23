import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FichaFederativaDelPerfil from './FichaFederativaDelPerfil';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, valores) =>
      valores ? `${clave} ${Object.values(valores).join(' ')}` : clave,
    i18n: { language: 'es' },
  }),
}));

const pintar = (props) =>
  render(
    <FichaFederativaDelPerfil
      licencia={null}
      puedeBuscar
      onBuscar={() => {}}
      onNoSoyYo={() => {}}
      {...props}
    />,
  );

describe('FichaFederativaDelPerfil (23 dic 2026)', () => {
  it('P1: con ficha confirmada, su licencia y «No soy yo»', () => {
    const onNoSoyYo = vi.fn();
    pintar({ licencia: 'GC01234567', onNoSoyYo });

    expect(
      screen.getByText('rfegRecord.licence GC01234567'),
    ).toBeInTheDocument();
    expect(screen.queryByText('rfegRecord.find')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('rfegRecord.notMe'));
    expect(onNoSoyYo).toHaveBeenCalledTimes(1);
  });

  it('P2: la ficha se ve también fuera de España, que es donde se conserva', () => {
    pintar({ licencia: 'GC01234567', puedeBuscar: false });

    expect(screen.getByText('rfegRecord.notMe')).toBeInTheDocument();
  });

  it('P3: mientras se quita, el botón lo dice y no se pulsa', () => {
    pintar({ licencia: 'GC01234567', quitando: true });

    const boton = screen.getByText('rfegRecord.removing');
    expect(boton).toBeDisabled();
    expect(screen.queryByText('rfegRecord.notMe')).not.toBeInTheDocument();
  });

  it('P4: español sin ficha, «Buscar mi ficha»', () => {
    const onBuscar = vi.fn();
    pintar({ onBuscar });

    expect(screen.getByText('rfegRecord.findHelp')).toBeInTheDocument();
    expect(screen.queryByText('rfegRecord.notMe')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('rfegRecord.find'));
    expect(onBuscar).toHaveBeenCalledTimes(1);
  });

  it('P5: sin ficha y fuera de España no hay nada que enseñar', () => {
    const { container } = pintar({ puedeBuscar: false });

    expect(container).toBeEmptyDOMElement();
  });
});
