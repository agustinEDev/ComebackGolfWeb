import {
  useState,
  useCallback,
  useMemo,
  useEffect,
  useEffectEvent,
  useRef,
} from 'react';
import { useNavigate, useParams, useLocation } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import HeaderAuth from '../components/layout/HeaderAuth';
import { useAuth } from '../hooks/useAuth';
import { useUserRoles } from '../hooks/useUserRoles';
import { useGeneroParaApuntarse } from '../hooks/useGeneroParaApuntarse';
import { useFichaDeLaCompeticion } from '../hooks/useFichaDeLaCompeticion';
import { useAgendaDeLaFicha } from '../hooks/useAgendaDeLaFicha';
import { useSePuedeTerminarLaCompeticion } from '../hooks/useSePuedeTerminarLaCompeticion';
import { useReleerHandicaps } from '../hooks/useReleerHandicaps';
import CompetitionGolfCoursesSection from '../components/competition/CompetitionGolfCoursesSection';
import EnrollmentRequestModal from '../components/enrollment/EnrollmentRequestModal';
import InvitacionEnLaFicha from '../components/invitation/InvitacionEnLaFicha';
import InvitarAlTorneo from '../components/invite_link/InvitarAlTorneo';
import FullScreenLoader from '../components/ui/FullScreenLoader';
import DialogosDeLaFicha from '../components/competition/detail/DialogosDeLaFicha';
import ResumenDeLaCompeticion from '../components/competition/detail/ResumenDeLaCompeticion';
import GestionDeLaFicha from '../components/competition/detail/GestionDeLaFicha';
import AccesosDelJugador from '../components/competition/detail/AccesosDelJugador';
import MiInscripcion from '../components/competition/detail/MiInscripcion';
import AjustesDeLaCompeticion from '../components/competition/detail/AjustesDeLaCompeticion';
import PanelesDelOrganizador from '../components/competition/detail/PanelesDelOrganizador';
import AgendaDeLaFicha from '../components/competition/detail/AgendaDeLaFicha';
import InscritosAprobados from '../components/competition/detail/InscritosAprobados';
import SolicitudesDeInscripcion from '../components/competition/detail/SolicitudesDeInscripcion';
import { crearCambiosDeEstado } from '../components/competition/detail/cambiosDeEstado';
import { crearAccionesDeInscripcion } from '../components/competition/detail/inscripcionesDeLaFicha';
import { crearEdicionDeHandicaps } from '../components/competition/detail/edicionDeHandicaps';
import { accionesDelOrganizador } from '../components/competition/detail/accionesDelOrganizador';
import {
  avisoYClasificacion,
  derivarLaFicha,
  vueltaDeLaFicha,
} from '../utils/fichaDeLaCompeticion';
import { faltaElHandicap } from '../utils/datosQueFaltanSinConexion';
import { PANTALLA_MENOS_BARRA_INFERIOR } from '../utils/barraInferior';
import { hayHistorialPropio } from '../hooks/useGoBack';
import EnrollmentStatus from '../domain/value_objects/EnrollmentStatus';
import { Visibility } from '../domain/value_objects/Visibility';
import MisBarras from '../components/competition/detail/MisBarras';
import BarrasDelJugadorModal from '../components/competition/detail/BarrasDelJugadorModal';
import BarrasDeLosCamposModal from '../components/competition/detail/BarrasDeLosCamposModal';
import BarrasPendientesModal from '../components/enrollment/BarrasPendientesModal';
import { useBarrasPendientes } from '../hooks/useBarrasPendientes';
import { aceptadaConPlaza } from '../utils/entraConPlaza';
import {
  ESTADOS_CERRADOS,
  puedeCambiarLaBarra,
  puedeLeerLasBarras,
} from '../utils/puedeCambiarLaBarra';

/**
 * La ficha de una competición. Esta página orquesta: lee la ficha y sus
 * listas (hooks), deriva lo que se enseña (`utils/fichaDeLaCompeticion`), crea
 * los manejadores con lo de cada render (`components/competition/detail`) y
 * pinta las secciones, que viven en esa misma carpeta.
 */
