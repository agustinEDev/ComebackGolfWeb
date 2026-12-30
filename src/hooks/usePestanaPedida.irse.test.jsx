import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  Link,
  RouterProvider,
  createMemoryRouter,
  useLocation,
  useNavigate,
} from 'react-router';
import { usePestanaPedida } from './usePestanaPedida';

// Con el enrutador de verdad: dejar pedida una pestaña JUSTO al irse (lo que hace la
// anotación de la partida al abrir la tarjeta de otro, CodeRabbit, 30 dic 2026) no
// puede chocar con el efecto que la quita del historial
const Origen = () => {
  const pedida = usePestanaPedida(['a', 'b']);
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <div data-testid="origen" data-pedida={pedida ?? ''} />
      <Link
        to="/destino"
        onClick={() =>
          navigate(location.pathname, {
            replace: true,
            state: { ...location.state, pestana: 'b' },
          })
        }
      >
        ir
      </Link>
    </>
  );
};

const Destino = () => {
  const navigate = useNavigate();
  return (
    <button type="button" data-testid="destino" onClick={() => navigate(-1)}>
      atrás
    </button>
  );
};

describe('usePestanaPedida, al irse dejando una pedida', () => {
  it('se va al destino, y al volver la pide una sola vez', async () => {
    // El mismo enrutador que la app (`createBrowserRouter`), en memoria
    const router = createMemoryRouter(
      [
        { path: '/origen', element: <Origen /> },
        { path: '/destino', element: <Destino /> },
      ],
      { initialEntries: ['/origen'] },
    );
    render(<RouterProvider router={router} />);
    expect(screen.getByTestId('origen')).toHaveAttribute('data-pedida', '');

    fireEvent.click(screen.getByRole('link'));

    // Se fue de verdad: el efecto no ha pisado la entrada del destino
    fireEvent.click(await screen.findByTestId('destino'));

    expect(await screen.findByTestId('origen')).toHaveAttribute(
      'data-pedida',
      'b',
    );
    // Una sola vez: ya no queda en el historial
    await waitFor(() =>
      expect(router.state.location.state).not.toHaveProperty('pestana'),
    );
    expect(router.state.location.pathname).toBe('/origen');
  });
});
