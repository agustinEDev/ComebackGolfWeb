import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import SiFallaNada from './SiFallaNada';
import { registraElFallo } from '../../utils/registraElFallo';

/**
 *   #   | situación                               | qué pasa
 *   ----|-----------------------------------------|-----------------------------------
 *   N1  | no falla                                | pinta lo de dentro
 *   N2  | falla                                   | nada; lo de fuera sigue; se registra
 *   N3  | con `sitio`                             | se registra con ese sitio
 *   N4  | `alFallar` devuelve `true` (ya se ocupa)| no se registra
 *   N5  | el eco de la recarga por trozo viejo    | ni registro ni `alFallar`; pinta
 *       |                                         | `mientrasRecarga`
 */
vi.mock('../../utils/registraElFallo', () => ({ registraElFallo: vi.fn() }));

const recarga = vi.hoisted(() => ({ enCurso: false }));
vi.mock('../../utils/recargaPorTrozoViejo', () => ({
  esElEcoDeLaRecarga: () => recarga.enCurso,
}));

const Revienta = () => {
  throw new Error('no se pudo descargar');
};

describe('SiFallaNada', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(registraElFallo).mockClear();
    recarga.enCurso = false;
  });

  it('N1: pinta lo de dentro cuando no falla', () => {
    render(
      <SiFallaNada>
        <p>aviso</p>
      </SiFallaNada>,
    );
    expect(screen.getByText('aviso')).toBeInTheDocument();
  });

  it('N2: si lo de dentro falla, no pinta nada y lo de fuera sigue', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <>
        <SiFallaNada>
          <Revienta />
        </SiFallaNada>
        <p>la anotación</p>
      </>,
    );
    expect(screen.getByText('la anotación')).toBeInTheDocument();
    expect(registraElFallo).toHaveBeenCalledWith(
      'SiFallaNada',
      expect.any(String),
      expect.any(Error),
    );
  });

  it('N3-N4: con su sitio; y nada si quien lo usa ya se ocupa', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const alFallar = vi.fn(() => false);
    render(
      <SiFallaNada sitio="Hoja" alFallar={alFallar}>
        <Revienta />
      </SiFallaNada>,
    );
    expect(alFallar).toHaveBeenCalledWith(expect.any(Error));
    expect(registraElFallo).toHaveBeenCalledWith(
      'Hoja',
      expect.any(String),
      expect.any(Error),
    );

    vi.mocked(registraElFallo).mockClear();
    render(
      <SiFallaNada sitio="Hoja" alFallar={() => true}>
        <Revienta />
      </SiFallaNada>,
    );
    expect(registraElFallo).not.toHaveBeenCalled();
  });

  it('N5: el eco de la recarga no es un fallo: pinta «mientrasRecarga»', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    recarga.enCurso = true;
    const alFallar = vi.fn();
    render(
      <SiFallaNada alFallar={alFallar} mientrasRecarga={<p>actualizando</p>}>
        <Revienta />
      </SiFallaNada>,
    );
    expect(screen.getByText('actualizando')).toBeInTheDocument();
    expect(alFallar).not.toHaveBeenCalled();
    expect(registraElFallo).not.toHaveBeenCalled();
  });
});
