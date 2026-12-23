import { describe, it, expect, vi } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  within,
  waitFor,
} from '@testing-library/react';
import HandicapRequestModal from './HandicapRequestModal';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, valores) =>
      valores ? `${clave} ${Object.values(valores).join(' ')}` : clave,
  }),
}));

vi.mock('../../composition', () => ({
  updateRfegHandicapUseCase: { execute: vi.fn() },
  updateManualHandicapUseCase: { execute: vi.fn() },
}));

const mockFichas = vi.fn();
vi.mock('./FichasFederativas', () => ({
  default: (props) => {
    mockFichas(props);
    return <div data-testid="las-fichas" />;
  },
}));

vi.mock('../../utils/toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

/**
 * El modal se abre por dos motivos distintos, y decía lo mismo en los dos
 * (FE #677): «Tu perfil no tiene hándicap configurado» a quien sí tenía uno y
 * solo no se le había podido actualizar hoy.
 */
describe('HandicapRequestModal · el texto dice por qué se abre (FE #677)', () => {
  const abrir = (props) =>
    render(
      <HandicapRequestModal
        isOpen
        user={{ id: 'u-1', country_code: 'ES' }}
        onClose={() => {}}
        onSaved={() => {}}
        {...props}
      />,
    );

  it('M1: sin hándicap, dice que no lo tiene', () => {
    abrir({ handicapActual: null });

    expect(screen.getByText('handicapModal.subtitle')).toBeInTheDocument();
    expect(
      screen.queryByText(/handicapModal\.subtitleStale/),
    ).not.toBeInTheDocument();
  });

  it('M2: con uno guardado, dice cuál es y que hoy no se ha podido actualizar', () => {
    abrir({ handicapActual: 18 });

    expect(
      screen.getByText('handicapModal.subtitleStale 18.0'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('handicapModal.subtitle'),
    ).not.toBeInTheDocument();
  });

  // Un hándicap plus se guarda negativo y se lee con «+» (FE #797)
  it('H1: con un plus guardado, se dice con «+»', () => {
    abrir({ handicapActual: -2 });

    expect(
      screen.getByText('handicapModal.subtitleStale +2.0'),
    ).toBeInTheDocument();
  });
});

/**
 * Auditoría legal del 20 oct 2026 (F4): el hándicap que se trae de la RFEG dice
 * de dónde sale. El que se introduce a mano, no.
 */
describe('HandicapRequestModal · fuente del hándicap (F4)', () => {
  const abrir = (user) =>
    render(
      <HandicapRequestModal
        isOpen
        user={user}
        onClose={() => {}}
        onSaved={() => {}}
      />,
    );

  it('F4: en la pestaña de la RFEG se cita a la federación, con su enlace', () => {
    abrir({ id: 'u-1', country_code: 'ES' });

    expect(screen.getByText(/source\.prefix/)).toBeInTheDocument();
    const enlace = screen.getByRole('link', { name: 'source.rfegName' });
    expect(enlace).toHaveAttribute('href', 'https://www.rfegolf.es');
    expect(enlace).toHaveAttribute('target', '_blank');
  });

  it('F4: en la manual, no', () => {
    abrir({ id: 'u-1', country_code: 'ES' });

    fireEvent.click(screen.getByText('handicapModal.manualTab'));

    expect(screen.queryByRole('link', { name: 'source.rfegName' })).toBeNull();
  });

  it('F4: sin la RFEG disponible (no español), no', () => {
    abrir({ id: 'u-1', country_code: 'FR' });

    expect(screen.queryByRole('link', { name: 'source.rfegName' })).toBeNull();
  });
});

/**
 * Las dos formas de configurarlo son pestañas de verdad (FE #658), y solo
 * existen para quien puede tirar de la RFEG.
 */
describe('HandicapRequestModal · pestañas (FE #658)', () => {
  const abrir = (user) =>
    render(
      <HandicapRequestModal
        isOpen
        user={user}
        onClose={() => {}}
        onSaved={() => {}}
      />,
    );

  it('T1: en España, barra con nombre, panel nombrado por su pestaña y las flechas', () => {
    abrir({ id: 'u-1', country_code: 'ES' });

    const barra = screen.getByRole('tablist', {
      name: 'handicapModal.tabsLabel',
    });
    const [rfeg, manual] = within(barra).getAllByRole('tab');
    expect(rfeg).toHaveAttribute('aria-selected', 'true');
    expect(manual).toHaveAttribute('tabindex', '-1');
    const panel = screen.getByRole('tabpanel', {
      name: 'handicapModal.rfegTab',
    });
    expect(rfeg).toHaveAttribute('aria-controls', panel.id);
    expect(
      within(panel).getByRole('button', { name: 'handicapModal.fetchRfeg' }),
    ).toBeInTheDocument();
    // Con su botón dentro, el panel no es una parada más
    expect(panel).not.toHaveAttribute('tabindex');

    fireEvent.keyDown(rfeg, { key: 'ArrowRight' });

    expect(manual).toHaveAttribute('aria-selected', 'true');
    expect(manual).toHaveFocus();
    expect(
      screen.getByRole('tabpanel', { name: 'handicapModal.manualTab' }).tagName,
    ).toBe('FORM');
    fireEvent.keyDown(manual, { key: 'ArrowRight' });
    expect(rfeg).toHaveAttribute('aria-selected', 'true');
  });

  it('T2: fuera de España no hay pestañas, y el formulario manual no se hace pasar por un panel', () => {
    abrir({ id: 'u-1', country_code: 'FR' });

    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('tabpanel')).toBeNull();
    expect(
      screen
        .getByRole('button', { name: 'edit.handicap.updateManually' })
        .closest('form'),
    ).toBeInTheDocument();
  });

  it('T3: si deja de poder tirar de la RFEG con el modal abierto, no se queda en su panel', () => {
    const props = { isOpen: true, onClose: () => {}, onSaved: () => {} };
    const { rerender } = render(
      <HandicapRequestModal
        {...props}
        user={{ id: 'u-1', country_code: 'ES' }}
      />,
    );

    rerender(
      <HandicapRequestModal
        {...props}
        user={{ id: 'u-1', country_code: 'FR' }}
      />,
    );

    expect(
      screen.queryByRole('button', { name: 'handicapModal.fetchRfeg' }),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: 'edit.handicap.updateManually' }),
    ).toBeInTheDocument();
  });
});

