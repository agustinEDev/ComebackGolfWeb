import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { vi, describe, it, expect, beforeEach } from 'vitest';

/**
 * «Denunciar» en el perfil de otro jugador (1 dic 2026).
 *
 *   #   | situación                       | qué pasa
 *   ----|---------------------------------|-----------------------------------------------
 *   Q1  | tu propio perfil                | se va a /profile: no hay «Denunciar»
 *   Q2  | sin sesión                      | no hay «Denunciar»
 *   Q3  | el de otro, con sesión          | «Denunciar», discreto; también si le bloqueaste
 *   Q3b | te ha bloqueado él              | nada, como el resto de acciones (caso 6)
 *   Q4  | denuncia y va bien              | manda (id, {reason, details}); gracias y se cierra
 *   Q5  | tocar el fondo                  | se cierra sin mandar nada
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, v) => (v?.name ? `${clave} ${v.name}` : clave),
    i18n: { language: 'es' },
  }),
}));

const sesion = vi.hoisted(() => ({ user: { id: 'me' } }));
vi.mock('../../hooks/useAuth', () => ({
  useAuth: () => ({ user: sesion.user, loading: false }),
}));

vi.mock('../../components/layout/HeaderAuth', () => ({
  default: () => <header />,
}));
vi.mock('../../components/ui/Avatar', () => ({
  default: ({ userId }) => <div data-testid={`avatar-${userId}`} />,
}));
vi.mock('../../utils/toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

import customToast from '../../utils/toast';

const getProfile = vi.fn();
const report = vi.fn();
vi.mock('../../composition', () => ({
  getPlayerProfileUseCase: { execute: (...a) => getProfile(...a) },
  getPlayerActivityUseCase: { execute: vi.fn() },
  sendFriendRequestUseCase: { execute: vi.fn() },
  respondFriendRequestUseCase: { execute: vi.fn() },
  removeFriendUseCase: { execute: vi.fn() },
  blockUserUseCase: { execute: vi.fn() },
  getGamesTogetherUseCase: { execute: vi.fn() },
  reportPlayerUseCase: { execute: (...a) => report(...a) },
}));

const { default: PlayerProfilePage } = await import('./PlayerProfilePage');

const perfil = (overrides = {}) => ({
  id: 'u1',
  firstName: 'Ana',
  lastName: 'García',
  friendsCount: 4,
  isFriend: false,
  friendship: { status: 'NONE', friendshipId: null },
  handicap: null,
  stats: null,
  headToHead: null,
  gamesTogether: null,
  ...overrides,
});

const pinta = (userId = 'u1') =>
  render(
    <MemoryRouter initialEntries={[`/players/${userId}`]}>
      <Routes>
        <Route path="/players/:userId" element={<PlayerProfilePage />} />
        <Route path="/profile" element={<div data-testid="own-profile" />} />
      </Routes>
    </MemoryRouter>,
  );

const BOTON = { name: 'playerProfile:report.button' };

beforeEach(() => {
  vi.clearAllMocks();
  sesion.user = { id: 'me' };
  getProfile.mockResolvedValue(perfil());
  report.mockResolvedValue(undefined);
});

describe('PlayerProfilePage · denunciar', () => {
  it('Q1: en tu propio perfil no hay «Denunciar»', async () => {
    pinta('me');

    expect(await screen.findByTestId('own-profile')).toBeInTheDocument();
    expect(screen.queryByRole('button', BOTON)).not.toBeInTheDocument();
  });

  it('Q2: sin sesión no hay «Denunciar»', async () => {
    sesion.user = null;
    pinta();

    await screen.findByTestId('player-profile-card');
    expect(screen.queryByRole('button', BOTON)).not.toBeInTheDocument();
  });

  it.each([
    ['sin relación', perfil()],
    [
      'bloqueado por ti',
      perfil({
        friendship: { status: 'BLOCKED', friendshipId: 'f1' },
        blockedByMe: true,
      }),
    ],
  ])('Q3: en el de otro, con sesión (%s)', async (_c, datos) => {
    getProfile.mockResolvedValue(datos);
    pinta();

    expect(await screen.findByRole('button', BOTON)).toBeInTheDocument();
  });

  it('Q3b: quien te ha bloqueado no tiene ninguna acción, tampoco esta', async () => {
    getProfile.mockResolvedValue(
      perfil({
        friendship: { status: 'BLOCKED', friendshipId: 'f1' },
        blockedByMe: false,
      }),
    );
    pinta();

    await screen.findByTestId('player-profile-friendship-blocked');
    expect(screen.queryByRole('button', BOTON)).not.toBeInTheDocument();
  });

  it('Q4: denuncia, da las gracias y se cierra', async () => {
    pinta();
    fireEvent.click(await screen.findByRole('button', BOTON));

    expect(screen.getByRole('dialog')).toHaveAccessibleName(
      'report.title Ana García',
    );
    fireEvent.click(
      screen.getByLabelText('report.reasons.INAPPROPRIATE_PHOTO'),
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'report.send' }));
    });

    expect(report).toHaveBeenCalledWith('u1', {
      reason: 'INAPPROPRIATE_PHOTO',
      details: null,
    });
    expect(customToast.success).toHaveBeenCalledWith(
      'playerProfile:report.sent',
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Q5: tocar el fondo la cierra sin mandar nada', async () => {
    pinta();
    fireEvent.click(await screen.findByRole('button', BOTON));

    const fondo = screen.getByTestId('denunciar-jugador');
    fireEvent.mouseDown(fondo);
    fireEvent.mouseUp(fondo);
    fireEvent.click(fondo);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(report).not.toHaveBeenCalled();
  });
});
