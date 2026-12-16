import {
  useState,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
} from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import HandicapInputPanel from './HandicapInputPanel';
import CourseStep from './CourseStep';
import ParticipantsStep from './ParticipantsStep';
import ScorersStep from './ScorersStep';
import SummaryStep from './SummaryStep';
import CabeceraDelAsistente from './CabeceraDelAsistente';
import AvisosDelAsistente from './AvisosDelAsistente';
import { useAvisoDelAsistente } from './useAvisoDelAsistente';
import { useBarrasDelCampo } from './useBarrasDelCampo';
import { useJugadoresDelBorrador } from './useJugadoresDelBorrador';
import { useAnotadoresDelBorrador } from './useAnotadoresDelBorrador';
import { useEnvioDelBorrador } from './useEnvioDelBorrador';
import { QuickMatchStartError } from '../../domain/value_objects/QuickMatchStartError';
import { useAjustesDelBorrador } from './useAjustesDelBorrador';
import {
  ajustesDelBorrador,
  peticionDelBorrador,
} from '../../utils/peticionDelBorrador';
import { useWhatsAppDelAsistente } from './useWhatsAppDelAsistente';
import ConfirmModal from '../modals/ConfirmModal';
import { alTocarElFondo } from '../ui/alTocarElFondo';

// Vive con la carga de tus partidas (`useBarrasDelCampo`); se sigue
// exportando desde aquí, que es donde se buscaba

/**
 * El asistente de partida rápida (FE #848): un BORRADOR local hasta «Confirmar
 * e iniciar», que crea la partida, la inicia y fija los hándicaps en una sola
 * petición. Crearla en el paso 1 dejaba una «Pendiente» a quien salía a medias.
 *
 * Los jugadores del borrador tienen la forma de los de una partida (para que
 * los pasos los pinten igual); `participantId` es el UserId de un registrado,
 * y uno local para un invitado. `profileHandicap` es el del perfil: si el
 * hándicap no se cambió, no viaja como override.
 *
 * Con `borrador` (repetir una partida, FE #1021) arranca relleno, en el paso
 * que diga, y enseña los avisos de lo que no se pudo copiar.
 *
 * Cada parte vive en su hook: el aviso (`useAvisoDelAsistente`), las barras
 * del campo (`useBarrasDelCampo`), los jugadores (`useJugadoresDelBorrador`),
 * los anotadores (`useAnotadoresDelBorrador`) y el envío
 * (`useEnvioDelBorrador`), igual que los ajustes del paso 1
 * (`useAjustesDelBorrador`). Aquí quedan el paso y lo que los une.
 */
