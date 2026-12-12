import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
  within,
} from '@testing-library/react';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  createMemoryRouter,
  RouterProvider,
} from 'react-router';
import CompetitionDetail from './CompetitionDetail';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'es' },
    t: (key, params) => {
      if (params?.count !== undefined) return `${key}_${params.count}`;
      if (params?.handicap !== undefined) return `${key}_${params.handicap}`;
      if (params?.fecha !== undefined) return `${key}_${params.fecha}`;
      return key;
    },
  }),
}));

const mockAuthUser = {
  id: 'player-1',
  first_name: 'Test',
  last_name: 'Player',
};

// Refrescar la sesión crea un `user` nuevo con el mismo id: se simula dando
// uno nuevo en cada render (CodeRabbit en la #720)
let userCambiante = false;
vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: userCambiante ? { ...mockAuthUser } : mockAuthUser,
    loading: false,
  }),
}));

vi.mock('../hooks/useUserRoles', () => ({
  useUserRoles: () => ({
    isAdmin: false,
    isCreator: false,
    isLoading: false,
  }),
}));

vi.mock('../components/layout/HeaderAuth', () => ({
  default: ({ backTo }) => (
    <div data-testid="header-auth" data-back-to={backTo}>
      Header
    </div>
  ),
}));

// El cuadro, con sus casos, se prueba aparte: aquí, cuándo sale y qué recarga
vi.mock('../components/invitation/InvitacionEnLaFicha', () => ({
  default: ({ invitacion, alCambiar, alAceptar, alRechazar, conEquipos }) => {
    mockAlRechazar.actual = alRechazar;
    return invitacion ? (
      <>
        <button
          type="button"
          data-testid="rechazar-invitacion"
          onClick={alRechazar}
        />
        <button
          type="button"
          data-testid="cuadro-invitacion"
          data-id={invitacion.id}
          data-con-equipos={String(conEquipos)}
          onClick={alCambiar}
        />
        {/* Aceptarla: el resultado trae la inscripción que crea */}
        <button
          type="button"
          data-testid="aceptar-invitacion"
          onClick={() =>
            alAceptar({
              status: mockEstadoAlAceptar.valor,
              enrollmentId: 'mia-1',
            })
          }
        />
      </>
    ) : null;
  },
}));
// El último `alRechazar` que recibió el cuadro (la respuesta llega tarde)
const mockAlRechazar = vi.hoisted(() => ({ actual: null }));
// Cómo queda la invitación al aceptarla: dentro, o en lista de espera
const mockEstadoAlAceptar = vi.hoisted(() => ({ valor: 'ACCEPTED' }));
// Las barras de mi inscripción (barras por campo): un campo sin la general
const mockLeerBarras = vi.fn();
const mb = vi.hoisted(() => ({
  general: vi.fn(),
  campo: vi.fn(),
  delCampo: vi.fn(),
  fijadas: vi.fn(),
  campos: vi.fn().mockResolvedValue([]),
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock('../composition/cargarBarras', () => ({
  cargarBarras: () =>
    Promise.resolve({
      getEnrollmentTeesUseCase: { execute: (...a) => mockLeerBarras(...a) },
      changeEnrollmentCourseTeeUseCase: { execute: mb.campo },
      changeEnrollmentTeeUseCase: { execute: mb.general },
      setCompetitionCourseTeeUseCase: { execute: mb.delCampo },
      getCompetitionCourseTeesUseCase: { execute: mb.fijadas },
    }),
}));
const SIN_BARRA_EN_ALTEA = {
  generalTee: 'YELLOW',
  defaultTee: 'YELLOW',
  courses: [
    {
      golfCourseId: 'g2',
      golfCourseName: 'Altea',
      tee: null,
      source: 'NONE',
      options: ['WHITE'],
    },
  ],
};

vi.mock('../components/competition/CompetitionGolfCoursesSection', () => ({
  default: () => <div data-testid="golf-courses-section" />,
}));
// En stroke play la ficha pinta las franjas: aquí no se prueban
vi.mock('../components/competition/FranjasDeLaCompeticion', () => ({
  default: () => <div data-testid="franjas" />,
}));

const mockGetCompetitionDetail = vi.fn().mockResolvedValue({
  id: 'comp-1',
  name: 'Summer Cup',
  status: 'ACTIVE',
  creatorId: 'creator-1',
  maxPlayers: 20,
  countries: [],
  visibility: 'PUBLIC',
});

const mockCloseEnrollments = vi.fn();
const orden = [];
const mockRequest = vi.fn(async () => orden.push('plaza'));
const mockGuardarGenero = vi.fn(async () => orden.push('genero'));
const mockRefrescarSesion = vi.fn(async () => orden.push('sesion'));
let faltaGenero = true;
vi.mock('../hooks/useGeneroParaApuntarse', () => ({
  useGeneroParaApuntarse: () => ({
    falta: faltaGenero,
    guardar: mockGuardarGenero,
    refrescar: mockRefrescarSesion,
  }),
}));
const mockDelete = vi.fn();
const mockCancel = vi.fn();
const mockAssignTeams = vi.fn();
const mockRevertToInProgress = vi.fn();

const mockListEnrollments = vi.fn().mockResolvedValue([
  {
    id: 'enrollment-1',
    status: 'APPROVED',
    userName: 'Jugador Uno',
    userHandicap: 18.4,
    hasCustomHandicap: false,
    customHandicap: null,
    team: null,
  },
]);

const mockSetNamePreference = vi.fn().mockResolvedValue({});
const mockSetCustomHandicap = vi.fn().mockResolvedValue({});
const mockRemoveCustomHandicap = vi.fn().mockResolvedValue({});

vi.mock('../composition', () => ({
  getCompetitionDetailUseCase: {
    execute: (...args) => mockGetCompetitionDetail(...args),
  },
  getCompetitionGolfCoursesUseCase: { execute: mb.campos },
  activateCompetitionUseCase: { execute: vi.fn() },
  closeEnrollmentsUseCase: {
    execute: (...args) => mockCloseEnrollments(...args),
  },
  startCompetitionUseCase: { execute: vi.fn() },
  completeCompetitionUseCase: { execute: vi.fn() },
  cancelCompetitionUseCase: { execute: (...args) => mockCancel(...args) },
  deleteCompetitionUseCase: { execute: (...args) => mockDelete(...args) },
  reopenEnrollmentsUseCase: { execute: vi.fn() },
  revertCompetitionStatusUseCase: { execute: vi.fn() },
  revertCompetitionToInProgressUseCase: {
    execute: (...args) => mockRevertToInProgress(...args),
  },
  listEnrollmentsUseCase: {
    execute: (...args) => mockListEnrollments(...args),
  },
  requestEnrollmentUseCase: { execute: (...args) => mockRequest(...args) },
  approveEnrollmentUseCase: { execute: vi.fn() },
  rejectEnrollmentUseCase: { execute: vi.fn() },
  assignTeamsUseCase: { execute: (...args) => mockAssignTeams(...args) },
  setCustomHandicapUseCase: {
    execute: (...args) => mockSetCustomHandicap(...args),
  },
  removeCustomHandicapUseCase: {
    execute: (...args) => mockRemoveCustomHandicap(...args),
  },
  setNamePreferenceUseCase: {
    execute: (...args) => mockSetNamePreference(...args),
  },
}));

vi.mock('../utils/toast', () => ({ default: mb.toast }));

// El estado de navegación, a la vista: la marca de las barras se quita
const VerEstado = () => (
  <output data-testid="estado-de-navegacion">
    {JSON.stringify(useLocation().state ?? null)}
  </output>
);

const renderPage = (estado) => {
  return render(
    <MemoryRouter
      initialEntries={[{ pathname: '/competitions/comp-1', state: estado }]}
    >
      <Routes>
        <Route
          path="/competitions/:id"
          element={
            <>
              <CompetitionDetail />
              <VerEstado />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
};

/**
 * El cuadro de mi invitación pendiente en la ficha (release social 2, I1/I2/I12).
 */
const FICHA = {
  id: 'comp-1',
  name: 'Summer Cup',
  status: 'ACTIVE',
  creatorId: 'creator-1',
  maxPlayers: 20,
  countries: [],
  visibility: 'PRIVATE',
  myPendingInvitation: null,
};

describe('CompetitionDetail · mi invitación pendiente', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    faltaGenero = false;
  });

  it('I1: con ella, el cuadro con su id', async () => {
    mockGetCompetitionDetail.mockResolvedValue({
      ...FICHA,
      myPendingInvitation: { id: 'inv-1', expiresAt: null },
    });

    renderPage();

    expect(await screen.findByTestId('cuadro-invitacion')).toHaveAttribute(
      'data-id',
      'inv-1',
    );
  });

  it.each([
    [undefined, 'true'],
    [false, 'false'],
  ])(
    'D: el cuadro sabe la modalidad (hasTeams %s → conEquipos %s)',
    async (hasTeams, conEquipos) => {
      mockGetCompetitionDetail.mockResolvedValue({
        ...FICHA,
        hasTeams,
        myPendingInvitation: { id: 'inv-1', expiresAt: null },
      });
      renderPage();
      expect(await screen.findByTestId('cuadro-invitacion')).toHaveAttribute(
        'data-con-equipos',
        conEquipos,
      );
    },
  );

  it('I2: sin ella, nada', async () => {
    mockGetCompetitionDetail.mockResolvedValue(FICHA);

    renderPage();

    await screen.findByText('Summer Cup');
    expect(screen.queryByTestId('cuadro-invitacion')).not.toBeInTheDocument();
  });

  it('pública con invitación pendiente: el cuadro, y no «Pedir plaza» (/code-review, decidido el 27 oct)', async () => {
    mockGetCompetitionDetail.mockResolvedValue({
      ...FICHA,
      visibility: 'PUBLIC',
      myPendingInvitation: { id: 'inv-1', expiresAt: null },
    });

    renderPage();

    await screen.findByTestId('cuadro-invitacion');
    expect(
      screen.queryByText('detail.actions.request-to-join'),
    ).not.toBeInTheDocument();
  });

  it('pública sin invitación: «Pedir plaza» como siempre', async () => {
    mockGetCompetitionDetail.mockResolvedValue({
      ...FICHA,
      visibility: 'PUBLIC',
    });

    renderPage();

    expect(
      await screen.findByText('detail.actions.request-to-join'),
    ).toBeInTheDocument();
  });

  it('I3/I12: al responder, la ficha se relee; ya sin invitación, el cuadro se va', async () => {
    mockGetCompetitionDetail
      .mockResolvedValueOnce({
        ...FICHA,
        myPendingInvitation: { id: 'inv-1', expiresAt: null },
      })
      .mockResolvedValue({ ...FICHA, enrollment_status: 'APPROVED' });
    renderPage();

    fireEvent.click(await screen.findByTestId('cuadro-invitacion'));

    await waitFor(() =>
      expect(screen.queryByTestId('cuadro-invitacion')).not.toBeInTheDocument(),
    );
    expect(mockGetCompetitionDetail).toHaveBeenCalledTimes(2);
  });

  // Rechazada en un privado, la ficha da 404 (API, 12 dic 2026): se sale sin
  // releerla, y sin el aviso de error que daba al releer
  it('I13: rechazada en un privado, sale sin releer la ficha', async () => {
    mockGetCompetitionDetail.mockResolvedValue({
      ...FICHA,
      myPendingInvitation: { id: 'inv-1', expiresAt: null },
    });
    render(
      <MemoryRouter initialEntries={['/competitions/comp-1']}>
        <Routes>
          <Route path="/competitions/:id" element={<CompetitionDetail />} />
          <Route path="/competitions" element={<div data-testid="lista" />} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByTestId('rechazar-invitacion'));
    expect(await screen.findByTestId('lista')).toBeInTheDocument();
    expect(mockGetCompetitionDetail).toHaveBeenCalledTimes(1);
    expect(mb.toast.error).not.toHaveBeenCalled();
  });

  // CodeRabbit (PR #168): si la respuesta de rechazar llega cuando ya se ha
  // salido de la ficha, no se navega a ningún sitio
  it('I13b: si ya no está en la ficha, rechazarla no navega', async () => {
    mockGetCompetitionDetail.mockResolvedValue({
      ...FICHA,
      myPendingInvitation: { id: 'inv-1', expiresAt: null },
    });
    const router = createMemoryRouter(
      [
        { path: '/competitions/:id', element: <CompetitionDetail /> },
        { path: '/competitions', element: <div data-testid="lista" /> },
        { path: '/otra', element: <div data-testid="otra" /> },
      ],
      { initialEntries: ['/competitions/comp-1'] },
    );
    render(<RouterProvider router={router} />);
    await screen.findByTestId('rechazar-invitacion');
    const tarde = mockAlRechazar.actual;
    await act(async () => {
      await router.navigate('/otra');
    });
    await act(async () => {
      tarde();
    });
    expect(router.state.location.pathname).toBe('/otra');
  });

  it('I14: rechazada en un público, la ficha se relee como siempre', async () => {
    mockGetCompetitionDetail
      .mockResolvedValueOnce({
        ...FICHA,
        visibility: 'PUBLIC',
        myPendingInvitation: { id: 'inv-1', expiresAt: null },
      })
      .mockResolvedValue({ ...FICHA, visibility: 'PUBLIC' });
    renderPage();
    fireEvent.click(await screen.findByTestId('rechazar-invitacion'));
    await waitFor(() =>
      expect(mockGetCompetitionDetail).toHaveBeenCalledTimes(2),
    );
  });
});

/**
 * Tras aceptar, la ficha pide la barra de los campos que no tienen la general
 * (barras por campo, F1): es la pantalla que queda a la vista. Dos vías:
 * aceptando en su cuadro, o llegando de «Mis invitaciones».
 */
describe('CompetitionDetail · las barras que faltan tras aceptar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    faltaGenero = false;
    mockEstadoAlAceptar.valor = 'ACCEPTED';
    mockLeerBarras.mockResolvedValue(SIN_BARRA_EN_ALTEA);
    mb.campos.mockResolvedValue([]);
    mb.fijadas.mockResolvedValue([]);
  });

  it('2+3: aceptada pero en lista de espera, no se pregunta ni se leen', async () => {
    mockEstadoAlAceptar.valor = 'ON_HOLD';
    mockGetCompetitionDetail.mockResolvedValue({
      ...FICHA,
      myPendingInvitation: { id: 'inv-1', expiresAt: null },
    });
    renderPage();

    fireEvent.click(await screen.findByTestId('aceptar-invitacion'));

    await waitFor(() =>
      expect(mockGetCompetitionDetail).toHaveBeenCalledTimes(2),
    );
    expect(mockLeerBarras).not.toHaveBeenCalledWith('mia-1');
  });

  it('aceptando en su cuadro: relee la ficha y pregunta por el campo', async () => {
    mockGetCompetitionDetail.mockResolvedValue({
      ...FICHA,
      myPendingInvitation: { id: 'inv-1', expiresAt: null },
    });
    renderPage();

    fireEvent.click(await screen.findByTestId('aceptar-invitacion'));

    expect(
      await screen.findByText('competitions:tees.chooseOnCourse', {
        selector: 'h2#barra-pendiente-titulo',
      }),
    ).toBeInTheDocument();
    expect(mockLeerBarras).toHaveBeenCalledWith('mia-1');
    expect(mockGetCompetitionDetail).toHaveBeenCalledTimes(2);
  });

  it('B2: aceptando en su cuadro, la ficha se relee sin taparla con la espera', async () => {
    mockGetCompetitionDetail.mockResolvedValue({
      ...FICHA,
      myPendingInvitation: { id: 'inv-1', expiresAt: null },
    });
    renderPage();
    const aceptar = await screen.findByTestId('aceptar-invitacion');
    let suelta;
    mockGetCompetitionDetail.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          suelta = () => resolve(FICHA);
        }),
    );
    fireEvent.click(aceptar);
    await waitFor(() =>
      expect(mockGetCompetitionDetail).toHaveBeenCalledTimes(2),
    );
    expect(
      screen.queryByText('detail.loadingCompetition'),
    ).not.toBeInTheDocument();
    suelta();
    expect(
      await screen.findByText('competitions:tees.chooseOnCourse', {
        selector: 'h2#barra-pendiente-titulo',
      }),
    ).toBeInTheDocument();
  });

  it('5: en la ficha, elegir otra barra borra el error de la pregunta', async () => {
    mockGetCompetitionDetail.mockResolvedValue({
      ...FICHA,
      myPendingInvitation: { id: 'inv-1', expiresAt: null },
    });
    mb.campo.mockRejectedValue(new Error('sin red'));
    renderPage();
    fireEvent.click(await screen.findByTestId('aceptar-invitacion'));
    const selector = await screen.findByLabelText('competitions:tees.label');
    fireEvent.change(selector, { target: { value: 'WHITE' } });
    fireEvent.click(screen.getByText('competitions:tees.save'));
    const dialogo = screen.getByRole('dialog');
    await waitFor(() =>
      expect(within(dialogo).getByRole('alert')).toHaveTextContent(
        'competitions:tees.errors.generic',
      ),
    );
    fireEvent.change(selector, { target: { value: 'YELLOW' } });
    expect(within(dialogo).queryByRole('alert')).not.toBeInTheDocument();
  });

  describe('D: la pregunta de los campos, con la palabra de su modalidad', () => {
    const guardaYFalla = async () => {
      mb.campo.mockRejectedValue(
        Object.assign(new Error('422'), {
          status: 422,
          errorCode: 'TEE_NOT_ON_PENDING_COURSE',
        }),
      );
      fireEvent.change(
        await screen.findByLabelText('competitions:tees.label'),
        { target: { value: 'WHITE' } },
      );
      fireEvent.click(screen.getByText('competitions:tees.save'));
    };

    it.each([
      [false, 'competitions:tees.errorsStrokePlay.TEE_NOT_ON_PENDING_COURSE'],
      [undefined, 'competitions:tees.errors.TEE_NOT_ON_PENDING_COURSE'],
    ])('aceptando en su cuadro (hasTeams %s)', async (hasTeams, clave) => {
      mockGetCompetitionDetail.mockResolvedValue({
        ...FICHA,
        hasTeams,
        myPendingInvitation: { id: 'inv-1', expiresAt: null },
      });
      renderPage();
      fireEvent.click(await screen.findByTestId('aceptar-invitacion'));
      await guardaYFalla();
      // Dentro del modal, junto al selector (K1)
      await waitFor(() =>
        expect(
          within(screen.getByRole('dialog'))
            .getAllByRole('alert')
            .some((a) => a.textContent === clave),
        ).toBe(true),
      );
    });

    it.each([
      [false, 'competitions:tees.errorsStrokePlay.TEE_NOT_ON_PENDING_COURSE'],
      [undefined, 'competitions:tees.errors.TEE_NOT_ON_PENDING_COURSE'],
    ])(
      'llegando de «Mis invitaciones» (hasTeams %s)',
      async (hasTeams, clave) => {
        mockGetCompetitionDetail.mockResolvedValue({
          ...FICHA,
          hasTeams,
          enrollment_status: 'APPROVED',
        });
        mockListEnrollments.mockResolvedValue([
          { id: 'mia-1', userId: 'player-1', status: 'APPROVED' },
        ]);
        renderPage({ from: 'invitations', preguntarBarras: true });
        await guardaYFalla();
        // Dentro del modal, junto al selector (K1)
        await waitFor(() =>
          expect(
            within(screen.getByRole('dialog'))
              .getAllByRole('alert')
              .some((a) => a.textContent === clave),
          ).toBe(true),
        );
      },
    );
  });

  it('llegando de «Mis invitaciones»: pregunta por el campo, una vez', async () => {
    mockGetCompetitionDetail.mockResolvedValue({
      ...FICHA,
      enrollment_status: 'APPROVED',
    });
    mockListEnrollments.mockResolvedValue([
      { id: 'mia-1', userId: 'player-1', status: 'APPROVED' },
    ]);
    renderPage({ from: 'invitations', preguntarBarras: true });

    expect(
      await screen.findByText('competitions:tees.chooseOnCourse', {
        selector: 'h2#barra-pendiente-titulo',
      }),
    ).toBeInTheDocument();
    expect(
      mockLeerBarras.mock.calls.filter(([id]) => id === 'mia-1').length,
    ).toBeGreaterThanOrEqual(1);
    // «Ahora no»: no vuelve a salir
    fireEvent.click(screen.getByText('competitions:tees.notNow'));
    await waitFor(() =>
      expect(
        screen.queryByText('competitions:tees.chooseOnCourse', {
          selector: 'h2#barra-pendiente-titulo',
        }),
      ).not.toBeInTheDocument(),
    );
  });

  it('sin la marca de navegación, no se pregunta nada', async () => {
    mockGetCompetitionDetail.mockResolvedValue({
      ...FICHA,
      enrollment_status: 'APPROVED',
    });
    mockListEnrollments.mockResolvedValue([
      { id: 'mia-1', userId: 'player-1', status: 'APPROVED' },
    ]);
    renderPage();

    await screen.findByText('Summer Cup');
    expect(
      screen.queryByText('competitions:tees.chooseOnCourse', {
        selector: 'h2#barra-pendiente-titulo',
      }),
    ).not.toBeInTheDocument();
  });

  it('8: la marca se quita siempre al llegar, también sin nada que preguntar', async () => {
    mockGetCompetitionDetail.mockResolvedValue(FICHA);
    mockListEnrollments.mockResolvedValue([]);
    renderPage({ from: 'invitations', preguntarBarras: true });

    await screen.findByText('Summer Cup');
    await waitFor(() =>
      expect(
        screen.getByTestId('estado-de-navegacion').textContent,
      ).not.toContain('preguntarBarras'),
    );
    expect(screen.getByTestId('estado-de-navegacion').textContent).toContain(
      'invitations',
    );
    expect(mockLeerBarras).not.toHaveBeenCalled();
  });

  it('8: con la marca en falso (en lista de espera), tampoco se pregunta y se quita', async () => {
    mockGetCompetitionDetail.mockResolvedValue({
      ...FICHA,
      enrollment_status: 'APPROVED',
    });
    mockListEnrollments.mockResolvedValue([
      { id: 'mia-1', userId: 'player-1', status: 'APPROVED' },
    ]);
    renderPage({ from: 'invitations', preguntarBarras: false });

    await screen.findByText('Summer Cup');
    await waitFor(() =>
      expect(
        screen.getByTestId('estado-de-navegacion').textContent,
      ).not.toContain('preguntarBarras'),
    );
    expect(
      screen.queryByText('competitions:tees.chooseOnCourse', {
        selector: 'h2#barra-pendiente-titulo',
      }),
    ).not.toBeInTheDocument();
  });

  it.each([
    [undefined, 'competitions:tees.askCaptainOrOrganiser'],
    [false, 'competitions:tees.askOrganiser'],
  ])(
    'C8: en juego (hasTeams %s), sin barra en un campo, a quién pedírsela',
    async (hasTeams, clave) => {
      mockGetCompetitionDetail.mockResolvedValue({
        ...FICHA,
        status: 'IN_PROGRESS',
        hasTeams,
        enrollment_status: 'APPROVED',
      });
      mockListEnrollments.mockResolvedValue([
        { id: 'mia-1', userId: 'player-1', status: 'APPROVED' },
      ]);
      mockLeerBarras.mockResolvedValue(SIN_BARRA_EN_ALTEA);
      renderPage();

      expect(await screen.findByTestId('pide-barra-g2')).toHaveTextContent(
        clave,
      );
      expect(screen.queryByTestId('elige-barra-g2')).not.toBeInTheDocument();
    },
  );

  describe('D10: los modales de la ficha, con la palabra de su modalidad', () => {
    const comoOrganizador = (hasTeams) => {
      mockGetCompetitionDetail.mockResolvedValue({
        ...FICHA,
        status: 'IN_PROGRESS',
        hasTeams,
        creatorId: 'player-1',
        enrollment_status: 'APPROVED',
      });
      mockListEnrollments.mockResolvedValue([
        { id: 'mia-1', userId: 'player-1', status: 'APPROVED' },
        { id: 'otra-1', userId: 'otra', userName: 'Otra', status: 'APPROVED' },
      ]);
    };

    it.each([
      [false, 'competitions:tees.errorsStrokePlay.TEE_NOT_ON_PENDING_COURSE'],
      [undefined, 'competitions:tees.errors.TEE_NOT_ON_PENDING_COURSE'],
    ])('las barras de otro (hasTeams %s)', async (hasTeams, clave) => {
      comoOrganizador(hasTeams);
      mb.general.mockRejectedValue(
        Object.assign(new Error('422'), {
          status: 422,
          errorCode: 'TEE_NOT_ON_PENDING_COURSE',
        }),
      );
      renderPage();
      fireEvent.click(await screen.findByTestId('barras-de-otra'));
      const dialogo = await screen.findByRole('dialog');
      fireEvent.change(
        await within(dialogo).findByLabelText('competitions:tees.general'),
        { target: { value: 'BLUE' } },
      );
      fireEvent.click(within(dialogo).getByTestId('guardar-general'));
      // En su fila del modal, no en un toast (K1, pasada del iPhone)
      expect(
        await within(screen.getByTestId('fila-barra-general')).findByRole(
          'alert',
        ),
      ).toHaveTextContent(clave);
    });

    it.each([
      [false, 'competitions:tees.errorsStrokePlay.cantRemove'],
      [undefined, 'competitions:tees.errors.cantRemove'],
    ])('las de los campos (hasTeams %s)', async (hasTeams, clave) => {
      comoOrganizador(hasTeams);
      mb.campos.mockResolvedValue({
        golf_courses: [
          {
            golf_course: {
              id: 'g1',
              name: 'Aldeamayor',
              tees: [{ color: 'YELLOW', gender: 'MALE' }],
            },
          },
        ],
      });
      mb.fijadas.mockResolvedValue([
        { golfCourseId: 'g1', gender: 'MALE', teeColor: 'YELLOW' },
      ]);
      mb.delCampo.mockRejectedValue(
        Object.assign(new Error('422'), {
          status: 422,
          errorCode: 'TEE_NOT_AVAILABLE',
        }),
      );
      renderPage();
      fireEvent.click(await screen.findByTestId('barras-de-los-campos'));
      await waitFor(() =>
        expect(screen.getByTestId('quitar-g1:MALE')).toBeEnabled(),
      );
      fireEvent.click(screen.getByTestId('quitar-g1:MALE'));
      // En su fila del modal, no en un toast (K1, pasada del iPhone)
      expect(
        await within(screen.getByTestId('fila-g1:MALE')).findByRole('alert'),
      ).toHaveTextContent(clave);
    });
  });

  it('6: cerrar las barras de OTRO jugador no relee las mías', async () => {
    mockGetCompetitionDetail.mockResolvedValue({
      ...FICHA,
      creatorId: 'player-1',
      enrollment_status: 'APPROVED',
    });
    mockListEnrollments.mockResolvedValue([
      { id: 'mia-1', userId: 'player-1', status: 'APPROVED' },
      { id: 'otra-1', userId: 'otra', userName: 'Otra', status: 'APPROVED' },
    ]);
    renderPage();

    await screen.findByTestId('mis-barras');
    const mias = () =>
      mockLeerBarras.mock.calls.filter(([id]) => id === 'mia-1').length;
    const antes = mias();
    fireEvent.click(await screen.findByTestId('barras-de-otra'));
    await waitFor(() => expect(mockLeerBarras).toHaveBeenCalledWith('otra-1'));
    fireEvent.click(screen.getByText('competitions:tees.close'));
    await new Promise((r) => setTimeout(r, 20));
    expect(mias()).toBe(antes);
  });

  it.each(['COMPLETED', 'CANCELLED'])(
    'cerrada (%s): ni se pregunta por los campos ni «Mis barras» avisa',
    async (status) => {
      mockGetCompetitionDetail.mockResolvedValue({
        ...FICHA,
        status,
        enrollment_status: 'APPROVED',
      });
      mockListEnrollments.mockResolvedValue([
        { id: 'mia-1', userId: 'player-1', status: 'APPROVED' },
      ]);
      renderPage({ from: 'invitations', preguntarBarras: true });

      await screen.findByTestId('mis-barras');
      await waitFor(() =>
        expect(
          screen.getByTestId('estado-de-navegacion').textContent,
        ).not.toContain('preguntarBarras'),
      );
      // Sin depender del tiempo: que acabe cualquier comprobación en curso
      // (es asíncrona) y entonces contar. Las barras de «mia-1» se leen UNA
      // vez, las de «Mis barras»; la pregunta de pendientes sería la segunda
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
      });
      expect(
        mockLeerBarras.mock.calls.filter(([id]) => id === 'mia-1'),
      ).toHaveLength(1);
      expect(
        screen.queryByText('competitions:tees.chooseOnCourse', {
          selector: 'h2#barra-pendiente-titulo',
        }),
      ).not.toBeInTheDocument();
      expect(screen.queryByTestId('elige-barra-g2')).not.toBeInTheDocument();
    },
  );
});