const CompetitionDetail = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const { t, i18n } = useTranslation('competitions');
  const { t: tComun } = useTranslation('common');
  const { user, loading: isLoadingUser, sinConfirmar } = useAuth();
  // El género para apuntarse, solo a quien le falta (#710)
  const generoParaApuntarse = useGeneroParaApuntarse();
  const {
    isAdmin,
    isCreator: hasCreatorRole,
    isLoading: isLoadingRoles,
  } = useUserRoles(id, user?.id);
  const [isProcessing, setIsProcessing] = useState(false);
  // La ficha que se ve: lo que llegue tarde de otra (o tras salir) no navega
  const fichaEnPantalla = useRef(id);
  useEffect(() => {
    fichaEnPantalla.current = id;
    return () => {
      fichaEnPantalla.current = null;
    };
  }, [id]);
  // Borrar pide confirmación en un modal que dice quién pierde su plaza (FE #667)
  const [confirmandoBorrado, setConfirmandoBorrado] = useState(false);
  // Lo que espera un «sí» en el modal de la app, en lugar de `window.confirm`,
  // el diálogo nativo del navegador (FE #730)
  const [pregunta, setPregunta] = useState(null);
  // La inscripción que se está quitando (release social 2): su botón, desactivado
  const [quitandoId, setQuitandoId] = useState(null);
  // Barras por campo: las de un inscrito (su modal, uno cada vez), las de los
  // campos (organizador) y las que faltan tras apuntarse
  const [barrasDe, setBarrasDe] = useState(null);
  const [barrasDeLosCampos, setBarrasDeLosCampos] = useState(false);
  // Cualquier barra que cambie (la pregunta de pendientes, las de los campos,
  // el modal de un jugador) hace releer «Mis barras»
  const [versionDeBarras, setVersionDeBarras] = useState(0);
  const barrasCambiadas = () => setVersionDeBarras((n) => n + 1);
  const barrasPendientes = useBarrasPendientes({ alGuardar: barrasCambiadas });
  // Mientras borra, el modal desactiva sus botones: eso ya impide un segundo DELETE
  const [borrando, setBorrando] = useState(false);
  // Nombrar a los capitanes es lo que cierra las inscripciones (FE #692)
  const [nombrandoCapitanes, setNombrandoCapitanes] = useState(false);
  const [guardandoCapitanes, setGuardandoCapitanes] = useState(false);
  const [showEnrollModal, setShowEnrollModal] = useState(false);
  // Por qué no se pudo pedir plaza: se lee en el modal, que sigue abierto (#710)
  const [errorAlApuntarse, setErrorAlApuntarse] = useState(null);
  const [editingHandicapId, setEditingHandicapId] = useState(null);
  // Los que el servidor dijo que no tienen hándicap al cerrar (FE #824, PR 5)
  const [sinHandicap, setSinHandicap] = useState(() => new Set());
  const [handicapInput, setHandicapInput] = useState('');
  const [savingHandicapId, setSavingHandicapId] = useState(null);
  const [revertingHandicapId, setRevertingHandicapId] = useState(null);
  const [savingNamePreference, setSavingNamePreference] = useState(false);
  // La agenda y la sección de campos cargan cada una los suyos; esto es el aviso
  // de que cambiaron, para que la agenda los vuelva a leer (FE #715)
  const [versionCampos, setVersionCampos] = useState(0);
  const avisarDeLosCampos = useCallback(
    () => setVersionCampos((v) => v + 1),
    [],
  );
  const { agendaLeida, agendaFallo, recibirAgenda, franjasDeLaAgenda } =
    useAgendaDeLaFicha();
  // Para releer las franjas cuando el servidor dice que faltan jugadores (FE #824)
  const [versionFranjas, setVersionFranjas] = useState(0);
  const [irASinFranja, setIrASinFranja] = useState(0);
  // Mientras se releen la ficha y las inscripciones tras cerrar (PR 8)
  const [releyendoTrasCerrar, setReleyendoTrasCerrar] = useState(false);
  // Sube con cada cambio en las partidas: se vuelve a mirar si se puede
  // terminar el torneo (todas las franjas cerradas)
  const [versionDePartidas, setVersionDePartidas] = useState(0);
  const numeroDeSesiones = agendaLeida?.rounds?.length ?? null;
  // Traída la tarjeta de hándicaps, el encargo sale del historial: recargar o
  // volver atrás no la trae otra vez. Misma ruta, así que no sube arriba
  const olvidaVerHandicaps = () =>
    navigate(`${location.pathname}${location.search}`, {
      replace: true,
      state: { ...location.state, verHandicaps: undefined },
    });

  // Determine where user came from (browse or my competitions)
  const origen = location.state?.from;
  const vuelta = vueltaDeLaFicha(origen);
  const backLink = vuelta.to;
  const backText = t(vuelta.clave);
  // Desde Torneos, volver es volver atrás de verdad, como el atrás del sistema:
  // así Torneos queda donde estaba (FE #647, fase 3; Agustín, 2 nov 2026). Sin
  // nada detrás —se entró por un enlace—, a Torneos como siempre
  const vuelveAtras =
    origen === 'my-competitions' && hayHistorialPropio(location);
  const volver = () => (vuelveAtras ? navigate(-1) : navigate(backLink));

  const userId = user?.id;
  const {
    competition,
    setCompetition,
    enrollments,
    setEnrollments,
    isLoadingCompetition,
    inscripcionesSinCargar,
    loadCompetition,
    idActual,
    lecturasDeLaFicha,
    lecturasDeInscripciones,
  } = useFichaDeLaCompeticion({ id, userId, t, navigate });

  // Llegando de aceptar en «Mis invitaciones», la ficha pide la barra de los
  // campos que no tengan la general (barras por campo): aquella pantalla se
  // fue. Leída la ficha, la marca se quita SIEMPRE del historial, se use o no:
  // ni una recarga ni volver atrás la repiten (/code-review)
  const hayMarcaDeBarras = location.state?.preguntarBarras !== undefined;
  const preguntarBarras = location.state?.preguntarBarras === true;
  const miAprobada = enrollments.find(
    (e) => e.userId === userId && e.status === EnrollmentStatus.APPROVED,
  )?.id;
  const usarLaMarcaDeBarras = useEffectEvent(() => {
    // Cerrada la competición, no se pregunta: ya no se puede elegir
    if (
      preguntarBarras &&
      miAprobada &&
      !ESTADOS_CERRADOS.has(competition?.status)
    )
      // Una Ryder salvo stroke play (`hasTeams === false`, como la ficha)
      barrasPendientes.comprobar(miAprobada, {
        conEquipos: competition?.hasTeams !== false,
      });
    navigate(`${location.pathname}${location.search}`, {
      replace: true,
      state: { ...location.state, preguntarBarras: undefined },
    });
  });
  useEffect(() => {
    if (hayMarcaDeBarras && !isLoadingCompetition) usarLaMarcaDeBarras();
  }, [hayMarcaDeBarras, isLoadingCompetition]);

  const isLoading = isLoadingUser || isLoadingCompetition || isLoadingRoles;

  const approvedEnrollments = useMemo(
    () => enrollments.filter((e) => e.status === EnrollmentStatus.APPROVED),
    [enrollments],
  );

  const { leeSiTerminar, claveDeFranjas, cierre } =
    useSePuedeTerminarLaCompeticion({
      competition,
      hasCreatorRole,
      isAdmin,
      userId,
      agendaLeida,
      versionDePartidas,
    });
  const releerHandicaps = useReleerHandicaps({
    id,
    competition,
    setCompetition,
    setEnrollments,
    idActual,
    lecturasDeLaFicha,
    lecturasDeInscripciones,
  });

  if (isLoading) {
    return <FullScreenLoader texto={t('detail.loadingCompetition')} />;
  }

  if (!user || !competition) {
    return null;
  }

  const { textoDelAvisoDeCategorias, conClasificacion } = avisoYClasificacion(
    t,
    competition,
    approvedEnrollments,
  );
  const ficha = derivarLaFicha({
    t,
    idioma: i18n.language,
    competition,
    user,
    enrollments,
    approvedEnrollments,
    hasCreatorRole,
    isAdmin,
    inscripcionesSinCargar,
    agendaLeida,
    franjasDeLaAgenda,
  });
  const {
    isCreator,
    canManage,
    esStrokePlay,
    approvedCount,
    fechaDeAperturaLegible,
    isFull,
  } = ficha;

  // Quién puede cambiar las barras de cada aprobado: la regla del backend
  // (BE #912), con el reparto de la agenda para saber su capitán
  const quienEs = (inscripcion) => ({
    userId,
    jugadorId: inscripcion.userId,
    gestiona: Boolean(canManage),
    captains: competition.captains,
    reparto: agendaLeida?.teamAssignment,
  });
  const puedeCambiarSuBarra = (inscripcion) =>
    inscripcion?.status === EnrollmentStatus.APPROVED &&
    puedeCambiarLaBarra({
      estado: competition.status,
      ...quienEs(inscripcion),
    });
  // «Barras» en la lista: a quien puede verlas (también con la competición
  // terminada, solo para leer). En mi fila no: ya están «Mis barras»
  const puedeVerSusBarras = (inscripcion) =>
    inscripcion?.status === EnrollmentStatus.APPROVED &&
    inscripcion.userId !== userId &&
    puedeLeerLasBarras(quienEs(inscripcion));
  // La lista se queda con la barra general que dice el servidor. «Mis
  // barras» no se releen por esto: las mías se releen solas, y cambiar las de
  // otro no toca las mías
  const conSuGeneral = (enrollmentId) => (barras) =>
    setEnrollments((previas) =>
      previas.map((e) =>
        e.id === enrollmentId ? { ...e, color: barras.generalTee } : e,
      ),
    );
  const terminada = ESTADOS_CERRADOS.has(competition.status);

  // Abre el modal y espera la respuesta: el flujo de cada acción no cambia.
  // Cada acción trae sus palabras —título, consecuencia y dos verbos—: con
  // «Cancelar» y «Confirmar» genéricos, quien quería cancelar la competición
  // pulsaba «Cancelar» y cerraba el modal sin hacer nada (FE #742)
  const preguntar = (accion, { destructiva = false, datos } = {}) =>
    new Promise((responder) =>
      setPregunta({ accion, datos, destructiva, responder }),
    );
  const contestar = (si) => {
    pregunta?.responder(si);
    setPregunta(null);
  };

  // Los manejadores, con lo de este render: como cuando vivían aquí mismo
  const contexto = {
    id,
    t,
    tComun,
    navigate,
    competition,
    setCompetition,
    enrollments,
    setEnrollments,
    approvedEnrollments,
    esStrokePlay,
    isFull,
    agendaLeida,
    idActual,
    lecturasDeLaFicha,
    lecturasDeInscripciones,
    loadCompetition,
    generoParaApuntarse,
    preguntar,
    handicapInput,
    setHandicapInput,
    setIsProcessing,
    setQuitandoId,
    setEditingHandicapId,
    setSinHandicap,
    setSavingHandicapId,
    setRevertingHandicapId,
    setVersionFranjas,
    // Con su modalidad, para nombrar lo pendiente en un fallo (CodeRabbit)
    comprobarBarrasPendientes: (enrollmentId) =>
      barrasPendientes.comprobar(enrollmentId, { conEquipos: !esStrokePlay }),
    setIrASinFranja,
    setReleyendoTrasCerrar,
    setGuardandoCapitanes,
    setNombrandoCapitanes,
    setBorrando,
    setConfirmandoBorrado,
    setErrorAlApuntarse,
    setShowEnrollModal,
    setSavingNamePreference,
  };
  const handicaps = crearEdicionDeHandicaps(contexto);
  const cambios = crearCambiosDeEstado({
    ...contexto,
    handleStartEditHandicap: handicaps.handleStartEditHandicap,
  });
  const inscripciones = crearAccionesDeInscripcion({
    ...contexto,
    releerTrasQuitar: cambios.releerTrasQuitar,
  });
  const { handleStatusChange } = cambios;

  // La de la Ryder o, en un Stableford o un Medal, su general: con 200
  // participantes no cabe en la ficha (14 oct 2026). Con lo que ya se sabe de
  // ella: la página no tiene que preguntarlo otra vez (/code-review)
  const irALaClasificacion = () =>
    navigate(`/competitions/${id}/leaderboard`, {
      state: {
        from: 'detail',
        ...(esStrokePlay && {
          competicion: {
            id: competition.id,
            hasTeams: false,
            name: competition.name,
            status: competition.status,
          },
        }),
      },
    });

  const { accionPrincipal, accionesDeGestion, accionesDestructivas } =
    accionesDelOrganizador({
      ...ficha,
      t,
      id,
      navigate,
      competition,
      isProcessing,
      numeroDeSesiones,
      handleStatusChange,
      handleDelete: cambios.handleDelete,
      abrirCapitanes: () => setNombrandoCapitanes(true),
      irALaClasificacion,
    });

  return (
    <div
      className={`relative flex h-auto ${PANTALLA_MENOS_BARRA_INFERIOR} w-full flex-col bg-fondo`}
    >
      <div className="layout-container flex h-full grow flex-col">
        {/* El nombre del torneo solo se conoce en ejecucion: sustituye al
            titulo generico del mapa de rutas (FE #310).
            El destino tambien: el mapa lleva siempre a /competitions, pero esta
            pantalla sabe si se llego desde explorar, y esa vuelta es mejor. Sin
            pasarsela, ocultar el enlace de la pagina en movil perderia
            comportamiento en lugar de quitar ruido (FE #338) */}
        <HeaderAuth
          user={user}
          title={competition.name}
          tituloEnLaPagina
          backTo={backLink}
          alVolver={vuelveAtras ? volver : undefined}
        />

        <DialogosDeLaFicha
          t={t}
          pregunta={pregunta}
          contestar={contestar}
          confirmandoBorrado={confirmandoBorrado}
          inscripcionesSinCargar={inscripcionesSinCargar}
          estoyInscrito={ficha.estoyInscrito}
          otrosInscritos={ficha.otrosInscritos}
          confirmarBorrado={cambios.confirmarBorrado}
          alCancelarBorrado={() => setConfirmandoBorrado(false)}
          borrando={borrando}
          nombrandoCapitanes={nombrandoCapitanes}
          approvedEnrollments={approvedEnrollments}
          competition={competition}
          confirmarCapitanes={cambios.confirmarCapitanes}
          alCerrarCapitanes={() => setNombrandoCapitanes(false)}
          guardandoCapitanes={guardandoCapitanes}
        />

        <div className="px-4 md:px-40 flex flex-1 justify-center py-5">
          <div className="layout-content-container flex min-w-0 flex-col max-w-[960px] flex-1">
            {/* Header */}
            <div className="p-4">
              <button
                onClick={volver}
                className="hidden md:flex items-center gap-2 text-tinta-suave hover:text-tinta transition-colors mb-4"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="text-sm font-medium">{backText}</span>
              </button>

              <ResumenDeLaCompeticion
                competition={competition}
                t={t}
                i18n={i18n}
                isCreator={isCreator}
                canManage={canManage}
                approvedCount={approvedCount}
                fechaDeAperturaLegible={fechaDeAperturaLegible}
              />
            </div>

            {/* Mi invitación pendiente: aceptar o rechazar aquí mismo, sin pasar
                por «Mis invitaciones». Respondida, la ficha se relee (release
                social 2) */}
            <InvitacionEnLaFicha
              invitacion={competition.myPendingInvitation ?? null}
              alCambiar={loadCompetition}
              // Rechazada en un privado, la ficha ya no se puede ver (404, API
              // 12 dic 2026): se sale sin releerla, sin el aviso de error
              alRechazar={
                competition.visibility === Visibility.PRIVATE
                  ? () => {
                      // Solo si sigue en esta ficha: la respuesta puede llegar
                      // cuando ya se ha ido a otra pantalla
                      if (fichaEnPantalla.current === id)
                        navigate(backLink, { replace: true });
                    }
                  : loadCompetition
              }
              conEquipos={!esStrokePlay}
              // Aceptada, la ficha pide la barra de los campos sin la general
              alAceptar={async (resultado) => {
                // Sin la espera: la página no salta (pasada del iPhone, 22 nov)
                await loadCompetition({ sinEspera: true });
                if (aceptadaConPlaza(resultado))
                  barrasPendientes.comprobar(resultado.enrollmentId, {
                    conEquipos: !esStrokePlay,
                  });
              }}
            />

            {/* Action Buttons */}
            {canManage && (
              <GestionDeLaFicha
                accionPrincipal={accionPrincipal}
                accionesDeGestion={accionesDeGestion}
                accionesDestructivas={accionesDestructivas}
                competition={competition}
                fechaDeAperturaLegible={fechaDeAperturaLegible}
                t={t}
              />
            )}

            {/* Invitar por WhatsApp: solo quien lo creó, con el torneo abierto
                (ADR-066). Al apagar «Aprobar cada entrada» entran las que
                quepan: la ficha se relee sin la espera */}
            <InvitarAlTorneo
              competition={competition}
              isCreator={isCreator}
              enrollments={enrollments}
              alCambiarLasInscripciones={() =>
                loadCompetition({ sinEspera: true })
              }
            />

            <AccesosDelJugador
              {...ficha}
              competition={competition}
              t={t}
              isProcessing={isProcessing}
              irALaClasificacion={irALaClasificacion}
              alVerCalendario={() => navigate(`/competitions/${id}/schedule`)}
              alPedirPlaza={() => {
                setErrorAlApuntarse(null);
                setShowEnrollModal(true);
              }}
            />

            {/* User Enrollment Status */}
            {ficha.hasEnrollment && (
              <MiInscripcion
                {...ficha}
                competition={competition}
                user={user}
                // El género, de la sesión: sin red la copia no lo guarda y la
                // etiqueta sale neutra (fase 3)
                generoDelUsuario={user?.gender}
                t={t}
                i18n={i18n}
                savingNamePreference={savingNamePreference}
                handleToggleNamePreference={
                  inscripciones.handleToggleNamePreference
                }
              />
            )}

            {/* Mis barras (barras por campo): se leen siempre; cambiarlas,
                solo si se puede */}
            {ficha.userEnrollment?.status === EnrollmentStatus.APPROVED && (
              <MisBarras
                key={ficha.userEnrollment.id}
                inscripcion={ficha.userEnrollment}
                puedeCambiar={puedeCambiarSuBarra(ficha.userEnrollment)}
                cerrada={terminada}
                conEquipos={!esStrokePlay}
                version={versionDeBarras}
                onCambio={conSuGeneral(ficha.userEnrollment.id)}
              />
            )}

            {/* Competition Details */}
            <AjustesDeLaCompeticion
              {...ficha}
              competition={competition}
              t={t}
              conClasificacion={conClasificacion}
            />

            <PanelesDelOrganizador
              competition={competition}
              t={t}
              canManage={canManage}
              isProcessing={isProcessing}
              releerHandicaps={releerHandicaps}
              releyendoTrasCerrar={releyendoTrasCerrar}
              textoDelAvisoDeCategorias={textoDelAvisoDeCategorias}
              leeSiTerminar={leeSiTerminar}
              claveDeFranjas={claveDeFranjas}
              cierre={cierre}
              handleStatusChange={handleStatusChange}
              // Con la ficha asentada: la agenda leída (o fallida) ya no
              // mueve nada por encima de la tarjeta (15 nov 2026)
              verHandicaps={
                location.state?.verHandicaps === true &&
                (agendaLeida != null || agendaFallo)
              }
              alVerLosHandicaps={olvidaVerHandicaps}
            />

            {/* La barra de cada campo para cada género (barras por campo, R2) */}
            {canManage && !terminada && (
              <div className="px-4">
                <button
                  type="button"
                  data-testid="barras-de-los-campos"
                  onClick={() => setBarrasDeLosCampos(true)}
                  className="min-h-11 font-semibold text-tinta underline"
                >
                  {t('tees.courses.button')}
                </button>
              </div>
            )}
            {barrasDeLosCampos && (
              <BarrasDeLosCamposModal
                competitionId={id}
                conEquipos={!esStrokePlay}
                onClose={() => setBarrasDeLosCampos(false)}
                onCambio={barrasCambiadas}
              />
            )}

            <AgendaDeLaFicha
              {...ficha}
              competition={competition}
              user={user}
              genero={user.gender}
              t={t}
              approvedEnrollments={approvedEnrollments}
              versionFranjas={versionFranjas}
              versionCampos={versionCampos}
              recibirAgenda={recibirAgenda}
              irASinFranja={irASinFranja}
              setVersionDePartidas={setVersionDePartidas}
            />

            {/* Golf Courses Section */}
            <div>
              <CompetitionGolfCoursesSection
                competition={competition}
                canManage={canManage}
                onCamposCambiados={avisarDeLosCampos}
              />
            </div>

            {/* Approved Players Section - Visible to all authenticated users */}
            <InscritosAprobados
              t={t}
              i18n={i18n}
              canManage={canManage}
              conClasificacion={conClasificacion}
              approvedEnrollments={approvedEnrollments}
              approvedCount={approvedCount}
              listaAMedias={ficha.listaAMedias}
              noVeANadie={ficha.noVeANadie}
              esStrokePlay={esStrokePlay}
              competition={competition}
              reparto={agendaLeida?.teamAssignment}
              sinHandicap={sinHandicap}
              hayVariasCategorias={ficha.hayVariasCategorias}
              canEditHandicap={ficha.canEditHandicap}
              editingHandicapId={editingHandicapId}
              handicapInput={handicapInput}
              setHandicapInput={setHandicapInput}
              savingHandicapId={savingHandicapId}
              revertingHandicapId={revertingHandicapId}
              {...handicaps}
              quitandoId={quitandoId}
              handleQuitar={cambios.handleQuitar}
              puedeVerSusBarras={puedeVerSusBarras}
              onAbrirBarras={setBarrasDe}
            />
            {/* Uno cada vez y con su id de llave: lo de otro no se mezcla */}
            {barrasDe && (
              <BarrasDelJugadorModal
                key={barrasDe.id}
                inscripcion={barrasDe}
                puedeCambiar={puedeCambiarSuBarra(barrasDe)}
                cerrada={terminada}
                conEquipos={!esStrokePlay}
                onClose={() => setBarrasDe(null)}
                onCambio={conSuGeneral(barrasDe.id)}
              />
            )}

            {/* Pending & Rejected Enrollments - Only visible to creator/admin */}
            {canManage && (
              <SolicitudesDeInscripcion
                competition={competition}
                enrollments={enrollments}
                t={t}
                i18n={i18n}
                isFull={isFull}
                handleApproveEnrollment={inscripciones.handleApproveEnrollment}
                handleRejectEnrollment={inscripciones.handleRejectEnrollment}
              />
            )}

            {/* Footer */}
            <footer className="flex flex-col gap-6 px-5 py-10 text-center">
              <p className="text-tinta-suave text-base font-normal leading-normal">
                {t('footer', { year: new Date().getFullYear() })}
              </p>
            </footer>
          </div>
        </div>
      </div>

      <EnrollmentRequestModal
        isOpen={showEnrollModal}
        onClose={() => setShowEnrollModal(false)}
        error={errorAlApuntarse}
        onConfirm={inscripciones.handleEnroll}
        isProcessing={isProcessing}
        pideGenero={generoParaApuntarse.falta}
        // Para marcar la barra habitual de su género (barras por campo)
        generoDelJugador={generoParaApuntarse.genero}
        // Sin hándicap no se entra en un Stableford o un Medal (FE #824, PR 5). Sin red
        // no se sabe (la copia del dispositivo no lo guarda): no se avisa (fase 3)
        faltaHandicap={esStrokePlay && faltaElHandicap(user, sinConfirmar)}
        // Las franjas, para elegir en el mismo paso (release social 3)
        franjas={ficha.franjasParaApuntarse}
        // Sin la agenda leída no hay franjas que elegir: no se deja enviar;
        // leyéndose, se dice; si falló, se puede volver a leer (code-review)
        franjasCargando={esStrokePlay && agendaLeida == null && !agendaFallo}
        franjasSinCargar={esStrokePlay && agendaLeida == null && agendaFallo}
        onReintentar={() => setVersionFranjas((n) => n + 1)}
        // Al cambiar de franja, fuera el error de la anterior
        onElegir={() => setErrorAlApuntarse(null)}
      />
      <BarrasPendientesModal
        campo={barrasPendientes.campo}
        guardando={barrasPendientes.guardando}
        aviso={barrasPendientes.aviso}
        onElegir={barrasPendientes.limpiarAviso}
        onGuardar={barrasPendientes.guardar}
        onSaltar={barrasPendientes.saltar}
        onClose={barrasPendientes.cerrar}
      />
    </div>
  );
};

export default CompetitionDetail;