const CreateQuickMatchModal = ({
  onClose,
  onStarted,
  currentUser,
  borrador = null,
}) => {
  const { t } = useTranslation('quickMatch');
  const { t: tComun } = useTranslation('common');
  const { t: tCampos } = useTranslation('golfCourses');
  const navigate = useNavigate();

  const copia = borrador?.inicial ?? null;
  const [step, setStep] = useState(borrador?.paso ?? 1);
  const ajustes = useAjustesDelBorrador(copia);
  const {
    mode,
    matchFormat,
    scoringFormat,
    selectedCourse,
    isFreePlay,
    capacity,
    isTeamFormat,
    isFoursomes,
  } = ajustes;
  // Lo que no se pudo copiar al repetir (FE #1021), hasta cerrar el asistente
  const avisosDelBorrador = borrador?.avisos ?? [];
  // Cada uno, solo en el paso donde se arregla: fuera de él ya no dice nada
  // útil, y seguía a la vista con lo descrito ya arreglado (`/code-review`)
  const avisosAlRepetir = avisosDelBorrador.filter(
    (aviso) => aviso.paso === step,
  );

  const { error, setError, quitaElAviso, ponElAviso, refDelAviso } =
    useAvisoDelAsistente();
  const {
    courseTees,
    courseFromRfeg,
    teesLoading,
    creatorTeeKey,
    setCreatorTeeKey,
    eligeCampo,
    barraDeAmigo,
  } = useBarrasDelCampo({
    selectedCourse,
    setSelectedCourse: ajustes.setSelectedCourse,
    copia,
    avisosDelBorrador,
    currentUser,
    error,
    setError,
  });

  // Lo que se guarda al invitar por WhatsApp: los ajustes del paso 1
  const ajustesDeLaPartida = () =>
    ajustesDelBorrador({
      creatorTeeKey,
      selectedCourse,
      isFreePlay,
      matchFormat,
      scoringFormat,
      matchName: ajustes.matchName,
      nombreSugerido: ajustes.nombreSugerido,
      allowancePercentage: ajustes.allowancePercentage,
      playMode: ajustes.playMode,
    });
  const whatsapp = useWhatsAppDelAsistente({
    ajustesDeLaPartida,
    campo: selectedCourse?.name ?? null,
  });
  // «Cancelar» con invitados por WhatsApp: se confirma (sus enlaces dejan de valer)
  const [confirmandoCancelar, setConfirmandoCancelar] = useState(false);
  const [cancelando, setCancelando] = useState(false);

  const jugadores = useJugadoresDelBorrador({
    copia,
    currentUser,
    step,
    setStep,
    selectedCourse,
    mode,
    matchFormat,
    isTeamFormat,
    capacity,
    courseTees,
    teesLoading,
    creatorTeeKey,
    setError,
    whatsapp,
  });
  const { participants, registeredParticipants, guestForm } = jugadores;
  // Con un invitado por WhatsApp, la partida está guardada con los ajustes
  // del paso 1: no se pueden cambiar (iniciar daría PENDING_SETTINGS_CHANGED)
  const conInvitadosPorWhatsApp = participants.some((p) => p.reservedForLink);
  const anotadores = useAnotadoresDelBorrador({
    copia,
    currentUser,
    participants,
    registeredParticipants,
    mode,
    matchFormat,
    isFoursomes,
    setStep,
    setError,
  });
  const { isProcessing, handleStart } = useEnvioDelBorrador({
    idFijo: whatsapp.idParaEmpezar(conInvitadosPorWhatsApp),
    // Con invitados por WhatsApp: sus confirmaciones en vuelo y lo que quedó
    // por quitar, antes; y un SLOT_NOT_CONFIRMED de un sitio que ya no está en
    // la lista se arregla quitándolo y reintentando una vez
    antesDeEmpezar: conInvitadosPorWhatsApp ? whatsapp.antesDeEmpezar : null,
    reintentaSi: async (err) =>
      conInvitadosPorWhatsApp &&
      err?.errorCode === QuickMatchStartError.SLOT_NOT_CONFIRMED &&
      whatsapp.antesDeEmpezar({
        enLaLista: participants
          .filter((p) => p.reservedForLink)
          .map((p) => p.participantId),
      }),
    armaLaPeticion: () =>
      peticionDelBorrador({
        participants,
        currentUserId: currentUser.id,
        creatorTeeKey,
        selectedCourse,
        isFreePlay,
        matchFormat,
        scoringFormat,
        matchName: ajustes.matchName,
        nombreSugerido: ajustes.nombreSugerido,
        allowancePercentage: ajustes.allowancePercentage,
        playMode: ajustes.playMode,
        scorerIds: anotadores.scorerIds,
      }),
    // Sin respuesta, la guardada quizá empezó: ni se borra ni se cambia
    quizaEmpezo: whatsapp.quizaEmpezo,
    empieza: whatsapp.empieza,
    noEmpezo: whatsapp.noEmpezo,
    // Valió un intento anterior (`deOtroIntento`): la guardada no empezó, y al
    // salir se borra
    onStarted: (id, { deOtroIntento = false } = {}) => {
      if (!deOtroIntento) whatsapp.empezo();
      onStarted(id);
    },
    t,
    ponElAviso,
  });

  // Sin nada guardado, cerrar es solo cerrar. Con la partida guardada para
  // WhatsApp, cancelar la borra (con sus sitios y sus enlaces): si ya hay
  // invitados, después de confirmarlo
  // Mandada a empezar y sin saber si empezó: cancelar no la puede borrar, y el
  // asistente sigue abierto con su aviso (comprobar las partidas)
  const avisaSiQuizaEmpezo = () => {
    if (!whatsapp.bloqueada()) return false;
    ponElAviso({ clave: 'create.errors.maybeStarted' });
    return true;
  };
  // Quien abrió la confirmación de cancelar: el foco vuelve a él al cerrarla
  const quienAbrioCancelar = useRef(null);
  const avisoDeCancelar = useRef(null);
  const handleClose = () => {
    if (avisaSiQuizaEmpezo()) return;
    if (conInvitadosPorWhatsApp) {
      setConfirmandoCancelar(true);
      return;
    }
    if (whatsapp.hayGuardada) whatsapp.borra().catch(() => {});
    onClose();
  };
  // Antes de pintar (con el asistente ya `inert` el navegador aún no ha movido
  // el foco): se apunta quién la abrió y el foco va al «Cancelar» del aviso,
  // no a lo que no tiene vuelta
  useLayoutEffect(() => {
    if (confirmandoCancelar) {
      quienAbrioCancelar.current = document.activeElement;
      avisoDeCancelar.current?.querySelector('button')?.focus();
      return;
    }
    const quien = quienAbrioCancelar.current;
    quienAbrioCancelar.current = null;
    if (quien?.isConnected) quien.focus();
  }, [confirmandoCancelar]);
  const cancelaDeVerdad = () => {
    if (avisaSiQuizaEmpezo()) {
      setConfirmandoCancelar(false);
      return;
    }
    setCancelando(true);
    whatsapp.borra().then(
      () => onClose(),
      () => {
        setCancelando(false);
        setConfirmandoCancelar(false);
        ponElAviso({ clave: 'create.errors.cancelFailed' });
      },
    );
  };
  // Empezar sin invitados por WhatsApp crea otra: la guardada sobra
  const handleStartConLaGuardada = () => {
    if (whatsapp.hayGuardada && !conInvitadosPorWhatsApp)
      whatsapp.borra().catch(() => {});
    return handleStart();
  };

  // Con lo de ahora (la confirmación de cancelar tiene su propio Escape)
  const alPulsarEscape = useEffectEvent(() => {
    if (!isProcessing && !confirmandoCancelar) handleClose();
  });
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') alPulsarEscape();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleRequestNewCourse = () => {
    handleClose();
    navigate('/creator/golf-courses/new');
  };

  return (
    // Tocar fuera cierra cuando cerraría Escape: no mientras se crea
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
      {...alTocarElFondo(!isProcessing && !confirmandoCancelar && handleClose)}
    >
      <div
        className="bg-fondo rounded-tarjeta border border-contorno w-full max-w-lg max-h-[90vh] overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-match-modal-title"
        // Con la confirmación de cancelar encima, el asistente no responde
        inert={confirmandoCancelar}
      >
        <CabeceraDelAsistente
          titulo={borrador ? t('create.repetir.titulo') : t('create.title')}
          pasoActual={step}
          t={t}
          etiquetaCerrar={tComun('close')}
          onClose={handleClose}
          isProcessing={isProcessing}
        />

        <AvisosDelAsistente
          error={error}
          refDelAviso={refDelAviso}
          avisosAlRepetir={avisosAlRepetir}
          t={t}
          tComun={tComun}
          tCampos={tCampos}
        />

        {step === 1 && (
          <CourseStep
            t={t}
            matchName={
              ajustes.nombreAMano ? ajustes.matchName : ajustes.nombreSugerido
            }
            nombreAMano={ajustes.nombreAMano && ajustes.matchName.trim() !== ''}
            onMatchNameChange={ajustes.cambiaElNombre}
            mode={mode}
            onModeChange={ajustes.handleModeChange}
            isFreePlay={isFreePlay}
            scoringFormat={scoringFormat}
            onScoringFormatChange={ajustes.setScoringFormat}
            matchFormat={matchFormat}
            onMatchFormatChange={ajustes.setMatchFormat}
            countryCode={currentUser?.country_code}
            selectedCourse={selectedCourse}
            onCourseSelect={eligeCampo}
            onRequestNewCourse={handleRequestNewCourse}
            courseTees={courseTees}
            courseFromRfeg={courseFromRfeg}
            creatorTeeKey={creatorTeeKey}
            generoDeQuienCrea={currentUser?.gender ?? null}
            allowanceAMano={
              ajustes.allowancePercentage !== ajustes.defaultAllowance
            }
            porcentajeCopiado={ajustes.porcentajeCopiado}
            onCreatorTeeKeyChange={(clave) => {
              setCreatorTeeKey(clave);
              quitaElAviso('create.course.errorTeeRequired');
            }}
            allowancePercentage={ajustes.allowancePercentage}
            onAllowanceChange={ajustes.cambiaElPorcentaje}
            playMode={ajustes.playMode}
            onPlayModeChange={ajustes.setPlayMode}
            isProcessing={isProcessing}
            teesLoading={teesLoading}
            onClose={handleClose}
            onNext={jugadores.handleCourseNext}
            bloqueado={conInvitadosPorWhatsApp}
          />
        )}

        {step === 2 && (
          <ParticipantsStep
            t={t}
            currentUser={currentUser}
            participants={participants}
            capacity={capacity}
            rosterFull={jugadores.rosterFull}
            isTeamFormat={isTeamFormat}
            isFreePlay={isFreePlay}
            selectedTeam={jugadores.selectedTeam}
            equiposLlenos={jugadores.equiposLlenos}
            equipoDelSitio={jugadores.equipoDelSitio}
            onSelectedTeamChange={(team) => {
              jugadores.setSelectedTeam(team);
              setError(null);
            }}
            participantTab={jugadores.participantTab}
            onParticipantTabChange={(pestana) => {
              if (pestana !== 'guest') jugadores.cierraElDeWhatsApp();
              jugadores.setParticipantTab(pestana);
            }}
            availableFriends={jugadores.availableFriends}
            courseTees={courseTees}
            barraDeAmigo={barraDeAmigo}
            onAddFriend={jugadores.handleAddFriend}
            guestForm={guestForm}
            onGuestFirstNameChange={jugadores.handleGuestFirstNameChange}
            onGuestLastNameChange={jugadores.handleGuestLastNameChange}
            onGuestReservedChange={jugadores.handleGuestReservedChange}
            sinBarrasParaWhatsApp={jugadores.sinBarrasParaWhatsApp}
            onGuestFromContacts={jugadores.handleGuestFromContacts}
            estadoDeWhatsApp={whatsapp.sitio?.estado ?? null}
            demasiadasDeWhatsApp={Boolean(whatsapp.sitio?.demasiadas)}
            topeDelDiaDeWhatsApp={Boolean(whatsapp.sitio?.topeDelDia)}
            idDeLaPartidaGuardada={whatsapp.idGuardada}
            mensajeDeWhatsApp={whatsapp.mensajeDe}
            onRetryWhatsApp={jugadores.reintentaElDeWhatsApp}
            onAddGuest={jugadores.handleAddGuest}
            onOpenGuestHandicapPanel={() =>
              jugadores.setShowGuestHandicapPanel(true)
            }
            guestTeeKey={jugadores.guestTeeKey}
            onGuestTeeKeyChange={(clave) => {
              jugadores.setGuestTeeKey(clave);
              quitaElAviso('create.participants.errorTeeRequired');
            }}
            onRemoveParticipant={jugadores.handleRemoveParticipant}
            isProcessing={isProcessing}
            onBack={jugadores.handleBackToCourse}
            onClose={handleClose}
            onNext={() => {
              jugadores.cierraElDeWhatsApp();
              anotadores.goToScorers();
            }}
          />
        )}

        {step === 3 && (
          <ScorersStep
            t={t}
            registeredParticipants={registeredParticipants}
            currentUser={currentUser}
            scorerIds={anotadores.scorerIds}
            onToggleScorer={anotadores.toggleScorer}
            isFoursomes={isFoursomes}
            rivalCanScore={anotadores.rivalCanScore()}
            partnerCanScore={anotadores.partnerCanScore()}
            onChooseScoringSides={anotadores.eligeParejas}
            isProcessing={isProcessing}
            onBack={anotadores.handleBackToParticipants}
            onClose={handleClose}
            onNext={anotadores.goToSummary}
          />
        )}

        {step === 4 && (
          <SummaryStep
            t={t}
            selectedCourse={selectedCourse}
            isFreePlay={isFreePlay}
            scoringFormat={scoringFormat}
            matchFormat={matchFormat}
            allowancePercentage={ajustes.allowancePercentage}
            playMode={ajustes.playMode}
            courseTees={courseTees}
            participants={participants}
            currentUser={currentUser}
            isTeamFormat={isTeamFormat}
            onEditHandicap={jugadores.setEditingHandicapParticipant}
            isProcessing={isProcessing}
            registeredParticipants={registeredParticipants}
            scorerIds={anotadores.scorerIds}
            onBack={anotadores.handleBackToScorers}
            onClose={handleClose}
            onStart={handleStartConLaGuardada}
          />
        )}
      </div>

      <div ref={avisoDeCancelar}>
        <ConfirmModal
          isOpen={confirmandoCancelar}
          title={t('create.cancelWithWhatsApp.title')}
          message={t('create.cancelWithWhatsApp.body')}
          confirmText={t('create.cancelWithWhatsApp.confirm')}
          isDestructive
          isLoading={cancelando}
          onConfirm={cancelaDeVerdad}
          onCancel={() => setConfirmandoCancelar(false)}
        />
      </div>

      {jugadores.showGuestHandicapPanel && (
        <HandicapInputPanel
          label={t('create.participants.guestHandicap')}
          value={guestForm.handicap ? Number(guestForm.handicap) : null}
          onClose={() => jugadores.setShowGuestHandicapPanel(false)}
          onConfirm={jugadores.handleConfirmGuestHandicap}
        />
      )}

      {jugadores.editingHandicapParticipant && (
        <HandicapInputPanel
          label={jugadores.editingHandicapParticipant.name}
          value={jugadores.editingHandicapParticipant.handicap}
          onClose={() => jugadores.setEditingHandicapParticipant(null)}
          onConfirm={jugadores.handleConfirmParticipantHandicap}
        />
      )}
    </div>
  );
};

export default CreateQuickMatchModal;
