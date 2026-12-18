import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

/**
 *   #   | situación                       | qué pasa
 *   ----|---------------------------------|---------------------------------------------
 *   B1  | sin pulsar                      | «Compartir», sin hoja (ni se descarga)
 *   B2  | al pulsar                       | la hoja, con lo que se comparte y su título
 *   B2b | mientras llega su trozo         | «Abriendo»
 *   B3  | al cerrarla y volver a abrirla  | se va; vuelve con la misma memoria
 *   B4  | con etiqueta                    | ese nombre accesible
 *   B7  | en una cabecera                 | icono y texto, 44 px
 *   B8  | compacto (cabecera estrecha)    | a 360 px, solo el icono
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (c) => c, i18n: { language: 'es' } }),
}));

const hoja = vi.hoisted(() => ({ props: null }));
vi.mock('./HojaDeCompartir', () => ({
  default: (props) => {
    hoja.props = props;
    return (
      <div role="dialog" aria-label="hoja">
        <button type="button" onClick={props.onClose}>
          cerrar
        </button>
      </div>
    );
  },
}));

const { default: BotonDeCompartir } = await import('./BotonDeCompartir');

describe('BotonDeCompartir', () => {
  it('B1-B3: abre la hoja con lo que se comparte, y se cierra', async () => {
    render(
      <BotonDeCompartir
        kind="SCORECARD"
        scope="STROKE_GROUP"
        targetId="g1"
        subjectId="u1"
        que="SCORECARD"
      />,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'share.button' }));
    // Mientras llega el trozo de la hoja, se nota el toque
    expect(screen.getByRole('status')).toHaveTextContent('share.opening');
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    const memoria = hoja.props.memoria;
    expect(memoria).toEqual({});
    expect(hoja.props.peticion).toEqual({
      kind: 'SCORECARD',
      scope: 'STROKE_GROUP',
      targetId: 'g1',
      subjectId: 'u1',
    });
    expect(hoja.props.que).toBe('SCORECARD');
    fireEvent.click(screen.getByRole('button', { name: 'cerrar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // Volver a abrirla le pasa la misma memoria: lo creado se reutiliza
    fireEvent.click(screen.getByRole('button', { name: 'share.button' }));
    await screen.findByRole('dialog');
    expect(hoja.props.memoria).toBe(memoria);
  });

  it('B4: con su etiqueta', () => {
    render(
      <BotonDeCompartir
        kind="STATS"
        scope="PROFILE"
        que="STATS"
        etiqueta="Compartir la tarjeta de Ana"
      />,
    );
    expect(
      screen.getByRole('button', { name: 'Compartir la tarjeta de Ana' }),
    ).toHaveAttribute('aria-haspopup', 'dialog');
  });
});

describe('BotonDeCompartir · texto', () => {
  it('B5: con su texto', () => {
    render(
      <BotonDeCompartir kind="STATS" scope="PROFILE" que="STATS" texto="Ana" />,
    );
    expect(screen.getByRole('button', { name: 'Ana' })).toBeInTheDocument();
  });
});

describe('BotonDeCompartir · con la memoria de la pantalla', () => {
  it('B6: dentro de un proveedor, todos sus botones usan la misma, aunque se desmonten', async () => {
    const { default: ProveedorDeLoCompartido } =
      await import('./ProveedorDeLoCompartido');
    const Pantalla = ({ conBoton }) => (
      <ProveedorDeLoCompartido>
        {conBoton && (
          <BotonDeCompartir kind="STATS" scope="PROFILE" que="STATS" />
        )}
      </ProveedorDeLoCompartido>
    );
    const { rerender } = render(<Pantalla conBoton />);
    fireEvent.click(screen.getByRole('button', { name: 'share.button' }));
    await screen.findByRole('dialog');
    const memoria = hoja.props.memoria;
    // Cambiar de pestaña desmonta el botón; al volver, la misma memoria
    rerender(<Pantalla conBoton={false} />);
    rerender(<Pantalla conBoton />);
    fireEvent.click(screen.getByRole('button', { name: 'share.button' }));
    await screen.findByRole('dialog');
    expect(hoja.props.memoria).toBe(memoria);
  });

  it('B7: otra pantalla, otra memoria', async () => {
    const { default: ProveedorDeLoCompartido } =
      await import('./ProveedorDeLoCompartido');
    const abrirEn = async () => {
      const vista = render(
        <ProveedorDeLoCompartido>
          <BotonDeCompartir kind="STATS" scope="PROFILE" que="STATS" />
        </ProveedorDeLoCompartido>,
      );
      fireEvent.click(screen.getByRole('button', { name: 'share.button' }));
      await screen.findByRole('dialog');
      const memoria = hoja.props.memoria;
      vista.unmount();
      return memoria;
    };
    expect(await abrirEn()).not.toBe(await abrirEn());
  });
});

describe('BotonDeCompartir · en una cabecera', () => {
  it('B7: icono y texto, con 44 px de alto', () => {
    render(<BotonDeCompartir kind="STATS" scope="PROFILE" que="STATS" />);
    const boton = screen.getByRole('button', { name: 'share.button' });
    expect(boton).toHaveClass('min-h-11', 'min-w-11');
    expect(boton.querySelector('svg')).not.toBeNull();
    expect(screen.getByText('share.button')).not.toHaveClass('sr-only');
  });

  it('B8: compacto, a 360 px solo el icono (el texto, para el lector) y desde sm, los dos', () => {
    render(
      <BotonDeCompartir kind="STATS" scope="PROFILE" que="STATS" compacto />,
    );
    expect(
      screen.getByRole('button', { name: 'share.button' }),
    ).toBeInTheDocument();
    expect(screen.getByText('share.button')).toHaveClass(
      'sr-only',
      'sm:not-sr-only',
    );
  });
});