// QA del 26 oct (FE #938): el plus con el «+» de al lado, no con un «-»
describe('HandicapRequestModal · el «+» del hándicap a mano', () => {
  it('P4: con el «+» pulsado se guarda en negativo', async () => {
    const { updateManualHandicapUseCase } = await import('../../composition');
    updateManualHandicapUseCase.execute.mockResolvedValue({});
    render(
      <HandicapRequestModal
        isOpen
        user={{ id: 'u-1', country_code: 'ES' }}
        onClose={() => {}}
        onSaved={() => {}}
      />,
    );
    fireEvent.click(screen.getByText('handicapModal.manualTab'));

    fireEvent.change(screen.getByLabelText('edit.handicap.manual'), {
      target: { value: '1.5' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'handicapField.plus' }));
    fireEvent.submit(
      screen.getByLabelText('edit.handicap.manual').closest('form'),
    );

    await waitFor(() =>
      expect(updateManualHandicapUseCase.execute).toHaveBeenCalledWith({
        userId: 'u-1',
        handicap: -1.5,
      }),
    );
  });

  // 26 oct: el campo es de texto; «1,» con la coma colgando guarda 1
  it('P7: «1,» guarda 1', async () => {
    const { updateManualHandicapUseCase } = await import('../../composition');
    updateManualHandicapUseCase.execute.mockResolvedValue({});
    render(
      <HandicapRequestModal
        isOpen
        user={{ id: 'u-1', country_code: 'ES' }}
        onClose={() => {}}
        onSaved={() => {}}
      />,
    );
    fireEvent.click(screen.getByText('handicapModal.manualTab'));

    fireEvent.change(screen.getByLabelText('edit.handicap.manual'), {
      target: { value: '1,' },
    });
    fireEvent.submit(
      screen.getByLabelText('edit.handicap.manual').closest('form'),
    );

    await waitFor(() =>
      expect(updateManualHandicapUseCase.execute).toHaveBeenCalledWith({
        userId: 'u-1',
        handicap: 1,
      }),
    );
  });
});

/**
 * La RFEG no le encuentra por su nombre (23 dic 2026): en vez de solo el error,
 * las fichas que pueden ser la suya, dentro del mismo modal.
 */
