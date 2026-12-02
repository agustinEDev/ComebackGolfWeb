import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import SendInvitationModal from './SendInvitationModal';

const mockT = (key) => key;

describe('SendInvitationModal', () => {
  let onClose;
  let onSend;
  let onSendByUserId;
  let onSearchUsers;

  beforeEach(() => {
    vi.useFakeTimers();
    onClose = vi.fn();
    onSend = vi.fn();
    onSendByUserId = vi.fn();
    onSearchUsers = vi.fn().mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Los tests de aquí abajo se escribieron cuando el modal abría por la pestaña
   *  de búsqueda. Ahora abre por la de amigos, así que se pulsa la de búsqueda y
   *  el resto del fichero sigue probando lo mismo que probaba. */
  const renderModal = (props = {}) => {
    const resultado = renderModalCrudo(props);
    const pestanaBuscar = screen.queryByTestId('tab-search-user');
    if (pestanaBuscar) fireEvent.click(pestanaBuscar);
    return resultado;
  };

  const renderModalCrudo = (props = {}) => {
    return render(
      <SendInvitationModal
        isOpen={true}
        onClose={onClose}
        onSend={onSend}
        onSendByUserId={onSendByUserId}
        onSearchUsers={onSearchUsers}
        isProcessing={false}
        t={mockT}
        {...props}
      />,
    );
  };

  it('should not render when isOpen is false', () => {
    render(
      <SendInvitationModal
        isOpen={false}
        onClose={onClose}
        onSend={onSend}
        onSendByUserId={onSendByUserId}
        onSearchUsers={onSearchUsers}
        isProcessing={false}
        t={mockT}
      />,
    );
    expect(screen.queryByTestId('invitation-tabs')).not.toBeInTheDocument();
  });

  it('should render tabs when isOpen is true', () => {
    renderModal();
    expect(screen.getByTestId('tab-search-user')).toBeInTheDocument();
    expect(screen.getByTestId('tab-by-email')).toBeInTheDocument();
  });

  it('should default to search user tab', () => {
    renderModal();
    expect(screen.getByTestId('user-search-input')).toBeInTheDocument();
    expect(
      screen.queryByTestId('invitation-email-input'),
    ).not.toBeInTheDocument();
  });

  it('should switch to email tab', () => {
    renderModal();
    fireEvent.click(screen.getByTestId('tab-by-email'));
    expect(screen.getByTestId('invitation-email-input')).toBeInTheDocument();
    expect(screen.queryByTestId('user-search-input')).not.toBeInTheDocument();
  });

  it('should switch back to search tab', () => {
    renderModal();
    fireEvent.click(screen.getByTestId('tab-by-email'));
    fireEvent.click(screen.getByTestId('tab-search-user'));
    expect(screen.getByTestId('user-search-input')).toBeInTheDocument();
  });

  // --- Email tab tests ---

  it('should have required email field on email tab', () => {
    renderModal();
    fireEvent.click(screen.getByTestId('tab-by-email'));
    expect(screen.getByTestId('invitation-email-input')).toHaveAttribute(
      'required',
    );
  });

  it('should call onSend with email and message from email tab', () => {
    renderModal();
    fireEvent.click(screen.getByTestId('tab-by-email'));

    fireEvent.change(screen.getByTestId('invitation-email-input'), {
      target: { value: 'player@example.com' },
    });
    fireEvent.change(screen.getByTestId('invitation-message-input'), {
      target: { value: 'Welcome!' },
    });

    const form = screen.getByTestId('invitation-email-input').closest('form');
    fireEvent.submit(form);

    expect(onSend).toHaveBeenCalledWith('player@example.com', 'Welcome!');
  });

  it('no envía un mensaje con un enlace y lo dice (SB-05)', () => {
    renderModal();
    fireEvent.click(screen.getByTestId('tab-by-email'));

    fireEvent.change(screen.getByTestId('invitation-email-input'), {
      target: { value: 'player@example.com' },
    });
    fireEvent.change(screen.getByTestId('invitation-message-input'), {
      target: { value: 'Entra en premio.com' },
    });
    fireEvent.submit(
      screen.getByTestId('invitation-email-input').closest('form'),
    );

    expect(onSend).not.toHaveBeenCalled();
    // Debajo del mensaje, que es lo que hay que cambiar, no del correo (Kind, 17 nov)
    expect(screen.getByTestId('message-error')).toHaveTextContent(
      /messageHasLink/,
    );
    expect(
      screen.getByTestId('invitation-email-input').parentElement,
    ).not.toHaveTextContent(/messageHasLink/);
  });

  it('el aviso del enlace se va al cambiar el mensaje', () => {
    renderModal();
    fireEvent.click(screen.getByTestId('tab-by-email'));
    fireEvent.change(screen.getByTestId('invitation-email-input'), {
      target: { value: 'player@example.com' },
    });
    fireEvent.change(screen.getByTestId('invitation-message-input'), {
      target: { value: 'Entra en premio.com' },
    });
    fireEvent.submit(
      screen.getByTestId('invitation-email-input').closest('form'),
    );

    fireEvent.change(screen.getByTestId('invitation-message-input'), {
      target: { value: 'Te espero' },
    });

    expect(screen.queryByTestId('message-error')).not.toBeInTheDocument();
  });

  it('enviada por correo, el mensaje también se vacía para la siguiente (Kind, 17 nov)', async () => {
    onSend.mockResolvedValue(true);
    renderModal();
    fireEvent.click(screen.getByTestId('tab-by-email'));
    fireEvent.change(screen.getByTestId('invitation-email-input'), {
      target: { value: 'player@example.com' },
    });
    fireEvent.change(screen.getByTestId('invitation-message-input'), {
      target: { value: 'Te espero' },
    });

    fireEvent.submit(
      screen.getByTestId('invitation-email-input').closest('form'),
    );

    // Con relojes falsos: se deja terminar la promesa del envío
    await act(async () => {});
    expect(screen.getByTestId('invitation-message-input')).toHaveValue('');
    expect(screen.getByTestId('invitation-email-input')).toHaveValue('');
  });

  it('si no se envía, el mensaje se queda para corregirlo', async () => {
    onSend.mockResolvedValue(false);
    renderModal();
    fireEvent.click(screen.getByTestId('tab-by-email'));
    fireEvent.change(screen.getByTestId('invitation-email-input'), {
      target: { value: 'player@example.com' },
    });
    fireEvent.change(screen.getByTestId('invitation-message-input'), {
      target: { value: 'Te espero' },
    });

    fireEvent.submit(
      screen.getByTestId('invitation-email-input').closest('form'),
    );

    await act(async () => {});
    expect(onSend).toHaveBeenCalled();
    expect(screen.getByTestId('invitation-message-input')).toHaveValue(
      'Te espero',
    );
  });

  it('should call onSend with null message when empty from email tab', () => {
    renderModal();
    fireEvent.click(screen.getByTestId('tab-by-email'));

    fireEvent.change(screen.getByTestId('invitation-email-input'), {
      target: { value: 'player@example.com' },
    });

    const form = screen.getByTestId('invitation-email-input').closest('form');
    fireEvent.submit(form);

    expect(onSend).toHaveBeenCalledWith('player@example.com', null);
  });

  // --- Search tab tests ---

  it('should show min chars hint when typing less than 2 chars', () => {
    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'a' },
    });
    expect(screen.getByText('send.searchMinChars')).toBeInTheDocument();
  });

  it('should call onSearchUsers after debounce', async () => {
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'John' },
    });

    // Advance past debounce
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    expect(onSearchUsers).toHaveBeenCalledWith('John');
  });

  it('should show search results in dropdown', async () => {
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
      {
        id: 'u2',
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'jane@test.com',
        countryCode: 'US',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });

    // Advance debounce timer and flush promise microtasks
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    expect(screen.getByTestId('search-results-dropdown')).toBeInTheDocument();
    expect(screen.getByTestId('search-result-u1')).toBeInTheDocument();
    expect(screen.getByTestId('search-result-u2')).toBeInTheDocument();
  });

  it('should show no users found when search returns empty', async () => {
    onSearchUsers.mockResolvedValue([]);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'xyz' },
    });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    expect(screen.getByTestId('no-users-found')).toBeInTheDocument();
  });

  it('should select user and show chip', async () => {
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'John' },
    });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    expect(screen.getByTestId('search-result-u1')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('search-result-u1'));

    expect(screen.getByTestId('selected-user-chip')).toBeInTheDocument();
    expect(screen.queryByTestId('user-search-input')).not.toBeInTheDocument();
  });

  it('should clear selected user when X is clicked', async () => {
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'John' },
    });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    expect(screen.getByTestId('search-result-u1')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('search-result-u1'));
    expect(screen.getByTestId('selected-user-chip')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('clear-selected-user'));
    expect(screen.queryByTestId('selected-user-chip')).not.toBeInTheDocument();
    expect(screen.getByTestId('user-search-input')).toBeInTheDocument();
  });

  it('should call onSendByUserId when submitting with selected user', async () => {
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'John' },
    });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    expect(screen.getByTestId('search-result-u1')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('search-result-u1'));

    fireEvent.change(screen.getByTestId('invitation-message-input'), {
      target: { value: 'Hello!' },
    });

    const form = screen.getByTestId('selected-user-chip').closest('form');
    fireEvent.submit(form);

    expect(onSendByUserId).toHaveBeenCalledWith('u1', 'Hello!');
  });

  it('should show error when submitting search tab without selecting user', () => {
    renderModal();

    // Submit the search form without selecting a user
    const submitBtn = screen.getByTestId('send-invitation-button');
    // The button should be disabled because no user is selected
    expect(submitBtn).toBeDisabled();
  });

  it('should disable inputs when processing', () => {
    renderModal({ isProcessing: true });

    // On search tab
    expect(screen.getByTestId('user-search-input')).toBeDisabled();
    expect(screen.getByTestId('invitation-message-input')).toBeDisabled();
    expect(screen.getByTestId('send-invitation-button')).toBeDisabled();
  });

  it('should show character count for message', () => {
    renderModal();
    expect(screen.getByText('0/500')).toBeInTheDocument();

    fireEvent.change(screen.getByTestId('invitation-message-input'), {
      target: { value: 'Hello' },
    });
    expect(screen.getByText('5/500')).toBeInTheDocument();
  });

  it('should call onClose when close button is clicked', () => {
    renderModal();
    const closeButtons = screen.getAllByRole('button');
    // First button is the X close button
    fireEvent.click(closeButtons[0]);
    expect(onClose).toHaveBeenCalled();
  });

  // --- Keyboard navigation tests ---

  it('should highlight next result on ArrowDown', async () => {
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
      {
        id: 'u2',
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'jane@test.com',
        countryCode: 'US',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    const input = screen.getByTestId('user-search-input');
    fireEvent.change(input, { target: { value: 'Jo' } });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    expect(screen.getByTestId('search-results-dropdown')).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(
      screen.getByTestId('search-result-u1').getAttribute('aria-selected'),
    ).toBe('true');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(
      screen.getByTestId('search-result-u2').getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('should wrap around on ArrowDown past last result', async () => {
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    const input = screen.getByTestId('user-search-input');
    fireEvent.change(input, { target: { value: 'Jo' } });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    // Should wrap back to first
    expect(
      screen.getByTestId('search-result-u1').getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('should select highlighted result on Enter', async () => {
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    const input = screen.getByTestId('user-search-input');
    fireEvent.change(input, { target: { value: 'Jo' } });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(screen.getByTestId('selected-user-chip')).toBeInTheDocument();
  });

  it('should close dropdown on Escape', async () => {
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    const input = screen.getByTestId('user-search-input');
    fireEvent.change(input, { target: { value: 'Jo' } });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    expect(screen.getByTestId('search-results-dropdown')).toBeInTheDocument();

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(
      screen.queryByTestId('search-results-dropdown'),
    ).not.toBeInTheDocument();
  });

  it('should highlight result on mouse enter', async () => {
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
      {
        id: 'u2',
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'jane@test.com',
        countryCode: 'US',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    fireEvent.mouseEnter(screen.getByTestId('search-result-u2'));
    expect(
      screen.getByTestId('search-result-u2').getAttribute('aria-selected'),
    ).toBe('true');
    expect(
      screen.getByTestId('search-result-u1').getAttribute('aria-selected'),
    ).toBe('false');
  });

  it('should stop intercepting keys after switching to the email tab', async () => {
    // El desplegable desaparece de la pantalla al cambiar de pestana, pero su
    // estado sobrevivia y el listener es de `document`: en la pestana de
    // correo se tragaba el Enter, asi que el formulario no se enviaba.
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    fireEvent.click(screen.getByTestId('tab-by-email'));

    act(() => {
      fireEvent.keyDown(document, { key: 'ArrowDown' });
      fireEvent.keyDown(document, { key: 'Enter' });
    });

    // El chip vive en el marcado de la otra pestana, asi que hay que volver
    // para ver el efecto: si el listener siguiera vivo, el Enter habria
    // seleccionado a John a espaldas del usuario.
    fireEvent.click(screen.getByTestId('tab-search-user'));

    expect(screen.queryByTestId('selected-user-chip')).not.toBeInTheDocument();
  });

  it('says so when the search fails, instead of going quiet', async () => {
    onSearchUsers.mockRejectedValue(new Error('API caida'));

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    expect(screen.getByTestId('search-error')).toBeInTheDocument();
    // Y no lo hace pasar por «no hay nadie», que es otra cosa
    expect(screen.queryByTestId('no-users-found')).not.toBeInTheDocument();
  });

  it('brings the results back when returning to the search tab', async () => {
    // El campo conservaba el texto pero el desplegable no volvia: el efecto del
    // debounce solo se relanza si cambia la busqueda, asi que no habia forma de
    // recuperar los resultados sin editar lo escrito.
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    fireEvent.click(screen.getByTestId('tab-by-email'));
    fireEvent.click(screen.getByTestId('tab-search-user'));

    expect(screen.getByTestId('search-results-dropdown')).toBeInTheDocument();
    expect(screen.getByTestId('user-search-input')).toHaveValue('Jo');
  });

  it('does not open the dropdown when the results land on the email tab', async () => {
    // Los resultados que llegan tarde reabrian el desplegable estando ya en la
    // otra pestana: volvia a comerse el Enter del formulario y encima dejaba a
    // un usuario seleccionado sin que nadie lo eligiera.
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });
    fireEvent.click(screen.getByTestId('tab-by-email'));

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    act(() => {
      fireEvent.keyDown(document, { key: 'ArrowDown' });
      fireEvent.keyDown(document, { key: 'Enter' });
    });

    fireEvent.click(screen.getByTestId('tab-search-user'));
    expect(screen.queryByTestId('selected-user-chip')).not.toBeInTheDocument();
  });

  it('shows the results found while away when returning to the search tab', async () => {
    // Cambiar de pestana con la peticion en vuelo dejaba el desplegable
    // cerrado sin que el usuario lo hubiera cerrado, y al volver no habia forma
    // de ver los resultados sin editar lo escrito.
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });
    fireEvent.click(screen.getByTestId('tab-by-email'));

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    fireEvent.click(screen.getByTestId('tab-search-user'));

    expect(screen.getByTestId('search-results-dropdown')).toBeInTheDocument();
  });

  it('does not resurrect results that no longer match what is typed', async () => {
    // Busca «Jo», cambia a «zzz» y se va a la otra pestana con la peticion en
    // vuelo: al volver, reabrir la lista de «Jo» le ofreceria a John para una
    // busqueda en la que nunca aparecio.
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'zzz' },
    });
    fireEvent.click(screen.getByTestId('tab-by-email'));
    fireEvent.click(screen.getByTestId('tab-search-user'));

    expect(screen.queryByTestId('search-result-u1')).not.toBeInTheDocument();
  });

  // Revision del 20 oct: la lista va en el flujo; cerrarla en el `mousedown`
  // subia el pie antes del `click` y el clic caia en otro boton
  it('M1c: pulsar Cancelar con la lista abierta cierra el modal', async () => {
    onSearchUsers.mockResolvedValue([
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ]);
    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });
    const cancelar = screen.getByRole('button', { name: 'cancel' });

    fireEvent.mouseDown(cancelar);
    expect(screen.getByTestId('search-results-dropdown')).toBeInTheDocument();
    fireEvent.click(cancelar);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Revisión del 23 nov: tocar fuera cierra el modal, pero con la lista
  // abierta ese toque es de la lista, como su Escape
  it('M1e: con la lista abierta, tocar fuera cierra solo la lista; el siguiente toque, el modal', async () => {
    onSearchUsers.mockResolvedValue([
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ]);
    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });
    expect(screen.getByTestId('search-results-dropdown')).toBeInTheDocument();
    const tocarFuera = () => {
      const fondo = screen.getByRole('dialog');
      fireEvent.mouseDown(fondo);
      fireEvent.mouseUp(fondo);
      fireEvent.click(fondo);
    };
    tocarFuera();
    expect(
      screen.queryByTestId('search-results-dropdown'),
    ).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    tocarFuera();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('M1d: un clic fuera de la lista la sigue cerrando, y elegir sigue eligiendo', async () => {
    onSearchUsers.mockResolvedValue([
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ]);
    renderModal();
    const input = screen.getByTestId('user-search-input');
    fireEvent.change(input, { target: { value: 'Jo' } });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    fireEvent.click(screen.getByTestId('invitation-message-input'));
    expect(
      screen.queryByTestId('search-results-dropdown'),
    ).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: 'Joh' } });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });
    fireEvent.click(screen.getByTestId('search-result-u1'));
    expect(
      screen.queryByTestId('search-results-dropdown'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('selected-user-chip')).toBeInTheDocument();
  });

  it('M1e: el cierre por clic fuera va antes que el clic del destino', async () => {
    // En captura: si fuera despues, cerraria la lista que el destino acaba de
    // devolver. jsdom no vacia el render entre manejadores como el navegador,
    // asi que se mira con la pestana ya montada: pulsar la de busqueda
    // estando en ella devuelve la lista y nada la vuelve a cerrar detras
    onSearchUsers.mockResolvedValue([
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ]);
    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    fireEvent.click(screen.getByTestId('invitation-message-input'));
    fireEvent.click(screen.getByTestId('tab-search-user'));

    expect(screen.getByTestId('search-results-dropdown')).toBeInTheDocument();
  });

  it('restores the dropdown even when the tab was clicked with a real mousedown', async () => {
    // El `mousedown` de la propia pestana llega antes que su `click`, asi que
    // cualquier intento de recordar «lo cerro el usuario» lo marcaba como
    // cerrado y la restauracion no ocurria nunca fuera de los tests.
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    fireEvent.mouseDown(screen.getByTestId('tab-by-email'));
    fireEvent.mouseUp(screen.getByTestId('tab-by-email'));
    fireEvent.click(screen.getByTestId('tab-by-email'));
    fireEvent.mouseDown(screen.getByTestId('tab-search-user'));
    fireEvent.mouseUp(screen.getByTestId('tab-search-user'));
    fireEvent.click(screen.getByTestId('tab-search-user'));

    expect(screen.getByTestId('search-results-dropdown')).toBeInTheDocument();
  });

  it('respects a dropdown the user dismissed, even across a tab round trip', async () => {
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    fireEvent.mouseDown(screen.getByTestId('tab-by-email'));
    fireEvent.mouseUp(screen.getByTestId('tab-by-email'));
    fireEvent.click(screen.getByTestId('tab-by-email'));
    fireEvent.mouseDown(screen.getByTestId('tab-search-user'));
    fireEvent.mouseUp(screen.getByTestId('tab-search-user'));
    fireEvent.click(screen.getByTestId('tab-search-user'));

    expect(
      screen.queryByTestId('search-results-dropdown'),
    ).not.toBeInTheDocument();
  });

  it('stops pointing at an option that is no longer there when the field is emptied', async () => {
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    const input = screen.getByTestId('user-search-input');
    fireEvent.change(input, { target: { value: 'Jo' } });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    act(() => {
      fireEvent.keyDown(document, { key: 'ArrowDown' });
    });
    expect(input.getAttribute('aria-activedescendant')).toBeTruthy();

    fireEvent.change(input, { target: { value: '' } });
    expect(input.getAttribute('aria-activedescendant')).toBeFalsy();
  });

  it('restores the dropdown after clicking into the message box and back', async () => {
    // Pinchar en el mensaje cierra el desplegable pero no es descartarlo: es
    // seguir usando el formulario. Contarlo como descarte dejaba la
    // restauracion inservible en el camino mas normal.
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    fireEvent.click(screen.getByTestId('invitation-message-input'));
    fireEvent.click(screen.getByTestId('tab-by-email'));
    fireEvent.click(screen.getByTestId('tab-search-user'));

    expect(screen.getByTestId('search-results-dropdown')).toBeInTheDocument();
  });

  it('closes the dropdown with Escape even when focus moved to the message box', async () => {
    // Se llega tabulando, sin ningun clic que lo cierre: si la guarda de foco
    // va por delante, Escape deja de funcionar y no queda forma de cerrarlo.
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    screen.getByTestId('invitation-message-input').focus();
    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });

    expect(
      screen.queryByTestId('search-results-dropdown'),
    ).not.toBeInTheDocument();
  });

  it('still drives the dropdown from the keyboard while typing in the search box', async () => {
    // La otra cara de la guarda de foco, que ningun test tocaba: si se perdiera
    // el `ref` del buscador, la guarda se tragaria las flechas y el Enter y la
    // navegacion con teclado moriria en el navegador con la suite en verde.
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    const input = screen.getByTestId('user-search-input');
    fireEvent.change(input, { target: { value: 'Jo' } });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    input.focus();
    act(() => {
      fireEvent.keyDown(document, { key: 'ArrowDown' });
      fireEvent.keyDown(document, { key: 'Enter' });
    });

    expect(screen.getByTestId('selected-user-chip')).toHaveTextContent(
      'John Doe',
    );
  });

  it('leaves the keyboard alone while the user writes the personal message', async () => {
    // El listener es de `document`: con el desplegable abierto se comia las
    // flechas y el Enter de quien estaba escribiendo el mensaje, y el Enter
    // llegaba a seleccionar a alguien por su cuenta.
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    screen.getByTestId('invitation-message-input').focus();

    act(() => {
      fireEvent.keyDown(document, { key: 'ArrowDown' });
      fireEvent.keyDown(document, { key: 'Enter' });
    });

    expect(screen.queryByTestId('selected-user-chip')).not.toBeInTheDocument();
  });

  it('holds a failure that lands on the other tab, and raises it on return', async () => {
    // Ni saltarselo en la cara al usuario en la pestana de correo, ni perderlo:
    // sin guardarlo, al volver quedaba el campo escrito y ni lista, ni aviso de
    // «no hay nadie», ni error. Justo el silencio que este cambio quita.
    onSearchUsers.mockRejectedValue(new Error('API caida'));

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });
    fireEvent.click(screen.getByTestId('tab-by-email'));

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    expect(screen.queryByTestId('search-error')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('tab-search-user'));
    expect(screen.getByTestId('search-error')).toBeInTheDocument();
  });

  it('forgets an old dismissal once a new search opens the dropdown', async () => {
    // Guardar el descarte por texto y no limpiarlo dejaba esa cadena envenenada
    // para siempre: quien pulso Escape una vez sobre «Jo» no recuperaba ningun
    // «Jo» futuro al volver de la otra pestana.
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });

    // Se vacia y se vuelve a escribir lo mismo: es una busqueda nueva
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: '' },
    });
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    fireEvent.click(screen.getByTestId('tab-by-email'));
    fireEvent.click(screen.getByTestId('tab-search-user'));

    expect(screen.getByTestId('search-results-dropdown')).toBeInTheDocument();
  });

  it('does not let a late response land on an already-emptied field', async () => {
    // La rama de menos de dos caracteres no invalidaba la peticion en vuelo.
    let resolver;
    onSearchUsers.mockImplementation(
      () =>
        new Promise((res) => {
          resolver = res;
        }),
    );

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: '' },
    });

    await act(async () => {
      resolver([
        {
          id: 'u1',
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@test.com',
          countryCode: 'ES',
        },
      ]);
      await Promise.resolve();
    });

    expect(
      screen.queryByTestId('search-results-dropdown'),
    ).not.toBeInTheDocument();
  });

  it('brings back the no-results notice too, not just the list', async () => {
    // Con cero resultados el desplegable no se reabria y el aviso depende de
    // el: se volvia a un campo con texto y ni lista ni explicacion.
    onSearchUsers.mockResolvedValue([]);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'zzz' },
    });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    fireEvent.click(screen.getByTestId('tab-by-email'));
    fireEvent.click(screen.getByTestId('tab-search-user'));

    expect(screen.getByTestId('no-users-found')).toBeInTheDocument();
  });

  it('should dismiss the no-results notice with Escape', async () => {
    // Una busqueda sin resultados deja el desplegable abierto con el aviso,
    // pero la guarda del manejador pedia lista con elementos y salia antes de
    // llegar al Escape: el aviso no habia manera de quitarlo con el teclado.
    onSearchUsers.mockResolvedValue([]);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'zzz' },
    });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    expect(screen.getByTestId('no-users-found')).toBeInTheDocument();

    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });

    expect(screen.queryByTestId('no-users-found')).not.toBeInTheDocument();
  });

  it('should select the highlighted result even if Enter arrives before React re-renders', async () => {
    // Las dos teclas en el MISMO acto: React no llega a pintar entre una y
    // otra, que es lo que pasa cuando alguien teclea rapido. Con el indice
    // copiado a la ref despues del render, el `Enter` leia todavia -1 y no
    // seleccionaba a nadie. Mismo fallo que FE #440 en AddFriendModal.
    const mockResults = [
      {
        id: 'u1',
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@test.com',
        countryCode: 'ES',
      },
      {
        id: 'u2',
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'jane@test.com',
        countryCode: 'US',
      },
    ];
    onSearchUsers.mockResolvedValue(mockResults);

    renderModal();
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    act(() => {
      fireEvent.keyDown(document, { key: 'ArrowDown' });
      fireEvent.keyDown(document, { key: 'Enter' });
    });

    // El chip a secas no basta: con dos resultados sembrados, pasaria aunque
    // el Enter hubiera cogido a Jane. Lo que se prueba es que cogio al que
    // resalto el ArrowDown.
    expect(screen.getByTestId('selected-user-chip')).toHaveTextContent(
      'John Doe',
    );
  });

  describe('T3-7 · elegir o quitar con una búsqueda en vuelo', () => {
    const JOHN = {
      id: 'u1',
      firstName: 'John',
      lastName: 'Doe',
      email: 'john@test.com',
      countryCode: 'ES',
    };
    const JOHNNY = {
      id: 'u9',
      firstName: 'Johnny',
      lastName: 'Late',
      email: 'late@test.com',
      countryCode: 'ES',
    };
    let responderTarde;

    // Con «Jo» ya encontrado, se sigue tecleando: la de «Joh» sale y no vuelve
    const conBusquedaEnVuelo = async () => {
      onSearchUsers.mockImplementation((q) =>
        q === 'Jo'
          ? Promise.resolve([JOHN])
          : new Promise((r) => {
              responderTarde = r;
            }),
      );
      renderModal();
      fireEvent.change(screen.getByTestId('user-search-input'), {
        target: { value: 'Jo' },
      });
      await act(async () => {
        vi.advanceTimersByTime(350);
      });
      fireEvent.change(screen.getByTestId('user-search-input'), {
        target: { value: 'Joh' },
      });
      await act(async () => {
        vi.advanceTimersByTime(350);
      });
      expect(onSearchUsers).toHaveBeenCalledWith('Joh');
      expect(document.querySelector('.animate-spin')).not.toBeNull();
    };

    const llegaLaTardia = async () => {
      await act(async () => {
        responderTarde([JOHNNY]);
        await Promise.resolve();
        await Promise.resolve();
      });
    };

    it.each([
      [
        'con un clic',
        () => fireEvent.click(screen.getByTestId('search-result-u1')),
      ],
      [
        'con Enter',
        () => {
          fireEvent.keyDown(document, { key: 'ArrowDown' });
          fireEvent.keyDown(document, { key: 'Enter' });
        },
      ],
    ])(
      'elegir %s y quitarlo: sin lista ni espera, y la respuesta tardía no abre nada',
      async (_, elegir) => {
        await conBusquedaEnVuelo();

        elegir();
        expect(screen.getByTestId('selected-user-chip')).toHaveTextContent(
          'John Doe',
        );
        fireEvent.click(screen.getByTestId('clear-selected-user'));

        expect(screen.getByTestId('user-search-input')).toHaveValue('');
        expect(
          screen.queryByTestId('search-results-dropdown'),
        ).not.toBeInTheDocument();
        expect(document.querySelector('.animate-spin')).toBeNull();
        await llegaLaTardia();
        expect(
          screen.queryByTestId('search-results-dropdown'),
        ).not.toBeInTheDocument();
        expect(
          screen.queryByTestId('search-result-u9'),
        ).not.toBeInTheDocument();
        expect(document.querySelector('.animate-spin')).toBeNull();
      },
    );

    it('elegido, la respuesta tardía no cambia al elegido', async () => {
      await conBusquedaEnVuelo();
      fireEvent.click(screen.getByTestId('search-result-u1'));

      await llegaLaTardia();

      expect(screen.getByTestId('selected-user-chip')).toHaveTextContent(
        'John Doe',
      );
    });

    it.each([
      [
        'con un clic',
        () => fireEvent.click(screen.getByTestId('search-result-u1')),
      ],
      [
        'con Enter',
        () => {
          fireEvent.keyDown(document, { key: 'ArrowDown' });
          fireEvent.keyDown(document, { key: 'Enter' });
        },
      ],
    ])(
      'elegido %s, la tardía no deja una lista oculta que el teclado elija',
      async (_, elegir) => {
        await conBusquedaEnVuelo();
        elegir();

        await llegaLaTardia();
        fireEvent.keyDown(document, { key: 'ArrowDown' });
        fireEvent.keyDown(document, { key: 'Enter' });

        expect(screen.getByTestId('selected-user-chip')).toHaveTextContent(
          'John Doe',
        );
      },
    );
  });

  it('T3-8: si onSearchUsers cambia antes de que salte el temporizador, busca con el último', async () => {
    const viejo = vi.fn().mockResolvedValue([]);
    const nuevo = vi.fn().mockResolvedValue([]);
    const { rerender } = renderModal({ onSearchUsers: viejo });
    fireEvent.change(screen.getByTestId('user-search-input'), {
      target: { value: 'Jo' },
    });

    rerender(
      <SendInvitationModal
        isOpen={true}
        onClose={onClose}
        onSend={onSend}
        onSendByUserId={onSendByUserId}
        onSearchUsers={nuevo}
        isProcessing={false}
        t={mockT}
      />,
    );
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    expect(viejo).not.toHaveBeenCalled();
    expect(nuevo).toHaveBeenCalledWith('Jo');
  });

  describe('pestaña de amigos (FE #409)', () => {
    // Invitar obligaba a recordar y teclear algo de alguien que ya está en tu
    // lista de amigos: o el nombre, para esperar a una búsqueda, o el correo.
    // La partida rápida ya lo resolvió con una pestaña de amigos que solo hay
    // que tocar, y es la misma gente a la que se invita a una competición.
    const amigos = [
      { otherUserId: 'u-1', otherUserName: 'Ana Pérez' },
      { otherUserId: 'u-2', otherUserName: 'Luis Gómez' },
    ];

    it('1: se abre por la pestaña de amigos', () => {
      renderModalCrudo({ friends: amigos });

      expect(screen.getByText('Ana Pérez')).toBeInTheDocument();
      expect(screen.getByText('Luis Gómez')).toBeInTheDocument();
    });

    it('2: los amigos salen sin buscar ni escribir nada', () => {
      renderModalCrudo({ friends: amigos });

      // Sin teclear, sin esperar a un debounce, sin llamar al backend
      expect(onSearchUsers).not.toHaveBeenCalled();
    });

    it('3: pulsar en un amigo lo invita por su id', () => {
      renderModalCrudo({ friends: amigos });

      fireEvent.click(screen.getByTestId('invite-friend-u-1'));

      expect(onSendByUserId).toHaveBeenCalledWith('u-1', null);
    });

    it('4: quien ya está invitado SALE, y se dice que ya lo está', () => {
      // Esconderlo es peor: al no encontrar a alguien que sabes que está en tu
      // lista, lo que parece es que la aplicación falla
      renderModalCrudo({ friends: amigos, idsInvitados: ['u-1'] });

      expect(screen.getByText('Ana Pérez')).toBeInTheDocument();
      expect(screen.getByText('send.alreadyInvited')).toBeInTheDocument();
      expect(screen.getByTestId('invite-friend-u-1')).toBeDisabled();
    });

    it('4b: y quien ya está dentro, con su propio aviso', () => {
      // Invitado y apuntado no son lo mismo: uno está pendiente de contestar
      renderModalCrudo({ friends: amigos, idsInscritos: ['u-2'] });

      expect(screen.getByText('Luis Gómez')).toBeInTheDocument();
      expect(screen.getByText('send.alreadyEnrolled')).toBeInTheDocument();
      expect(screen.getByTestId('invite-friend-u-2')).toBeDisabled();
    });

    it('4c: pulsar en uno que ya está no invita', () => {
      renderModalCrudo({ friends: amigos, idsInscritos: ['u-1'] });

      fireEvent.click(screen.getByTestId('invite-friend-u-1'));

      expect(onSendByUserId).not.toHaveBeenCalled();
    });

    it('5: sin amigos, se explica y se ofrece buscar', () => {
      renderModalCrudo({ friends: [] });

      expect(screen.getByTestId('friends-empty')).toBeInTheDocument();
    });

    it('6: con todos dentro NO se ve el vacío: se ven ellos y por qué', () => {
      renderModalCrudo({ friends: amigos, idsInscritos: ['u-1', 'u-2'] });

      expect(screen.queryByTestId('friends-empty')).not.toBeInTheDocument();
      expect(screen.getAllByText('send.alreadyEnrolled')).toHaveLength(2);
    });

    it('6b: mientras cargan, NO se dice que no tienes amigos', () => {
      // Se abría con la lista vacía y parpadeaba «no tienes amigos» a quien sí
      // los tiene, en cada apertura
      renderModalCrudo({ friends: [], cargandoAmigos: true });

      expect(screen.getByTestId('friends-loading')).toBeInTheDocument();
      expect(screen.queryByTestId('friends-empty')).not.toBeInTheDocument();
    });

    it('6c: si falla la red, se dice que falló, no que no tienes amigos', () => {
      // Vaciar la lista en el catch es afirmar lo que no se ha podido preguntar
      renderModalCrudo({ friends: [], falloAlCargarAmigos: true });

      expect(screen.getByTestId('friends-error')).toBeInTheDocument();
      expect(screen.queryByTestId('friends-empty')).not.toBeInTheDocument();
    });

    it('6d: el mensaje escrito en otra pestaña no se cuela en la invitación', () => {
      // El campo del mensaje vive en las pestañas de búsqueda y correo, y desde
      // amigos no se ve. Conservarlo enviaría un texto que el organizador no
      // tiene delante; por eso se limpia al cambiar de pestaña
      renderModalCrudo({ friends: amigos });

      fireEvent.click(screen.getByTestId('tab-by-email'));
      const mensaje = document.querySelector('textarea');
      fireEvent.change(mensaje, {
        target: { value: 'Te espero en el hoyo 1' },
      });

      fireEvent.click(screen.getByTestId('tab-friends'));
      fireEvent.click(screen.getByTestId('invite-friend-u-1'));

      expect(onSendByUserId).toHaveBeenCalledWith('u-1', null);
    });

    it('7: las otras dos pestañas siguen ahí', () => {
      renderModalCrudo({ friends: amigos });

      expect(screen.getByTestId('tab-search-user')).toBeInTheDocument();
      expect(screen.getByTestId('tab-by-email')).toBeInTheDocument();
    });
  });

  describe('lo que la revisión de la PR #657 encontró', () => {
    it('avisa aparte cuando lo que no se ha podido comprobar es la situación de cada uno', () => {
      renderModalCrudo({
        friends: [{ otherUserId: 'u-1', otherUserName: 'Amigo' }],
        falloAlComprobarSituacion: true,
      });

      expect(
        screen.getByTestId('friends-eligibility-error'),
      ).toBeInTheDocument();
      // La lista no se enseña: ofrecer invitar sin saber quién está ya dentro
      // es ofrecer lo que el servidor va a rechazar
      expect(screen.queryByTestId('invite-friend-u-1')).not.toBeInTheDocument();
    });

    it('las pestañas se anuncian como pestañas', () => {
      renderModalCrudo();

      expect(screen.getByTestId('invitation-tabs')).toHaveAttribute(
        'role',
        'tablist',
      );
      const amigos = screen.getByTestId('tab-friends');
      const buscar = screen.getByTestId('tab-search-user');
      expect(amigos).toHaveAttribute('role', 'tab');
      expect(amigos).toHaveAttribute('aria-selected', 'true');
      expect(buscar).toHaveAttribute('aria-selected', 'false');
    });

    it('cada panel dice de qué pestaña es', () => {
      renderModalCrudo();

      const amigos = screen.getByTestId('tab-friends');
      const panel = screen.getByRole('tabpanel');
      expect(amigos).toHaveAttribute('aria-controls', panel.id);
      expect(panel).toHaveAttribute('aria-labelledby', amigos.id);
      // Los paneles del modal tienen botones o campos: no son una parada más
      expect(panel).not.toHaveAttribute('tabindex');
    });

    it('FE #658: la barra tiene nombre y se maneja con el teclado, que cambia de panel como un clic', () => {
      renderModalCrudo();

      const barra = screen.getByRole('tablist', { name: 'send.tabsLabel' });
      const [amigos, buscar, correo] = within(barra).getAllByRole('tab');
      expect(amigos).toHaveAttribute('tabindex', '0');
      expect(buscar).toHaveAttribute('tabindex', '-1');

      fireEvent.keyDown(amigos, { key: 'ArrowRight' });
      expect(buscar).toHaveAttribute('aria-selected', 'true');
      expect(buscar).toHaveFocus();
      expect(
        screen.getByRole('tabpanel', { name: 'send.tabSearchUser' }).tagName,
      ).toBe('FORM');

      fireEvent.keyDown(buscar, { key: 'End' });
      expect(correo).toHaveAttribute('aria-selected', 'true');
      expect(
        within(
          screen.getByRole('tabpanel', { name: 'send.tabByEmail' }),
        ).getByLabelText('send.emailLabel'),
      ).toBeInTheDocument();

      fireEvent.keyDown(correo, { key: 'ArrowRight' });
      expect(amigos).toHaveAttribute('aria-selected', 'true');
      expect(
        screen.getByRole('tabpanel', { name: 'send.tabFriends' }),
      ).toBeInTheDocument();
    });

    it('FE #658: cambiar de pestaña con el teclado también borra el mensaje personal', () => {
      renderModal();
      fireEvent.change(
        screen.getByPlaceholderText('send.personalMessagePlaceholder'),
        { target: { value: 'hola' } },
      );

      fireEvent.keyDown(screen.getByTestId('tab-search-user'), {
        key: 'ArrowRight',
      });

      expect(
        screen.getByPlaceholderText('send.personalMessagePlaceholder'),
      ).toHaveValue('');
    });
  });

  // QA del 20 oct: gemelo de AddFriendModal. La lista flotaba (`absolute`) y
  // asomaba por debajo de la caja. jsdom no mide: se vigila el contrato de clases
  describe('la lista de resultados cabe en el modal', () => {
    const abrirLista = async () => {
      onSearchUsers.mockResolvedValue([
        {
          id: 'u1',
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@test.com',
          countryCode: 'ES',
        },
      ]);
      renderModal();
      fireEvent.change(screen.getByTestId('user-search-input'), {
        target: { value: 'Jo' },
      });
      await act(async () => {
        vi.advanceTimersByTime(350);
      });
    };

    it('A2: va dentro de la caja y ocupa su sitio, sin flotar sobre el borde', async () => {
      await abrirLista();

      const lista = screen.getByTestId('search-results-dropdown');
      expect(screen.getByTestId('caja-enviar-invitacion')).toContainElement(
        lista,
      );
      expect(lista).not.toHaveClass('absolute');
    });

    it('A2b: con muchos resultados la lista se desplaza dentro, con su alto maximo', async () => {
      await abrirLista();

      expect(screen.getByTestId('search-results-dropdown')).toHaveClass(
        'max-h-48',
        'overflow-y-auto',
      );
    });

    it('A2c: la caja nunca pasa del alto de la pantalla: se desplaza por dentro', () => {
      renderModal();

      expect(screen.getByTestId('caja-enviar-invitacion')).toHaveClass(
        'max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))]',
        'overflow-y-auto',
      );
    });
  });

  // Revisión de la PR de los modales (4 oct 2026): con el modal sobre
  // ModalShell, el Escape que cerraba la lista de resultados cerraba también
  // el modal entero, y se perdía la búsqueda y el mensaje
  describe('Escape con la lista de resultados abierta', () => {
    const abrirLista = async () => {
      onSearchUsers.mockResolvedValue([
        {
          id: 'u1',
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@test.com',
          countryCode: 'ES',
        },
      ]);
      renderModal();
      fireEvent.change(screen.getByTestId('user-search-input'), {
        target: { value: 'Jo' },
      });
      await act(async () => {
        vi.advanceTimersByTime(350);
      });
      expect(screen.getByTestId('search-results-dropdown')).toBeInTheDocument();
    };

    it('E1: el primer Escape cierra la lista y no el modal', async () => {
      await abrirLista();

      fireEvent.keyDown(document, { key: 'Escape' });

      expect(screen.queryByTestId('search-results-dropdown')).toBeNull();
      expect(onClose).not.toHaveBeenCalled();
      expect(screen.getByTestId('user-search-input')).toHaveValue('Jo');
    });

    it('E2: el siguiente, ya sin lista, cierra el modal', async () => {
      await abrirLista();

      fireEvent.keyDown(document, { key: 'Escape' });
      fireEvent.keyDown(document, { key: 'Escape' });

      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  // QA del 26 oct (FE #938): en la búsqueda salían como cualquier otro, y elegir
  // a quien ya está dentro acababa en el rechazo del servidor. Como en amigos:
  // salen, marcados y sin poder elegirlos
  describe('B · resultados de la búsqueda ya inscritos o invitados', () => {
    const resultados = [
      { id: 'dentro', firstName: 'Ana', lastName: 'Dentro' },
      { id: 'invitada', firstName: 'Bea', lastName: 'Invitada' },
      { id: 'libre', firstName: 'Carla', lastName: 'Libre' },
    ];

    let rerenderConInvitados;
    const buscar = async () => {
      onSearchUsers.mockResolvedValue(resultados);
      const { rerender } = renderModal({
        idsInscritos: ['dentro'],
        idsInvitados: ['invitada'],
      });
      rerenderConInvitados = (idsInvitados) =>
        rerender(
          <SendInvitationModal
            isOpen={true}
            onClose={onClose}
            onSend={onSend}
            onSendByUserId={onSendByUserId}
            onSearchUsers={onSearchUsers}
            isProcessing={false}
            t={mockT}
            idsInscritos={['dentro']}
            idsInvitados={idsInvitados}
          />,
        );
      const input = screen.getByTestId('user-search-input');
      fireEvent.change(input, { target: { value: 'a' + 'a' } });
      await act(async () => {
        vi.advanceTimersByTime(350);
      });
      return input;
    };

    it('B1: el inscrito sale marcado y no se puede elegir', async () => {
      await buscar();
      const fila = screen.getByTestId('search-result-dentro');

      expect(
        within(fila).getByText('send.alreadyEnrolled'),
      ).toBeInTheDocument();
      expect(fila).toBeDisabled();
      fireEvent.click(fila);
      expect(
        screen.queryByTestId('selected-user-chip'),
      ).not.toBeInTheDocument();
    });

    it('B2: el invitado sale marcado y no se puede elegir', async () => {
      await buscar();
      const fila = screen.getByTestId('search-result-invitada');

      expect(within(fila).getByText('send.alreadyInvited')).toBeInTheDocument();
      expect(fila).toBeDisabled();
      expect(
        within(fila).queryByText('send.alreadyEnrolled'),
      ).not.toBeInTheDocument();
    });

    it('B3: si el resaltado pasa a estar invitado con la lista abierta, Enter no lo elige', async () => {
      const input = await buscar();
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      expect(screen.getByTestId('search-result-libre')).toHaveAttribute(
        'aria-selected',
        'true',
      );

      rerenderConInvitados(['invitada', 'libre']);
      fireEvent.keyDown(input, { key: 'Enter' });

      expect(
        screen.queryByTestId('selected-user-chip'),
      ).not.toBeInTheDocument();
    });

    // CodeRabbit: las flechas pasaban por los marcados uno a uno
    it('B3c: las flechas se saltan a los marcados', async () => {
      const input = await buscar();

      fireEvent.keyDown(input, { key: 'ArrowDown' });
      expect(screen.getByTestId('search-result-libre')).toHaveAttribute(
        'aria-selected',
        'true',
      );
      // Y al dar la vuelta, otra vez al único que se puede
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      expect(screen.getByTestId('search-result-libre')).toHaveAttribute(
        'aria-selected',
        'true',
      );
      fireEvent.keyDown(input, { key: 'ArrowUp' });
      expect(screen.getByTestId('search-result-libre')).toHaveAttribute(
        'aria-selected',
        'true',
      );
    });

    it('B3d: si no se puede ninguno, las flechas no resaltan nada', async () => {
      onSearchUsers.mockResolvedValue(resultados.slice(0, 2));
      renderModal({ idsInscritos: ['dentro'], idsInvitados: ['invitada'] });
      const input = screen.getByTestId('user-search-input');
      fireEvent.change(input, { target: { value: 'aa' } });
      await act(async () => {
        vi.advanceTimersByTime(350);
      });

      fireEvent.keyDown(input, { key: 'ArrowDown' });

      expect(screen.getByTestId('search-result-dentro')).toHaveAttribute(
        'aria-selected',
        'false',
      );
      expect(screen.getByTestId('search-result-invitada')).toHaveAttribute(
        'aria-selected',
        'false',
      );
    });

    it('B3e: sin nadie marcado, la flecha arriba empieza por el último', async () => {
      onSearchUsers.mockResolvedValue(resultados);
      renderModal();
      const input = screen.getByTestId('user-search-input');
      fireEvent.change(input, { target: { value: 'aa' } });
      await act(async () => {
        vi.advanceTimersByTime(350);
      });

      fireEvent.keyDown(input, { key: 'ArrowUp' });

      expect(screen.getByTestId('search-result-libre')).toHaveAttribute(
        'aria-selected',
        'true',
      );
    });

    // CodeRabbit: mientras no se sabe quién está ya dentro, o si no se pudo
    // saber, nadie se puede elegir (como en la pestaña de amigos)
    it.each([
      ['cargando', { cargandoAmigos: true }],
      ['sin poder comprobarlo', { falloAlComprobarSituacion: true }],
    ])('B5: %s, ningún resultado se puede elegir', async (_caso, props) => {
      onSearchUsers.mockResolvedValue(resultados);
      renderModal(props);
      fireEvent.change(screen.getByTestId('user-search-input'), {
        target: { value: 'aa' },
      });
      await act(async () => {
        vi.advanceTimersByTime(350);
      });

      expect(screen.getByTestId('search-result-libre')).toBeDisabled();
    });

    it('B4: quien está libre se sigue eligiendo, con el ratón y con el teclado', async () => {
      const input = await buscar();
      const libre = screen.getByTestId('search-result-libre');
      expect(libre).toBeEnabled();
      expect(
        within(libre).queryByText(/send\.already/),
      ).not.toBeInTheDocument();

      fireEvent.keyDown(input, { key: 'ArrowUp' });
      fireEvent.keyDown(input, { key: 'Enter' });

      expect(screen.getByTestId('selected-user-chip')).toHaveTextContent(
        'Carla',
      );
    });
  });
});
