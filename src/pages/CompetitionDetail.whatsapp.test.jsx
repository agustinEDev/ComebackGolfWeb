import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import CompetitionDetail from './CompetitionDetail';

/**
 * La ficha pinta «Invitar por WhatsApp» (W1) con lo suyo: quién la mira, el
 * torneo y sus inscripciones; y si al apagar la aprobación entra alguien, la
 * relee sin la espera. Qué enseña y cuándo, en los tests de `InvitarAlTorneo`.
 */
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ i18n: { language: 'es' }, t: (key) => key }),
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

const visto = vi.hoisted(() => ({ props: null }));
vi.mock('../components/invite_link/InvitarAlTorneo', () => ({
  default: (props) => {
    visto.props = props;
    return (
      <button
        type="button"
        data-testid="invitar-al-torneo"
        onClick={props.alCambiarLasInscripciones}
      >
        {String(props.isCreator)}
      </button>
    );
  },
}));

const mockGetCompetitionDetail = vi.fn();
const mockListEnrollments = vi.fn();
vi.mock('../composition', () => ({
  getCompetitionDetailUseCase: {
    execute: (...a) => mockGetCompetitionDetail(...a),
  },
  getCompetitionGolfCoursesUseCase: { execute: vi.fn().mockResolvedValue([]) },
  listEnrollmentsUseCase: { execute: (...a) => mockListEnrollments(...a) },
}));
vi.mock('../utils/toast', () => ({
  default: { success: vi.fn(), error: vi.fn() },
}));

const INSCRIPCIONES = [
  { id: 'e1', status: 'REQUESTED', joinedViaLink: true, userId: 'u2' },
];

describe('CompetitionDetail · invitar por WhatsApp', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    visto.props = null;
    mockGetCompetitionDetail.mockResolvedValue({
      id: 'comp-1',
      name: 'Copa',
      status: 'ACTIVE',
      creatorId: 'creator-1',
      maxPlayers: 20,
      countries: [],
      visibility: 'PRIVATE',
    });
    mockListEnrollments.mockResolvedValue(INSCRIPCIONES);
  });

  it('le pasa el torneo, si lo creó y sus inscripciones; y relee', async () => {
    render(
      <MemoryRouter initialEntries={['/competitions/comp-1']}>
        <Routes>
          <Route path="/competitions/:id" element={<CompetitionDetail />} />
        </Routes>
      </MemoryRouter>,
    );
    const pieza = await screen.findByTestId('invitar-al-torneo');
    expect(pieza).toHaveTextContent('true');
    await waitFor(() => expect(visto.props.enrollments).toEqual(INSCRIPCIONES));
    expect(visto.props.competition).toMatchObject({ id: 'comp-1' });
    // La relectura se queda en vuelo: sin la espera de pantalla completa, la
    // ficha (y la pieza) siguen a la vista mientras tanto
    mockGetCompetitionDetail.mockReturnValueOnce(new Promise(() => {}));
    fireEvent.click(pieza);
    await waitFor(() =>
      expect(mockGetCompetitionDetail).toHaveBeenCalledTimes(2),
    );
    expect(screen.getByTestId('invitar-al-torneo')).toBeInTheDocument();
  });
});