describe('HandicapRequestModal · «¿Eres tú?» cuando la RFEG no le encuentra', () => {
  const abrir = async (
    props = {},
    user = { id: 'u-1', country_code: 'ES' },
  ) => {
    const { updateRfegHandicapUseCase } = await import('../../composition');
    const customToast = (await import('../../utils/toast')).default;
    vi.clearAllMocks();
    const onSaved = vi.fn();
    const onClose = vi.fn();
    render(
      <HandicapRequestModal
        isOpen
        user={user}
        onClose={onClose}
        onSaved={onSaved}
        {...props}
      />,
    );
    return { updateRfegHandicapUseCase, customToast, onSaved, onClose };
  };
  const fallo = (status, deLaApi = true) =>
    Object.assign(new Error('x'), { status, deLaApi });

  it('Q1: con un 404 salen las fichas en el mismo modal, sin mensaje de error, y se avisa a quien abre', async () => {
    const onNoEncontrado = vi.fn();
    const alRevisarElNombre = vi.fn();
    const { updateRfegHandicapUseCase, customToast, onSaved, onClose } =
      await abrir({ onNoEncontrado, alRevisarElNombre });
    updateRfegHandicapUseCase.execute.mockRejectedValue(fallo(404));

    fireEvent.click(screen.getByText('handicapModal.fetchRfeg'));

    expect(await screen.findByTestId('las-fichas')).toBeInTheDocument();
    expect(
      screen.queryByText('handicapModal.fetchRfeg'),
    ).not.toBeInTheDocument();
    expect(customToast.error).not.toHaveBeenCalled();
    expect(onNoEncontrado).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    // Confirmar una ficha es guardar: se cierra como al traer el hándicap
    expect(mockFichas).toHaveBeenLastCalledWith({
      onConfirmada: onSaved,
      alRevisarElNombre,
    });
  });

  it('Q2: sin a quién avisar también salen las fichas', async () => {
    const { updateRfegHandicapUseCase } = await abrir();
    updateRfegHandicapUseCase.execute.mockRejectedValue(fallo(404));

    fireEvent.click(screen.getByText('handicapModal.fetchRfeg'));

    expect(await screen.findByTestId('las-fichas')).toBeInTheDocument();
  });

  it.each([[503], [429], [500], [undefined]])(
    'Q3: otro fallo (%s) es el error de siempre, sin fichas',
    async (status) => {
      const onNoEncontrado = vi.fn();
      const { updateRfegHandicapUseCase, customToast } = await abrir({
        onNoEncontrado,
      });
      updateRfegHandicapUseCase.execute.mockRejectedValue(fallo(status));

      fireEvent.click(screen.getByText('handicapModal.fetchRfeg'));

      await waitFor(() =>
        expect(customToast.error).toHaveBeenCalledWith(
          'toasts.failedToUpdateHandicapRFEG',
        ),
      );
      expect(screen.queryByTestId('las-fichas')).not.toBeInTheDocument();
      expect(onNoEncontrado).not.toHaveBeenCalled();
    },
  );

  it.each([[false], [undefined]])(
    'Q3b: un 404 que no contesta nuestra API (%s) es un fallo, no «no te encuentra»',
    async (deLaApi) => {
      const { updateRfegHandicapUseCase, customToast } = await abrir();
      updateRfegHandicapUseCase.execute.mockRejectedValue(
        Object.assign(new Error('x'), { status: 404, deLaApi }),
      );

      fireEvent.click(screen.getByText('handicapModal.fetchRfeg'));

      await waitFor(() => expect(customToast.error).toHaveBeenCalledTimes(1));
      expect(screen.queryByTestId('las-fichas')).not.toBeInTheDocument();
    },
  );

  it('Q7: con las fichas dentro el fondo se desplaza (caben más de las que entran en un móvil); sin ellas, centrado como siempre', async () => {
    const { updateRfegHandicapUseCase } = await abrir();
    updateRfegHandicapUseCase.execute.mockRejectedValue(fallo(404));
    expect(screen.getByRole('dialog').className).not.toContain(
      'overflow-y-auto',
    );

    fireEvent.click(screen.getByText('handicapModal.fetchRfeg'));
    await screen.findByTestId('las-fichas');

    expect(screen.getByRole('dialog').className).toContain('overflow-y-auto');
  });

  it('Q6: con las fichas a la vista, ir a «Manual» y volver no las vuelve a montar (no repite la consulta)', async () => {
    const { updateRfegHandicapUseCase } = await abrir();
    updateRfegHandicapUseCase.execute.mockRejectedValue(fallo(404));
    fireEvent.click(screen.getByText('handicapModal.fetchRfeg'));
    const fichas = await screen.findByTestId('las-fichas');

    fireEvent.click(screen.getByText('handicapModal.manualTab'));
    fireEvent.click(screen.getByText('handicapModal.rfegTab'));

    // El mismo nodo: no se desmontó
    expect(screen.getByTestId('las-fichas')).toBe(fichas);
  });

  it('Q4: con ficha confirmada, un 404 es que su ficha no aparece: error, no la lista', async () => {
    const { updateRfegHandicapUseCase, customToast } = await abrir(
      {},
      { id: 'u-1', country_code: 'ES', rfeg_licence: 'GC01234567' },
    );
    updateRfegHandicapUseCase.execute.mockRejectedValue(fallo(404));

    fireEvent.click(screen.getByText('handicapModal.fetchRfeg'));

    await waitFor(() => expect(customToast.error).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('las-fichas')).not.toBeInTheDocument();
  });

  it('Q5: si la encuentra, todo como siempre', async () => {
    const { updateRfegHandicapUseCase, customToast, onSaved } = await abrir();
    updateRfegHandicapUseCase.execute.mockResolvedValue({});

    fireEvent.click(screen.getByText('handicapModal.fetchRfeg'));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(customToast.success).toHaveBeenCalledWith(
      'toasts.handicapUpdatedRFEG',
    );
    expect(screen.queryByTestId('las-fichas')).not.toBeInTheDocument();
  });
});
