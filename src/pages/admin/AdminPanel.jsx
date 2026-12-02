import {
  ELEGIDO_CON_ANILLO,
  TEXTO_DE_DENTRO_EN_FOREST,
} from '../../components/ui/clasesDeComportamiento';
import { useState } from 'react';
import { NavLink, Navigate, useParams, useSearchParams } from 'react-router';
import ModalShell, { CAJA_PROPIA } from '../../components/ui/ModalShell';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  BarChart3,
  ChevronRight,
  Clock,
  Flag,
  Loader,
  MapPin,
  Search,
  Trophy,
  Users as UsersIcon,
  X,
  Zap,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import customToast from '../../utils/toast';
import HeaderAuth from '../../components/layout/HeaderAuth';
import { useAuth } from '../../hooks/useAuth';
import { useCargaCancelableEffect } from '../../hooks/useCargaCancelableEffect';
import AdminUsersTable from '../../components/admin/AdminUsersTable';
import EditUserModal from '../../components/admin/EditUserModal';
import ManageAccountModal from '../../components/admin/ManageAccountModal';
import AdminCompetitionsTable from '../../components/admin/AdminCompetitionsTable';
import AdminEditCompetitionModal from '../../components/admin/AdminEditCompetitionModal';
import GolfCourses from './GolfCourses';
import PendingGolfCourses from './PendingGolfCourses';
import HoleReviews from './HoleReviews';
import TodosLosCampos from '../../components/admin/hoyos/TodosLosCampos';
import PestanasDeSeccion from '../../components/admin/PestanasDeSeccion';
import {
  getAdminStatsUseCase,
  listAdminUsersUseCase,
  updateAdminUserUseCase,
  setAdminUserActiveUseCase,
  deleteAdminUserUseCase,
  adminListCompetitionsUseCase,
  adminUpdateCompetitionUseCase,
  activateCompetitionUseCase,
  closeEnrollmentsUseCase,
  startCompetitionUseCase,
  completeCompetitionUseCase,
  cancelCompetitionUseCase,
  reopenEnrollmentsUseCase,
  revertCompetitionStatusUseCase,
  revertCompetitionToInProgressUseCase,
} from '../../composition';
import FullScreenLoader from '../../components/ui/FullScreenLoader';
import BlockLoader from '../../components/ui/BlockLoader';
import { PANTALLA_MENOS_BARRA_INFERIOR } from '../../utils/barraInferior';
import { mensajeDelError } from '../../utils/mensajeDelError';
import { esCuentaYaEliminada } from '../../utils/erroresDeBorrarYDenunciar';
import {
  esLoPendienteAlTerminar,
  textoDeLoPendienteAlTerminar,
} from '../../utils/loPendienteAlTerminar';
import { registraElFallo } from '../../utils/registraElFallo';
import {
  AL_PULSAR_BOTON,
  PELIGRO,
  PRINCIPAL,
  SECUNDARIO,
} from '../../components/ui/clasesDeBoton';

const TRANSITION_USE_CASES = {
  activate: activateCompetitionUseCase,
  closeEnrollments: closeEnrollmentsUseCase,
  start: startCompetitionUseCase,
  complete: completeCompetitionUseCase,
  cancel: cancelCompetitionUseCase,
  reopenEnrollments: reopenEnrollmentsUseCase,
  revertStatus: revertCompetitionStatusUseCase,
  revertToInProgress: revertCompetitionToInProgressUseCase,
};

const PAGE_SIZE = 20;

// Las cinco secciones del panel, cada una en su ruta (Agustín, 17 oct): en el
// móvil, un menú y cada sección en su pantalla; en el ordenador, el menú a la
// izquierda. Campos de golf junta los aprobados y las solicitudes, y Hoyos lo de
// revisar los hoyos.
const SECCIONES = [
  // El nombre es el mismo título que pone la cabecera del móvil
  {
    ruta: 'resumen',
    id: 'overview',
    label: 'common:screens.adminOverview',
    icon: BarChart3,
  },
  {
    ruta: 'usuarios',
    id: 'users',
    label: 'common:screens.adminUsers',
    icon: UsersIcon,
  },
  {
    ruta: 'competiciones',
    id: 'competitions',
    label: 'common:screens.adminCompetitions',
    icon: Trophy,
  },
  {
    ruta: 'campos',
    id: 'golfCourses',
    label: 'common:screens.adminGolfCourses',
    icon: Flag,
  },
  {
    ruta: 'hoyos',
    id: 'holes',
    label: 'common:screens.adminHoles',
    icon: MapPin,
  },
];

