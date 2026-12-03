import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router';

/**
 * Una cuenta sin nombre (Apple no lo dio, ADR-016) no pasa de completar el perfil:
 * volver atrás o escribir otra dirección no se lo salta. Como los Términos.
 *
 *   #   ruta pedida              | cuenta                         | se ve
 *   ----|--------------------------|--------------------------------|------------------------------
 *   G1  /dashboard?x=1           | first_name ''                  | completar perfil, desde /dashboard?x=1
 *   G2  /competitions/7          | last_name '  '                 | completar perfil, desde /competitions/7
 *   G3  /dashboard               | con nombre                     | el panel
 *   G4  /dashboard               | sin los campos (backend viejo) | el panel
 *   G5  /auth/complete-profile   | sin nombre                     | la propia pantalla, sin rebotar
 *   G6  /accept-terms            | sin nombre                     | la de aceptar (los Términos, antes)
 *   G7  /profile/devices         | sin nombre                     | los dispositivos (como con los Términos)
 *   G8  /dashboard               | sin nombre y sin Términos      | primero los Términos
 */
const sesion = vi.hoisted(() => ({ user: null }));
vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: sesion.user, loading: false }),
}));

const { default: ProtectedRoute } = await import('./ProtectedRoute');

const Completar = () => {
  const { state } = useLocation();
  const from = state?.from;
  return (
    <p>
      completar perfil desde{' '}
      {from ? `${from.pathname}${from.search ?? ''}` : 'ninguna'}
    </p>
  );
};

const protegida = (contenido) => <ProtectedRoute>{contenido}</ProtectedRoute>;

const abrir = (ruta) =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/dashboard" element={protegida(<p>panel</p>)} />
        <Route
          path="/competitions/:id"
          element={protegida(<p>competición</p>)}
        />
        <Route
          path="/auth/complete-profile"
          element={protegida(<Completar />)}
        />
        <Route path="/accept-terms" element={protegida(<p>aceptar</p>)} />
        <Route
          path="/profile/devices"
          element={protegida(<p>mis dispositivos</p>)}
        />
      </Routes>
    </MemoryRouter>,
  );

const cuenta = (extra) => ({
  id: 'u-1',
  terms_accepted: true,
  first_name: 'Ana',
  last_name: 'Pérez',
  ...extra,
});

describe('ProtectedRoute · cuenta sin nombre (ADR-016)', () => {
  it('G1 a completar el perfil, con la página de la que venía', () => {
    sesion.user = cuenta({ first_name: '' });
    abrir('/dashboard?x=1');
    expect(
      screen.getByText('completar perfil desde /dashboard?x=1'),
    ).toBeInTheDocument();
  });

  it('G2 también sin apellidos', () => {
    sesion.user = cuenta({ last_name: '  ' });
    abrir('/competitions/7');
    expect(
      screen.getByText('completar perfil desde /competitions/7'),
    ).toBeInTheDocument();
  });

  it('G3 con nombre, pasa', () => {
    sesion.user = cuenta();
    abrir('/dashboard');
    expect(screen.getByText('panel')).toBeInTheDocument();
  });

  it('G4 un backend sin esos campos no bloquea', () => {
    sesion.user = { id: 'u-1', terms_accepted: true };
    abrir('/dashboard');
    expect(screen.getByText('panel')).toBeInTheDocument();
  });

  it('G5 en completar el perfil se queda', () => {
    sesion.user = cuenta({ first_name: '' });
    abrir('/auth/complete-profile');
    expect(
      screen.getByText('completar perfil desde ninguna'),
    ).toBeInTheDocument();
  });

  it.each([
    ['/accept-terms', 'aceptar'],
    ['/profile/devices', 'mis dispositivos'],
  ])('G6-G7 %s se puede ver sin nombre', (ruta, texto) => {
    sesion.user = cuenta({ first_name: '' });
    abrir(ruta);
    expect(screen.getByText(texto)).toBeInTheDocument();
  });

  it('G8 sin nombre y sin Términos: primero los Términos', () => {
    sesion.user = cuenta({ first_name: '', terms_accepted: false });
    abrir('/dashboard');
    expect(screen.getByText('aceptar')).toBeInTheDocument();
  });
});
