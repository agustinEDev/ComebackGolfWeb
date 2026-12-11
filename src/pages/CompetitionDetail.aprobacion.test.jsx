import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import CompetitionDetail from './CompetitionDetail';

/**
 * Integración de la ficha con «Invitar por WhatsApp» de verdad (W2): al apagar
 * «Aprobar cada entrada» y entrar alguien, la ficha relee sus inscripciones
 * SIN la espera de pantalla completa (el panel y su aviso siguen a la vista);
 * si no entra nadie, no relee.
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'es' },
    t: (key, o) => (o?.count !== undefined ? `${key}:${o.count}` : key),
  }),
}));

const USUARIO = { id: 'creator-1', first_name: 'Ana', last_name: 'Gil' };
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: USUARIO, loading: false }),
}));
vi.mock('../hooks/useUserRoles', () => ({
  useUserRoles: () => ({ isAdmin: false, isCreator: true, isLoading: false }),
}));
vi.mock('../components/layout/HeaderAuth', () => ({
  default: () => <div data-testid="header-auth" />,
}));
vi.mock('../components/competition/CompetitionGolfCoursesSection', () => ({
  default: () => null,
}));
vi.mock('../utils/toast', () => ({
  default: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const casos = vi.hoisted(() => ({
  detalle: vi.fn(),
  inscripciones: vi.fn(),
  getMine: vi.fn(),
  approval: vi.fn(),
}));
vi.mock('../composition', () => ({
  getCompetitionDetailUseCase: { execute: (...a) => casos.detalle(...a) },
  getCompetitionGolfCoursesUseCase: { execute: vi.fn().mockResolvedValue([]) },
  listEnrollmentsUseCase: { execute: (...a) => casos.inscripciones(...a) },
}));
vi.mock('../composition/enlacesDeInvitacion', () => ({
  getMyInviteLinkUseCase: { execute: (...a) => casos.getMine(...a) },
  rotateInviteLinkUseCase: { execute: vi.fn() },
  setInviteLinkApprovalUseCase: { execute: (...a) => casos.approval(...a) },
}));

const TORNEO = {
  id: 'comp-1',
  name: 'Copa',
  status: 'ACTIVE',
  creatorId: 'creator-1',
  maxPlayers: 20,
  countries: [],
  visibility: 'PRIVATE',
};
const enlace = (extra = {}) => ({
  id: 'l1',
  url: 'https://x/i/uno',
  requiresApproval: true,
  approvedCount: 0,
  ...extra,
});

const abrir = () =>
  render(
    <MemoryRouter initialEntries={['/competitions/comp-1']}>
      <Routes>
        <Route path="/competitions/:id" element={<CompetitionDetail />} />
      </Routes>
    </MemoryRouter>,
  );

describe('CompetitionDetail · apagar la aprobación', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    casos.detalle.mockResolvedValue(TORNEO);
    casos.inscripciones.mockResolvedValue([
      { id: 'e1', status: 'REQUESTED', joinedViaLink: true, userId: 'u2' },
      { id: 'e2', status: 'REQUESTED', joinedViaLink: true, userId: 'u3' },
    ]);
    casos.getMine.mockResolvedValue(enlace());
  });

  it('entra alguien: relee sin la espera, con el aviso a la vista', async () => {
    casos.approval.mockResolvedValue(
      enlace({ requiresApproval: false, approvedCount: 1 }),
    );
    abrir();
    const interruptor = await screen.findByRole('switch');
    // La relectura se queda en vuelo: la ficha no se tapa mientras tanto
    casos.detalle.mockReturnValueOnce(new Promise(() => {}));
    fireEvent.click(interruptor);
    const aviso = await screen.findByRole('status');
    expect(aviso).toHaveTextContent('organiser.approval.approved:1');
    expect(aviso).toHaveTextContent('organiser.approval.restPending');
    await waitFor(() => expect(casos.detalle).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('switch')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'organiser.approval.approved:1',
    );
  });

  it('no entra nadie: no relee', async () => {
    casos.approval.mockResolvedValue(enlace({ requiresApproval: false }));
    abrir();
    fireEvent.click(await screen.findByRole('switch'));
    await screen.findByRole('status');
    expect(casos.detalle).toHaveBeenCalledTimes(1);
  });
});