// Las pestañas de las secciones que las tienen; todas menos la primera llevan
// su `ver` en la URL, para enlazarlas y que sobrevivan a recargar (17 oct)
const PESTAÑAS = {
  golfCourses: [
    { id: 'approved', ver: null, label: 'golfTabs.approved' },
    { id: 'requests', ver: 'solicitudes', label: 'golfTabs.requests' },
  ],
  holes: [
    { id: 'pending', ver: null, label: 'holeTabs.pending' },
    { id: 'allCourses', ver: 'campos', label: 'holeTabs.allCourses' },
  ],
};

/**
 * AdminPanel Page
 * Consolidated admin panel: Overview stats, Users (list/edit/deactivate/delete),
 * Competitions, Golf Courses (approved + requests) and Holes, as five sections
 * with their own routes (`/admin/:seccion`).
 */
const AdminPanel = () => {
  const { t } = useTranslation('admin');
  // Lo pendiente al terminar se dice con los textos de la ficha (BE #923)
  const { t: tCompeticiones } = useTranslation('competitions');
  const { user, loading: isLoadingUser } = useAuth();

  const { seccion } = useParams();
  const abierta = SECCIONES.find((s) => s.ruta === seccion);
  // Sin sección (`/admin`), el ordenador enseña el resumen junto al menú
  const activeTab = abierta?.id ?? 'overview';
  const [parametros, setParametros] = useSearchParams();
  const deLaSeccion = PESTAÑAS[activeTab] ?? [];
  const pestañaAbierta = (
    deLaSeccion.find((p) => p.ver === parametros.get('ver')) ?? deLaSeccion[0]
  )?.id;
  const pestanasDe = (id) =>
    PESTAÑAS[id].map((p) => ({ id: p.id, label: t(p.label) }));
  const elegirPestaña = (id) => {
    const { ver } = deLaSeccion.find((p) => p.id === id);
    setParametros(ver ? { ver } : {}, { replace: true });
  };

  // Overview
  const [stats, setStats] = useState(null);

  // Users
  const [users, setUsers] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [verifiedFilter, setVerifiedFilter] = useState('');

  const [editingUser, setEditingUser] = useState(null);
  const [managingUser, setManagingUser] = useState(null);

  // Competitions
  const [competitions, setCompetitions] = useState([]);
  const [hasMoreCompetitions, setHasMoreCompetitions] = useState(false);
  const [competitionOffset, setCompetitionOffset] = useState(0);
  const [competitionSearch, setCompetitionSearch] = useState('');
  const [competitionSearchInput, setCompetitionSearchInput] = useState('');
  const [editingCompetition, setEditingCompetition] = useState(null);
  const [cancelingCompetition, setCancelingCompetition] = useState(null);
  const [isTransitioning, setIsTransitioning] = useState(false);

  // El panel no se desmonta al cambiar de sección (las dos rutas pintan este
  // mismo componente): lo abierto en una no sigue encima de la otra, y campos de
  // golf vuelve a abrir los aprobados (la otra sección no lleva `?ver`). Se
  // ajusta al pintar, no en un efecto
  const [seccionAnterior, setSeccionAnterior] = useState(seccion);
  if (seccion !== seccionAnterior) {
    setSeccionAnterior(seccion);
    setEditingUser(null);
    setManagingUser(null);
    setEditingCompetition(null);
    setCancelingCompetition(null);
  }

  // Cada carga, con useCargaCancelableEffect: al cambiar lo que pide, al
  // cambiar de sección o al salir, la respuesta anterior ya no toca nada. Los
  // avisos no son dependencia: el resumen no se vuelve a pedir por cambiar de
  // idioma; usuarios y competiciones sí (llevan `t`), como antes
  const { cargando: isLoadingStats, recargar: recargarStats } =
    useCargaCancelableEffect(() => getAdminStatsUseCase.execute(), [user], {
      activa: Boolean(user),
      alCargar: setStats,
      alFallar: (error) => {
        registraElFallo(
          'AdminPanel.error-loading-admin-stats',
          'Error loading admin stats:',
          error,
        );
        customToast.error(mensajeDelError(error, t('overview.loadError')));
      },
    });

  const { cargando: isLoadingUsers, recargar: recargarUsuarios } =
    useCargaCancelableEffect(
      () =>
        listAdminUsersUseCase.execute({
          search: search || undefined,
          isAdmin: roleFilter === '' ? undefined : roleFilter === 'admin',
          isActive: statusFilter === '' ? undefined : statusFilter === 'active',
          emailVerified:
            verifiedFilter === '' ? undefined : verifiedFilter === 'verified',
          limit: PAGE_SIZE,
          offset,
        }),
      [user, search, roleFilter, statusFilter, verifiedFilter, offset, t],
      {
        activa: Boolean(user) && activeTab === 'users',
        alCargar: (data) => {
          setUsers(data.users);
          setTotalCount(data.totalCount);
        },
        alFallar: (error, { silenciosa }) => {
          registraElFallo(
            'AdminPanel.error-loading-users',
            'Error loading users:',
            error,
          );
          // La recarga silenciosa es la de después de eliminar o de saber que ya
          // estaba eliminada: lo que se hizo ya se dijo, y la fila ya está
          // marcada; un aviso de error encima confundiría
          if (silenciosa) return;
          customToast.error(mensajeDelError(error, t('users.loadError')));
        },
      },
    );

  const { cargando: isLoadingCompetitions, recargar: recargarCompetitions } =
    useCargaCancelableEffect(
      // Fetch one extra to know if there's a next page — the backend list
      // endpoint returns a plain array with no total count to paginate against.
      () =>
        adminListCompetitionsUseCase.execute({
          searchName: competitionSearch || undefined,
          limit: PAGE_SIZE + 1,
          offset: competitionOffset,
        }),
      [user, competitionSearch, competitionOffset, t],
      {
        activa: Boolean(user) && activeTab === 'competitions',
        alCargar: (data) => {
          setHasMoreCompetitions(data.length > PAGE_SIZE);
          setCompetitions(data.slice(0, PAGE_SIZE));
        },
        alFallar: (error) => {
          registraElFallo(
            'AdminPanel.error-loading-competitions',
            'Error loading competitions:',
            error,
          );
          customToast.error(
            mensajeDelError(error, t('competitions.loadError')),
          );
        },
      },
    );

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setOffset(0);
    setSearch(searchInput.trim());
  };

  // La cuenta ya estaba eliminada: se vuelve a pedir la página (los mismos
  // filtros, sin la espera) para que la fila diga lo que dice la API; el modal
  // abierto pone su texto con el mismo error
  const conLaCuentaAlDia = async (accion, opciones) => {
    try {
      return await accion();
    } catch (error) {
      if (esCuentaYaEliminada(error, opciones))
        recargarUsuarios({ silenciosa: true });
      throw error;
    }
  };

  const handleUpdateUser = async (formData) => {
    const updated = await conLaCuentaAlDia(() =>
      updateAdminUserUseCase.execute(editingUser.id, formData),
    );
    setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    // Un correo nuevo no se aplica: queda pendiente hasta que el usuario lo confirme
    // desde esa dirección (BE #753). Solo si es el que escribió el admin: el
    // pendiente puede ser uno que pidió el propio usuario
    const pidioOtroCorreo =
      updated.pendingEmail &&
      formData.email?.trim().toLowerCase() ===
        updated.pendingEmail.toLowerCase();
    customToast.success(
      pidioOtroCorreo
        ? t('editModal.emailPending', { email: updated.pendingEmail })
        : t('editModal.success'),
    );
    setEditingUser(null);
  };

  const handleToggleActive = async (targetUser) => {
    await conLaCuentaAlDia(() =>
      setAdminUserActiveUseCase.execute(targetUser.id, !targetUser.isActive),
    );
    setUsers((prev) =>
      prev.map((u) =>
        u.id === targetUser.id ? { ...u, isActive: !targetUser.isActive } : u,
      ),
    );
    customToast.success(
      targetUser.isActive
        ? t('manageModal.deactivateSuccess')
        : t('manageModal.reactivateSuccess'),
    );
    setManagingUser(null);
  };

  const handleDeleteUser = async () => {
    await conLaCuentaAlDia(
      () => deleteAdminUserUseCase.execute(managingUser.id),
      { alEliminar: true },
    );
    // La cuenta no desaparece: queda anonimizada («Jugador eliminado», 2 dic
    // 2026). Al momento se marca (eliminada y desactivada: sus botones se apagan)
    // y se quita lo que la identificaba, para no dejarlo junto a «Cuenta
    // eliminada» si la página no vuelve (CodeRabbit). Cómo queda, lo dice la API
    // con la misma página pedida otra vez
    const eliminadaId = managingUser.id;
    setUsers((prev) =>
      prev.map((u) =>
        u.id === eliminadaId
          ? {
              ...u,
              firstName: '',
              lastName: '',
              alias: null,
              email: '',
              pendingEmail: null,
              handicap: null,
              isAnonymized: true,
              isActive: false,
            }
          : u,
      ),
    );
    recargarUsuarios({ silenciosa: true });
    customToast.success(t('manageModal.deleteSuccess'));
    setManagingUser(null);
    recargarStats();
  };

  const handleCompetitionSearchSubmit = (e) => {
    e.preventDefault();
    setCompetitionOffset(0);
    setCompetitionSearch(competitionSearchInput.trim());
  };

  const handleUpdateCompetition = async (fields) => {
    await adminUpdateCompetitionUseCase.execute(editingCompetition.id, fields);
    customToast.success(t('competitions.editModal.success'));
    setEditingCompetition(null);
    recargarCompetitions();
  };

  const runTransition = async (competition, action) => {
    setIsTransitioning(true);
    try {
      await TRANSITION_USE_CASES[action].execute(competition.id);
      customToast.success(t('competitions.transitionSuccess'));
      recargarCompetitions();
    } catch (error) {
      registraElFallo(
        `AdminPanel.transition-${action}`,
        `Error running competition transition "${action}":`,
        error,
      );
      customToast.error(
        esLoPendienteAlTerminar(error)
          ? textoDeLoPendienteAlTerminar(tCompeticiones, error)
          : mensajeDelError(error, t('competitions.transitionError')),
      );
    } finally {
      setIsTransitioning(false);
      setCancelingCompetition(null);
    }
  };

  const handleTransition = (competition, action) => {
    if (action === 'cancel') {
      setCancelingCompetition(competition);
      return;
    }
    runTransition(competition, action);
  };

  if (isLoadingUser) {
    return <FullScreenLoader texto={t('common:loading')} />;
  }

  if (!user) {
    return null;
  }

  if (seccion && !abierta) return <Navigate to="/admin" replace />;

  // Lo que dice cada fila del menú con lo que ya trae el resumen
  const numeroDe = {
    users: stats?.totalUsers,
    competitions: stats?.totalCompetitions,
    golfCourses: stats?.totalGolfCoursesPending
      ? t('menu.requests', { count: stats.totalGolfCoursesPending })
      : null,
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

  return (
    <div
      className={`relative flex h-auto ${PANTALLA_MENOS_BARRA_INFERIOR} w-full flex-col bg-white`}
    >
      <div className="layout-container flex h-full grow flex-col">
        <HeaderAuth user={user} />
        <div className="px-4 md:px-40 flex flex-1 justify-center py-5">
          <div className="layout-content-container flex flex-col max-w-[1200px] flex-1 min-w-0">
            <div className={`p-4 ${abierta ? 'hidden md:block' : ''}`}>
              <h1 className="hidden md:block text-gray-900 tracking-tight text-3xl md:text-[32px] font-bold leading-tight">
                {t('title')}
              </h1>
              <p className="text-gray-500 text-sm mt-1">{t('subtitle')}</p>
            </div>

            <div className="md:flex md:items-start md:gap-6 px-4">
              {/* En el móvil, con una sección abierta, el menú se esconde */}
              <nav
                aria-label={t('menu.label')}
                className={`${abierta ? 'hidden md:block' : ''} md:w-64 md:shrink-0`}
              >
                <ul className="divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
                  {SECCIONES.map(({ ruta, id, label, icon: Icon }) => {
                    const actual = abierta?.ruta === ruta;
                    const numero = numeroDe[id];
                    return (
                      <li key={ruta}>
                        <NavLink
                          to={`/admin/${ruta}`}
                          // En /admin el ordenador enseña el resumen: se marca, solo a la vista
                          className={`flex min-h-12 items-center gap-3 px-4 py-3 ${
                            actual
                              ? `${ELEGIDO_CON_ANILLO} ${TEXTO_DE_DENTRO_EN_FOREST}`
                              : !abierta && ruta === 'resumen'
                                ? 'text-gray-900 md:bg-lime md:text-forest md:ring-1 md:ring-inset md:ring-forest md:[&_*]:text-forest'
                                : 'text-gray-900'
                          }`}
                        >
                          <Icon
                            className="h-5 w-5 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="flex-1 font-medium">{t(label)}</span>
                          {numero != null && (
                            <span className="text-sm text-gray-500">
                              {numero}
                            </span>
                          )}
                          <ChevronRight
                            className="h-4 w-4 shrink-0 text-gray-400"
                            aria-hidden="true"
                          />
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              </nav>

              <div
                data-testid="seccion-del-panel"
                className={`${abierta ? '' : 'hidden md:block'} min-w-0 flex-1 py-4 md:py-0`}
              >
                {/* En el móvil el título lo pone la cabecera: un solo h1 */}
                <h2 className="hidden md:block mb-4 text-xl font-bold text-gray-900">
                  {t((abierta ?? SECCIONES[0]).label)}
                </h2>
                {activeTab === 'overview' && (
                  <div>
                    {isLoadingStats ? (
                      <BlockLoader />
                    ) : (
                      // Como las cifras de Inicio: la superficie de realce y un
                      // icono de línea cada una (26 nov 2026)
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {[
                          [UsersIcon, 'overview.totalUsers', stats?.totalUsers],
                          [
                            Trophy,
                            'overview.totalCompetitions',
                            stats?.totalCompetitions,
                          ],
                          [
                            Zap,
                            'overview.totalQuickMatches',
                            stats?.totalQuickMatches,
                          ],
                          [
                            Flag,
                            'overview.totalGolfCoursesApproved',
                            stats?.totalGolfCoursesApproved,
                          ],
                          [
                            Clock,
                            'overview.totalGolfCoursesPending',
                            stats?.totalGolfCoursesPending,
                          ],
                        ].map(([Icono, clave, valor]) => (
                          <div
                            key={clave}
                            data-testid="cifra-del-resumen"
                            className="flex items-start gap-4 rounded-tarjeta bg-realce p-5"
                          >
                            <span className="inline-flex shrink-0 rounded-lg bg-contraste p-2.5">
                              <Icono
                                className="h-5 w-5 text-sobre-contraste"
                                aria-hidden="true"
                              />
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm text-tinta-suave">
                                {t(clave)}
                              </p>
                              <p className="text-3xl font-bold text-tinta mt-1">
                                {valor ?? 0}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'users' && (
                  <div className="space-y-4">
                    <form
                      onSubmit={handleSearchSubmit}
                      className="flex flex-wrap gap-3 items-end"
                    >
                      <div className="basis-full md:basis-auto md:flex-1 md:min-w-[220px]">
                        <div className="relative">
                          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            placeholder={t('users.searchPlaceholder')}
                            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-400 focus:border-primary-400 outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <select
                          value={roleFilter}
                          onChange={(e) => {
                            setOffset(0);
                            setRoleFilter(e.target.value);
                          }}
                          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-400 focus:border-primary-400 outline-none"
                        >
                          <option value="">{t('users.filterRoleAll')}</option>
                          <option value="admin">
                            {t('users.filterRoleAdmin')}
                          </option>
                          <option value="player">
                            {t('users.filterRolePlayer')}
                          </option>
                        </select>
                      </div>

                      <div>
                        <select
                          value={statusFilter}
                          onChange={(e) => {
                            setOffset(0);
                            setStatusFilter(e.target.value);
                          }}
                          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-400 focus:border-primary-400 outline-none"
                        >
                          <option value="">{t('users.filterStatusAll')}</option>
                          <option value="active">
                            {t('users.filterStatusActive')}
                          </option>
                          <option value="inactive">
                            {t('users.filterStatusInactive')}
                          </option>
                        </select>
                      </div>

                      <div>
                        <select
                          value={verifiedFilter}
                          onChange={(e) => {
                            setOffset(0);
                            setVerifiedFilter(e.target.value);
                          }}
                          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-400 focus:border-primary-400 outline-none"
                        >
                          <option value="">
                            {t('users.filterVerifiedAll')}
                          </option>
                          <option value="verified">
                            {t('users.filterVerifiedYes')}
                          </option>
                          <option value="unverified">
                            {t('users.filterVerifiedNo')}
                          </option>
                        </select>
                      </div>

                      <button
                        type="submit"
                        className={`px-4 py-2 text-sm ${PRINCIPAL} ${AL_PULSAR_BOTON}`}
                      >
                        {t('users.searchButton')}
                      </button>
                    </form>

                    <p className="text-sm text-gray-500">
                      {t('users.totalCount', { count: totalCount })}
                    </p>

                    {isLoadingUsers ? (
                      <BlockLoader />
                    ) : (
                      <>
                        <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
                          <AdminUsersTable
                            users={users}
                            onEdit={setEditingUser}
                            onToggleActive={setManagingUser}
                            onManageDelete={setManagingUser}
                          />
                        </div>

                        {totalCount > PAGE_SIZE && (
                          <div className="flex items-center justify-between pt-2">
                            <button
                              onClick={() =>
                                setOffset((prev) =>
                                  Math.max(0, prev - PAGE_SIZE),
                                )
                              }
                              disabled={offset === 0}
                              className={`px-4 py-2 text-sm ${SECUNDARIO} ${AL_PULSAR_BOTON}`}
                            >
                              {t('users.previous')}
                            </button>
                            <span className="text-sm text-gray-500">
                              {t('users.pageInfo', {
                                current: currentPage,
                                total: totalPages,
                              })}
                            </span>
                            <button
                              onClick={() =>
                                setOffset((prev) => prev + PAGE_SIZE)
                              }
                              disabled={offset + PAGE_SIZE >= totalCount}
                              className={`px-4 py-2 text-sm ${SECUNDARIO} ${AL_PULSAR_BOTON}`}
                            >
                              {t('users.next')}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {activeTab === 'competitions' && (
                  <div className="space-y-4">
                    <form
                      onSubmit={handleCompetitionSearchSubmit}
                      className="flex flex-wrap gap-3 items-end"
                    >
                      <div className="basis-full md:basis-auto md:flex-1 md:min-w-[220px]">
                        <div className="relative">
                          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={competitionSearchInput}
                            onChange={(e) =>
                              setCompetitionSearchInput(e.target.value)
                            }
                            placeholder={t('competitions.searchPlaceholder')}
                            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-400 focus:border-primary-400 outline-none"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        className={`px-4 py-2 text-sm ${PRINCIPAL} ${AL_PULSAR_BOTON}`}
                      >
                        {t('competitions.searchButton')}
                      </button>
                    </form>

                    <p className="text-sm text-gray-500">
                      {t('competitions.totalCount', {
                        count: competitions.length,
                      })}
                    </p>

                    {isLoadingCompetitions ? (
                      <BlockLoader />
                    ) : (
                      <>
                        <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
                          <AdminCompetitionsTable
                            competitions={competitions}
                            onEdit={setEditingCompetition}
                            onTransition={handleTransition}
                            disabled={isTransitioning}
                          />
                        </div>

                        {(competitionOffset > 0 || hasMoreCompetitions) && (
                          <div className="flex items-center justify-between pt-2">
                            <button
                              onClick={() =>
                                setCompetitionOffset((prev) =>
                                  Math.max(0, prev - PAGE_SIZE),
                                )
                              }
                              disabled={competitionOffset === 0}
                              className={`px-4 py-2 text-sm ${SECUNDARIO} ${AL_PULSAR_BOTON}`}
                            >
                              {t('competitions.previous')}
                            </button>
                            <button
                              onClick={() =>
                                setCompetitionOffset((prev) => prev + PAGE_SIZE)
                              }
                              disabled={!hasMoreCompetitions}
                              className={`px-4 py-2 text-sm ${SECUNDARIO} ${AL_PULSAR_BOTON}`}
                            >
                              {t('competitions.next')}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {activeTab === 'golfCourses' && (
                  <PestanasDeSeccion
                    etiqueta={t(abierta.label)}
                    pestanas={pestanasDe('golfCourses')}
                    actual={pestañaAbierta}
                    onElegir={elegirPestaña}
                  >
                    {pestañaAbierta === 'approved' ? (
                      <GolfCourses embedded />
                    ) : (
                      <PendingGolfCourses embedded onCambio={recargarStats} />
                    )}
                  </PestanasDeSeccion>
                )}
                {activeTab === 'holes' && (
                  <PestanasDeSeccion
                    etiqueta={t(abierta.label)}
                    pestanas={pestanasDe('holes')}
                    actual={pestañaAbierta}
                    onElegir={elegirPestaña}
                  >
                    {pestañaAbierta === 'pending' ? (
                      <HoleReviews />
                    ) : (
                      <TodosLosCampos />
                    )}
                  </PestanasDeSeccion>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {editingUser && (
        <EditUserModal
          user={editingUser}
          onSubmit={handleUpdateUser}
          onCancel={() => setEditingUser(null)}
        />
      )}

      {managingUser && (
        <ManageAccountModal
          user={managingUser}
          onToggleActive={() => handleToggleActive(managingUser)}
          onDelete={handleDeleteUser}
          onCancel={() => setManagingUser(null)}
        />
      )}

      {editingCompetition && (
        <AdminEditCompetitionModal
          competition={editingCompetition}
          onSubmit={handleUpdateCompetition}
          onCancel={() => setEditingCompetition(null)}
        />
      )}

      {cancelingCompetition && (
        <ModalShell
          isOpen
          onClose={() => setCancelingCompetition(null)}
          labelledBy="cancelar-competicion-titulo"
          closeOnEscape={!isTransitioning}
          busy={isTransitioning}
          boxClassName={CAJA_PROPIA}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-xl shadow-2xl max-w-md w-full"
          >
            <div className="flex items-start justify-between p-6 border-b border-gray-200">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                <div>
                  <h2
                    id="cancelar-competicion-titulo"
                    className="text-xl font-bold text-gray-900"
                  >
                    {t('competitions.confirmCancelTitle')}
                  </h2>
                  <p className="text-sm text-gray-500 mt-1">
                    {t('competitions.confirmCancelBody')}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setCancelingCompetition(null)}
                className="text-gray-400 hover:text-gray-600"
                aria-label={t('competitions.confirmCancelDismiss')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex justify-end gap-3 p-6">
              <button
                type="button"
                onClick={() => setCancelingCompetition(null)}
                disabled={isTransitioning}
                className={`px-4 py-2 text-sm ${SECUNDARIO} ${AL_PULSAR_BOTON}`}
              >
                {t('competitions.confirmCancelDismiss')}
              </button>
              <button
                type="button"
                onClick={() => runTransition(cancelingCompetition, 'cancel')}
                disabled={isTransitioning}
                className={`flex items-center gap-2 px-5 py-2 text-sm ${PELIGRO} ${AL_PULSAR_BOTON}`}
              >
                {isTransitioning && <Loader className="w-4 h-4 animate-spin" />}
                {t('competitions.confirmCancel')}
              </button>
            </div>
          </motion.div>
        </ModalShell>
      )}
    </div>
  );
};

export default AdminPanel;
