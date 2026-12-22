/**
 * «Mis competiciones» tras la API del 12 dic 2026:
 *
 *   #   | caso                                         | qué se ve / qué pasa
 *   ----|----------------------------------------------|---------------------------------
 *   S1  | un privado con solo la solicitud (`limited`) | tarjeta reducida «Solicitud
 *       |                                              | enviada»: nombre, quién organiza,
 *       |                                              | tipo; no abre la ficha
 *   S2  | «Retirar solicitud» y confirmar              | cancel(my_enrollment_id); aviso;
 *       |                                              | sale de la lista
 *   S3  | ya no estaba pendiente (409)                 | se dice y sale igual
 *   S4  | falla sin red, con el modal abierto          | el fallo dentro; sigue en la lista
 *   S5  | Escape en la confirmación                    | se cierra sin retirar
 *   S6  | una tarjeta entera, con cualquier estado     | abre: la API ya decidió qué se ve
 *   S7  | quitado y luego invitado (llega entera)      | abre
 *   X1  | accesibilidad                                | axe, sin nada
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  render,
  screen,
  within,
  fireEvent,
  waitFor,
} from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { violacionesDeAccesibilidad } from '../pruebas/violacionesDeAccesibilidad';

const mockList = vi.fn();
vi.mock('../composition/arranque', () => ({
  listUserCompetitionsUseCase: { execute: (...a) => mockList(...a) },
}));
const mockCancel = vi.fn();
vi.mock('../composition/solicitudesDeInscripcion', () => ({
  cancelEnrollmentRequestUseCase: { execute: (...a) => mockCancel(...a) },
}));

const sesion = vi.hoisted(() => ({ user: { id: 'u-1' }, loading: false }));
vi.mock('../hooks/useAuth', () => ({ useAuth: () => sesion }));
vi.mock('../services/sesionCompartida', () => ({
  consultaLaSesion: () => Promise.resolve(sesion.user),
  loQueHaySobreLaSesion: () => ({ user: sesion.user }),
}));
vi.mock('../hooks/useAuthContext', () => ({
  useAuthContext: () => ({ user: { id: 'u-1' }, clearAuth: vi.fn() }),
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (clave, p) => (p ? `${clave} ${JSON.stringify(p)}` : clave),
    i18n: { language: 'es' },
  }),
}));
const toast = vi.hoisted(() => ({
  error: vi.fn(),
  success: vi.fn(),
  info: vi.fn(),
}));
vi.mock('../utils/toast', () => ({ default: toast }));
vi.mock('../components/layout/HeaderAuth', () => ({ default: () => null }));

const Competitions = (await import('./Competitions')).default;
const { loader, shouldRevalidate } = await import('./Competitions.datos');
(await import('../services/cargaDeLaPantalla')).marcaElArranque(true);
const { olvidaTodo } = await import('../services/loUltimoConocido');

const REDUCIDA = {
  limited: true,
  id: 'c-priv',
  name: 'Copa Privada',
  organizerName: 'Olga',
  startDate: '2026-12-20',
  endDate: '2026-12-21',
  tournamentType: 'STABLEFORD',
  status: 'ACTIVE',
  visibility: 'PRIVATE',
  enrollment_status: 'REQUESTED',
  myEnrollmentId: 'e-1',
};
const entera = (extra = {}) => ({
  id: 'c-1',
  name: 'Medal de otoño',
  tournamentType: 'MEDAL',
  hasTeams: false,
  status: 'ACTIVE',
  startDate: '2026-10-12',
  endDate: '2026-10-13',
  creatorId: 'otro',
  enrollment_status: 'APPROVED',
  visibility: 'PRIVATE',
  pending_enrollments_count: 0,
  enrolledCount: 3,
  maxPlayers: 3,
  countries: [],
  golfCourses: [],
  ...extra,
});

const abre = (lista) => {
  if (lista) mockList.mockResolvedValue(lista);
  const router = createMemoryRouter([
    // Con la guarda de producción: solo relee lo que se pide otra vez
    { path: '/', loader, shouldRevalidate, element: <Competitions /> },
    {
      path: '/competitions/:id',
      element: <div data-testid="ficha" />,
    },
  ]);
  return render(<RouterProvider router={router} />);
};
const confirmar = () => screen.getByTestId('retirar-solicitud-confirmar');
const pulsaRetirar = async () =>
  fireEvent.click(
    await screen.findByRole('button', {
      name: /myCompetitions\.request\.withdrawAria/,
    }),
  );
const confirmaRetirar = () =>
  fireEvent.click(
    within(confirmar()).getByRole('button', {
      name: 'myCompetitions.request.confirm',
    }),
  );

describe('Mis competiciones · solicitudes y rechazados (API 12 dic 2026)', () => {
  beforeEach(() => {
    mockList.mockReset();
    mockCancel.mockReset();
    vi.clearAllMocks();
    olvidaTodo();
    Object.defineProperty(globalThis.navigator, 'onLine', {
      value: true,
      configurable: true,
    });
  });

  it('S1: la reducida dice «Solicitud enviada» y no abre la ficha', async () => {
    abre([REDUCIDA, entera()]);
    const tarjeta = await screen.findByTestId('tarjeta-solicitud');
    expect(within(tarjeta).getByText('Copa Privada')).toBeInTheDocument();
    expect(
      within(tarjeta).getByText('myCompetitions.request.badge'),
    ).toBeInTheDocument();
    expect(
      within(tarjeta).getByText(/myCompetitions\.request\.organizer.*Olga/),
    ).toBeInTheDocument();
    fireEvent.click(tarjeta);
    expect(screen.queryByTestId('ficha')).toBeNull();
    // La entera sigue siendo una tarjeta normal
    expect(screen.getAllByTestId('tarjeta-competicion')).toHaveLength(1);
  });

  it('S2: retirar, confirmado: sale de la lista', async () => {
    mockCancel.mockResolvedValue(undefined);
    abre([REDUCIDA]);
    await pulsaRetirar();
    confirmaRetirar();
    await waitFor(() =>
      expect(screen.queryByTestId('tarjeta-solicitud')).toBeNull(),
    );
    expect(mockCancel).toHaveBeenCalledWith('e-1');
    expect(toast.success).toHaveBeenCalledWith(
      'myCompetitions.request.withdrawn',
    );
  });

  // Retirada la reducida, si luego llega una entera con el mismo id (le
  // re-invitaron), se ve sin remontar: solo se ocultó la reducida
  it('S2b: retirada, una entera con el mismo id se ve', async () => {
    mockCancel.mockResolvedValue(undefined);
    mockList
      .mockResolvedValueOnce([REDUCIDA])
      .mockResolvedValue([entera({ id: 'c-priv', name: 'Copa Privada' })]);
    abre();
    await pulsaRetirar();
    confirmaRetirar();
    const [tarjeta] = await screen.findAllByTestId('tarjeta-competicion');
    expect(within(tarjeta).getByText('Copa Privada')).toBeInTheDocument();
    expect(mockList).toHaveBeenCalledTimes(2);
  });

  // Y si vuelve a pedirla (otra reducida con el mismo id), también se ve
  it('S2c: retirada y pedida otra vez, la reducida nueva se ve', async () => {
    mockCancel.mockResolvedValue(undefined);
    // La nueva solicitud, con su propia inscripción
    mockList
      .mockResolvedValueOnce([REDUCIDA])
      .mockResolvedValue([{ ...REDUCIDA, myEnrollmentId: 'e-2' }]);
    abre();
    await pulsaRetirar();
    confirmaRetirar();
    await waitFor(() => expect(mockList).toHaveBeenCalledTimes(2));
    expect(await screen.findByTestId('tarjeta-solicitud')).toBeInTheDocument();
  });

  it('S3: ya no estaba pendiente: se dice y la lista se relee (la quita)', async () => {
    mockCancel.mockRejectedValue(
      Object.assign(new Error('x'), { status: 409 }),
    );
    mockList.mockResolvedValueOnce([REDUCIDA]).mockResolvedValue([]);
    abre();
    await pulsaRetirar();
    confirmaRetirar();
    await waitFor(() =>
      expect(screen.queryByTestId('tarjeta-solicitud')).toBeNull(),
    );
    expect(toast.info).toHaveBeenCalledWith(
      'myCompetitions.request.notPending',
    );
    expect(mockList).toHaveBeenCalledTimes(2);
  });

  // La carrera: la aprueban mientras se retira (400 de estado). No se oculta a
  // mano: la relectura trae la tarjeta entera, y esa sí abre la ficha
  it('S3b: aprobada mientras se retiraba: vuelve la tarjeta entera', async () => {
    mockCancel.mockRejectedValue(
      Object.assign(new Error('x'), { status: 400 }),
    );
    mockList
      .mockResolvedValueOnce([REDUCIDA])
      .mockResolvedValue([entera({ id: 'c-priv', name: 'Copa Privada' })]);
    abre();
    await pulsaRetirar();
    confirmaRetirar();
    const [entera1] = await screen.findAllByTestId('tarjeta-competicion');
    expect(within(entera1).getByText('Copa Privada')).toBeInTheDocument();
    expect(screen.queryByTestId('tarjeta-solicitud')).toBeNull();
  });

  it('S4: sin red, el fallo dentro y sigue en la lista', async () => {
    mockCancel.mockRejectedValue(new TypeError('Failed to fetch'));
    abre([REDUCIDA]);
    await pulsaRetirar();
    confirmaRetirar();
    expect(await within(confirmar()).findByRole('alert')).toHaveTextContent(
      'myCompetitions.request.offline',
    );
    expect(screen.getByTestId('tarjeta-solicitud')).toBeInTheDocument();
  });

  it('S5: Escape cierra sin retirar', async () => {
    abre([REDUCIDA]);
    await pulsaRetirar();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByTestId('retirar-solicitud-confirmar')).toBeNull(),
    );
    expect(mockCancel).not.toHaveBeenCalled();
  });

  // La API ya decidió qué se ve (12 dic 2026): un privado que no se ve no
  // llega, y con solo la solicitud llega reducido. Toda tarjeta entera abre
  it.each([
    ['REJECTED', 'PRIVATE'],
    ['CANCELLED', 'PRIVATE'],
    ['WITHDRAWN', 'PRIVATE'],
    ['INVITED', 'PRIVATE'],
    ['REJECTED', 'PUBLIC'],
    [null, 'PRIVATE'],
  ])(
    'S6: una tarjeta entera (%s, %s) abre la ficha',
    async (enrollment_status, visibility) => {
      abre([entera({ enrollment_status, visibility })]);
      const [tarjeta] = await screen.findAllByTestId('tarjeta-competicion');
      fireEvent.click(tarjeta);
      expect(await screen.findByTestId('ficha')).toBeInTheDocument();
    },
  );

  // Quitado y luego invitado otra vez: la API lo deja ver y llega entera
  it('S7: quitado y luego invitado, abre', async () => {
    abre([
      entera({
        enrollment_status: 'INVITED',
        myPendingInvitation: { id: 'i' },
      }),
    ]);
    const [tarjeta] = await screen.findAllByTestId('tarjeta-competicion');
    fireEvent.click(tarjeta);
    expect(await screen.findByTestId('ficha')).toBeInTheDocument();
  });

  it('S12: retirar y que ya no exista (404 de la API): relee', async () => {
    mockCancel.mockRejectedValue(
      Object.assign(new Error('x'), { status: 404, deLaApi: true }),
    );
    mockList.mockResolvedValueOnce([REDUCIDA]).mockResolvedValue([]);
    abre();
    await pulsaRetirar();
    confirmaRetirar();
    await waitFor(() =>
      expect(screen.queryByTestId('tarjeta-solicitud')).toBeNull(),
    );
    expect(toast.info).toHaveBeenCalledWith(
      'myCompetitions.request.notPending',
    );
  });

  it('X1: accesible', async () => {
    const { container } = abre([REDUCIDA]);
    await screen.findByTestId('tarjeta-solicitud');
    expect(await violacionesDeAccesibilidad(container)).toEqual([]);
    await pulsaRetirar();
    expect(await violacionesDeAccesibilidad(document.body)).toEqual([]);
  });
});
