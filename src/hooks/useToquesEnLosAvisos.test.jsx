import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router';
import { useToquesEnLosAvisos } from './useToquesEnLosAvisos';

const UA_DE_LA_APP = 'Mozilla/5.0 (iPhone) AppleWebKit ComebackGolfApp/1.1';

let tocado;
const conLaApp = () => {
  vi.stubGlobal('navigator', {
    ...globalThis.navigator,
    userAgent: UA_DE_LA_APP,
  });
  vi.stubGlobal('Capacitor', {
    Plugins: {
      AvisosDelMovil: {
        estado: vi.fn(),
        pide: vi.fn(),
        addListener: vi.fn((nombre, cb) => {
          tocado = cb;
          return Promise.resolve({ remove: vi.fn() });
        }),
      },
    },
  });
};

describe('useToquesEnLosAvisos (caso 10)', () => {
  const Donde = () => <span data-testid="ruta">{useLocation().pathname}</span>;
  const Prueba = () => {
    useToquesEnLosAvisos();
    return <Donde />;
  };
  afterEach(() => vi.unstubAllGlobals());

  it('a una ruta de la web navega; a otra cosa, no', async () => {
    conLaApp();
    const { getByTestId } = render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="*" element={<Prueba />} />
        </Routes>
      </MemoryRouter>,
    );
    await act(async () => {});
    act(() => tocado({ ruta: 'https://evil.example/feed' }));
    expect(getByTestId('ruta').textContent).toBe('/dashboard');
    act(() => tocado({ ruta: '//evil.example' }));
    expect(getByTestId('ruta').textContent).toBe('/dashboard');
    act(() => tocado({ ruta: '/competitions/a%2Fb' }));
    expect(getByTestId('ruta').textContent).toBe('/dashboard');
    act(() => tocado({ ruta: '/player/invitations' }));
    expect(getByTestId('ruta').textContent).toBe('/player/invitations');
  });
});
