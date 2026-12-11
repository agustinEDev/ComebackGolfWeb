import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router';
import Header from './Header';
import { rutaDeLaEntradaPorEnlace } from '../../utils/entradaPorEnlace';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key) => key,
    i18n: { language: 'es', changeLanguage: vi.fn() },
  }),
}));
vi.mock('../ui/LanguageSwitcher', () => ({ default: () => null }));

/**
 * «Registrarse» y «Entrar» de la cabecera pública en la página de un enlace de
 * invitación (`/i/<token>`): como los de la página, apuntan la vuelta al enlace.
 *
 *   #   | dónde                 | qué enlace                    | al pulsar
 *   ----|-----------------------|-------------------------------|-------------------------
 *   H1  | /i/<token>            | cada «Registrarse»/«Entrar»   | apunta la entrada; «Entrar»
 *       |                       | (barra, compactos, menú)      | lleva la vuelta a /i/<token>
 *   H2  | la portada            | «Entrar»                      | no apunta nada, sin vuelta
 */
const TOKEN = 'AbCdEfGhIjKlMnOpQrSt-_.AbCdEfGhIjKlMnOpQrSt-_';

const Destino = ({ texto }) => {
  const location = useLocation();
  return (
    <p>
      {texto}
      <span data-testid="vuelta">{location.state?.from?.pathname ?? ''}</span>
    </p>
  );
};

const abrir = (ruta) =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="*" element={<Header />} />
        <Route path="/login" element={<Destino texto="login" />} />
        <Route path="/register" element={<Destino texto="registro" />} />
      </Routes>
    </MemoryRouter>,
  );

describe('Header · en la página de un enlace de invitación', () => {
  beforeEach(() => sessionStorage.clear());

  it.each([
    ['header.register', 0, 'registro', false],
    ['header.register', 1, 'registro', false],
    ['header.signIn', 0, 'login', false],
    ['header.signInShort', 0, 'login', false],
    ['header.register', 2, 'registro', true],
    ['header.signInShort', 1, 'login', true],
  ])(
    'H1: %s (%i) apunta la vuelta al enlace',
    async (nombre, i, destino, menu) => {
      abrir(`/i/${TOKEN}`);
      if (menu) {
        fireEvent.click(
          screen.getByRole('button', { name: 'header.toggleMenu' }),
        );
      }
      fireEvent.click(screen.getAllByRole('link', { name: nombre })[i]);
      expect(await screen.findByText(destino)).toBeInTheDocument();
      expect(rutaDeLaEntradaPorEnlace()).toBe(`/i/${TOKEN}`);
      if (destino === 'login') {
        expect(screen.getByTestId('vuelta')).toHaveTextContent(`/i/${TOKEN}`);
      }
    },
  );

  it('H2: en la portada no apunta nada', async () => {
    abrir('/');
    fireEvent.click(screen.getAllByRole('link', { name: 'header.signIn' })[0]);
    expect(await screen.findByText('login')).toBeInTheDocument();
    expect(rutaDeLaEntradaPorEnlace()).toBeNull();
    expect(screen.getByTestId('vuelta')).toHaveTextContent('');
  });
});
