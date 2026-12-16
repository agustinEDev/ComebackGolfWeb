import { useEffect, useRef, useState } from 'react';
import { nombreVisible } from '../../utils/nombreVisible';
import {
  jugadorInvitado,
  jugadorRegistrado,
} from '../../utils/jugadoresDelAsistente';
import {
  NO_TEE_KEY,
  initialGuestForm,
  parseTeeKey,
  teeKey,
} from './createQuickMatchModalConstants';
import { leeTodosLosAmigos } from './leeTodosLosAmigos';
import { Team } from '../../domain/value_objects/Team';
import { QuickMatchMode } from '../../domain/value_objects/QuickMatchMode';

// Con qué campo y formato se hizo la plantilla: volver al paso 1 sin
// cambiarlos la conserva (Agustín, 3 nov 2026); cambiarlos la vacía
const plantillaCopiada = (copia) =>
  copia?.participants?.length
    ? {
        campo: copia.selectedCourse?.id,
        mode: copia.mode,
        matchFormat: copia.matchFormat,
      }
    : null;

const esLaMismaPlantilla = (misma, plantilla) =>
  misma.campo === plantilla.campo &&
  misma.mode === plantilla.mode &&
  (plantilla.mode === QuickMatchMode.FREE_PLAY ||
    misma.matchFormat === plantilla.matchFormat);

// Por qué no se puede pasar del paso 1, o `null`
const faltaEnElPasoUno = ({
  selectedCourse,
  teesLoading,
  courseTees,
  creatorTeeKey,
}) => {
  if (!selectedCourse) return 'create.course.errorCourseRequired';
  if (teesLoading) return 'create.course.errorTeeRequired';
  const creatorTeeIsValid = courseTees.some(
    (tee) => teeKey(tee.color, tee.gender) === creatorTeeKey,
  );
  if (courseTees.length > 0 && !creatorTeeIsValid)
    return 'create.course.errorTeeRequired';
  return null;
};

// Vacío, un registrado juega con el de su perfil —el servidor no tiene «sin
// hándicap» para él—, así que es eso lo que se enseña; un invitado, sin él
const conHandicap = (p, newHandicap) => ({
  ...p,
  handicap:
    newHandicap === null && !p.isGuest ? p.profileHandicap : newHandicap,
});

/**
 * Los jugadores del borrador de partida rápida (paso 2): la plantilla que se
 * empieza al salir del paso 1, los amigos que se pueden añadir, el formulario
 * del invitado y los teclados de hándicap.
 *
 * El paso, el campo, el formato, las barras y el aviso son del asistente y
 * llegan de fuera: aquí solo se leen (y se avanza o vuelve de paso).
 */
export const useJugadoresDelBorrador = ({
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
  whatsapp = null,
}) => {
  const [participants, setParticipants] = useState(copia?.participants ?? []);
  const plantillaDe = useRef(plantillaCopiada(copia));
  const [participantTab, setParticipantTab] = useState('friends');
  const [friends, setFriends] = useState([]);
  const [selectedTeam, setSelectedTeam] = useState(Team.A);
  // En parejas, el equipo del sitio preparado por WhatsApp (ocupa plaza en el
  // servidor) y el elegido antes de cambiarlo por estar lleno
  const [equipoDelSitio, setEquipoDelSitio] = useState(null);
  const [equipoAntes, setEquipoAntes] = useState(null);
  const [guestTeeKey, setGuestTeeKey] = useState(NO_TEE_KEY);
  const [guestForm, setGuestForm] = useState(initialGuestForm);
  // Which participant's handicap keypad is open (step 4 summary), or null when closed.
  const [editingHandicapParticipant, setEditingHandicapParticipant] =
    useState(null);
  // Whether the guest-form handicap keypad (step 2) is open.
  const [showGuestHandicapPanel, setShowGuestHandicapPanel] = useState(false);

  useEffect(() => {
    if (step !== 2 || !currentUser?.id) return undefined;
    // Todos, de 100 en 100 (el máximo del servidor): con los 20 de por
    // defecto, a quien tiene más amigos le faltaban en la lista. Al salir
    // del paso, lo que llegue tarde ya no se pinta: ir y volver rápido no
    // deja que una lectura vieja pise la nueva
    let vigente = true;
    leeTodosLosAmigos(currentUser.id)
      .then((amigos) => vigente && setFriends(amigos))
      .catch(() => vigente && setFriends([]));
    return () => {
      vigente = false;
    };
  }, [step, currentUser?.id]);

  const rosterFull = participants.length >= capacity;
  const registeredParticipants = participants.filter((p) => !p.isGuest);
  const availableFriends = friends.filter(
    (f) => !participants.some((p) => p.userId === f.otherUserId),
  );

  const handleCourseNext = () => {
    const falta = faltaEnElPasoUno({
      selectedCourse,
      teesLoading,
      courseTees,
      creatorTeeKey,
    });
    if (falta) {
      setError(falta);
      return;
    }
    setError(null);
    const { color, teeGender } = parseTeeKey(creatorTeeKey);
    const plantilla = { campo: selectedCourse.id, mode, matchFormat };
    const misma = plantillaDe.current;
    if (
      misma &&
      participants.length > 0 &&
      esLaMismaPlantilla(misma, plantilla)
    ) {
      // La misma plantilla: se conserva, con la barra que quien crea haya
      // podido cambiar en este paso
      setParticipants((prev) =>
        prev.map((p) =>
          p.userId === currentUser.id ? { ...p, color, teeGender } : p,
        ),
      );
      setStep(2);
      return;
    }
    plantillaDe.current = plantilla;
    // Quien crea, el primero, con su hándicap del perfil y su salida
    setParticipants([
      jugadorRegistrado({
        userId: currentUser.id,
        name: nombreVisible(currentUser),
        handicap: currentUser?.handicap ?? null,
        team: isTeamFormat ? Team.A : null,
        color,
        teeGender,
      }),
    ]);
    setStep(2);
  };

  // La salida llega del panel que abre el + del propio amigo, así que ya no
  // hace falta guardarla por amigo mientras se decide: se elige y se añade en
  // el mismo gesto.
  // El equipo elegido ya tiene a los suyos: lo diría el servidor al confirmar,
  // pero aquí se puede arreglar en el momento
  const enElEquipo = (equipo) =>
    participants.filter((p) => p.team === equipo).length;
  const equipoLleno = (equipo) =>
    isTeamFormat && enElEquipo(equipo) >= capacity / 2;
  const teamIsFull = () => equipoLleno(selectedTeam);
  // En parejas, el sitio por WhatsApp se prepara en un equipo con plaza (la
  // API lo exige): el de menos jugadores (a la par, el A); los dos llenos, null
  const equipoConPlaza = () => {
    const conPlaza = [Team.A, Team.B].filter((e) => !equipoLleno(e));
    if (conPlaza.length < 2) return conPlaza[0] ?? null;
    return enElEquipo(Team.B) < enElEquipo(Team.A) ? Team.B : Team.A;
  };
  // El equipo que ocupa el sitio por WhatsApp: ninguno si la preparación
  // falló antes de reservarlo (si se reservó y falló su enlace, lo ocupa)
  const sitioDeWhatsApp = whatsapp?.sitio;
  const suSitioOcupa =
    sitioDeWhatsApp?.estado === 'fallo' && !sitioDeWhatsApp.reservado
      ? null
      : equipoDelSitio;
  // Con el sitio preparado por WhatsApp, que también ocupa plaza
  const llenoConElSitio = (equipo) =>
    isTeamFormat &&
    enElEquipo(equipo) + (suSitioOcupa === equipo ? 1 : 0) >= capacity / 2;
  // El del sitio por WhatsApp: el elegido, salvo que esté lleno
  const equipoParaWhatsApp = () =>
    equipoLleno(selectedTeam) ? equipoConPlaza() : selectedTeam;

  const handleAddFriend = (friend, friendTeeKeyValue) => {
    if (
      courseTees.length > 0 &&
      (!friendTeeKeyValue || friendTeeKeyValue === NO_TEE_KEY)
    ) {
      setError('create.participants.errorTeeRequired');
      return;
    }
    if (teamIsFull()) {
      setError('create.participants.errorTeamFull');
      return;
    }
    setError(null);
    const { color, teeGender } = parseTeeKey(friendTeeKeyValue ?? NO_TEE_KEY);
    setParticipants((prev) => [
      ...prev,
      jugadorRegistrado({
        userId: friend.otherUserId,
        name: friend.otherUserName,
        handicap: friend.otherUserHandicap ?? null,
        team: isTeamFormat ? selectedTeam : null,
        color,
        teeGender,
      }),
    ]);
  };

  // Al corregirlo, el aviso de nombre en blanco ya no tiene razón de ser
  const handleGuestFirstNameChange = (value) => {
    setError(null);
    setGuestForm((g) => ({ ...g, firstName: value }));
  };
  const handleGuestLastNameChange = (value) => {
    setError(null);
    setGuestForm((g) => ({ ...g, lastName: value }));
  };

  const sinBarrasParaWhatsApp = courseTees.length === 0;

  // «Invitar por WhatsApp» (un sitio con su enlace personal, ADR-067) o
  // «Añadir a mano»: basta el nombre, como en la API
  // Abrir el de WhatsApp prepara su sitio por detrás; volver a mano, lo quita
  // Al cerrar el de WhatsApp sin enviar: el sitio ya no ocupa plaza, y el
  // equipo que se cambió por estar lleno vuelve al que estaba elegido
  const sueltaElSitio = () => {
    setEquipoDelSitio(null);
    if (equipoAntes) setSelectedTeam(equipoAntes);
    setEquipoAntes(null);
  };

  // El equipo del sitio por WhatsApp, en parejas: el elegido si tiene plaza;
  // si no, otro con plaza, y queda elegido. Sin plaza en ninguno, `undefined`
  const eligeElEquipoDelSitio = () => {
    if (!isTeamFormat) return null;
    const equipo = equipoParaWhatsApp();
    if (!equipo) return undefined;
    if (equipo !== selectedTeam) {
      setEquipoAntes((antes) => antes ?? selectedTeam);
      setSelectedTeam(equipo);
    }
    setEquipoDelSitio(equipo);
    return equipo;
  };

  const handleGuestReservedChange = (reserved) => {
    // Su sitio lleva la barra: sin barras en el campo, no hay WhatsApp
    if (reserved && sinBarrasParaWhatsApp) return;
    if (!reserved) {
      setError(null);
      setGuestForm((g) => ({ ...g, reserved }));
      whatsapp?.cierra();
      sueltaElSitio();
      return;
    }
    // Sin el de WhatsApp (no debería pasar) no se toca nada más
    if (!whatsapp) {
      setError(null);
      setGuestForm((g) => ({ ...g, reserved }));
      return;
    }
    // En parejas, con su equipo con plaza (el formulario deja cambiarlo: la
    // confirmación manda el elegido). Sin plaza en ninguno, ni se abre
    const equipo = eligeElEquipoDelSitio();
    if (equipo === undefined) return;
    setError(null);
    setGuestForm((g) => ({ ...g, reserved }));
    whatsapp.abre(
      participants.some((p) => p.reservedForLink),
      equipo,
    );
  };

  /** «Reintentar» el de WhatsApp, con el equipo de ahora del formulario. */
  const reintentaElDeWhatsApp = () => {
    const equipo = eligeElEquipoDelSitio();
    if (equipo === undefined) return;
    whatsapp?.reintenta(
      participants.some((p) => p.reservedForLink),
      equipo,
    );
  };

  // Salir del formulario de WhatsApp sin enviar (otra pestaña, otro paso): su
  // sitio se quita y el formulario vuelve a «a mano»
  const cierraElDeWhatsApp = () => {
    if (!guestForm.reserved) return;
    setGuestForm((g) => ({ ...g, reserved: false }));
    whatsapp?.cierra();
    sueltaElSitio();
  };

  // Un contacto de la agenda (Chrome de Android): solo su nombre
  const handleGuestFromContacts = ({ firstName, lastName }) => {
    setError(null);
    setGuestForm((g) => ({ ...g, firstName, lastName }));
  };

  // Por qué no se puede añadir al invitado, o `null`
  const faltaEnElInvitado = (firstName, lastName) => {
    // Solo espacios pasan el `required` del navegador: se dice, no se calla
    // Un hueco solo necesita el nombre: el aviso pide solo eso
    if (guestForm.reserved && !firstName)
      return 'create.participants.errorReservedName';
    if (!firstName || (!lastName && !guestForm.reserved))
      return 'create.participants.errorGuestName';
    // También un invitado por WhatsApp: su barra la pone quien crea y es fija
    // (ADR-067); la API la exige aunque el campo no tenga barras que elegir
    if (
      (courseTees.length > 0 || guestForm.reserved) &&
      guestTeeKey === NO_TEE_KEY
    )
      return 'create.participants.errorTeeRequired';
    if (teamIsFull()) return 'create.participants.errorTeamFull';
    return null;
  };

  const handleAddGuest = (e) => {
    e.preventDefault();
    const firstName = guestForm.firstName.trim();
    const lastName = guestForm.lastName.trim();
    const falta = faltaEnElInvitado(firstName, lastName);
    if (falta) {
      setError(falta);
      return;
    }
    setError(null);
    const { color, teeGender } = parseTeeKey(guestTeeKey);
    const team = isTeamFormat ? selectedTeam : null;
    const nuevo = jugadorInvitado({
      firstName,
      lastName: lastName || null,
      handicap: guestForm.handicap.trim() ? Number(guestForm.handicap) : null,
      team,
      color,
      teeGender,
      reservedForLink: guestForm.reserved,
    });
    if (guestForm.reserved) {
      // «Añadir y enviar»: WhatsApp se abre en este mismo toque, y su sitio
      // pasa a ser el del invitado. Si luego no se pudo confirmar, fuera
      const suSitio = whatsapp?.envia(
        {
          firstName,
          lastName: lastName || null,
          teeColor: color,
          teeGender,
          team,
        },
        (fuera) =>
          setParticipants((prev) =>
            prev.filter((p) => p.participantId !== fuera),
          ),
      );
      if (!suSitio) return;
      nuevo.participantId = suSitio;
      nuevo.handicap = null;
      // Ya es un jugador de la lista: el equipo elegido se queda
      setEquipoDelSitio(null);
      setEquipoAntes(null);
    }
    setParticipants((prev) => [...prev, nuevo]);
    setGuestForm(initialGuestForm);
    setGuestTeeKey(NO_TEE_KEY);
  };

  const handleRemoveParticipant = (participantId) => {
    setError(null);
    // Un invitado por WhatsApp sale también de la partida guardada: su enlace
    // deja de valer
    if (
      participants.some(
        (p) => p.participantId === participantId && p.reservedForLink,
      )
    )
      whatsapp?.quita(participantId);
    // Los anotadores se ajustan al entrar en el paso 3 (`goToScorers`)
    setParticipants((prev) =>
      prev.filter((p) => p.participantId !== participantId),
    );
  };

  // Volver a elegir campo o formato deja la plantilla sin sentido (equipos,
  // salidas): si se cambia alguno, se empieza de nuevo al avanzar otra vez;
  // si no, se conserva (`handleCourseNext`, 3 nov 2026)
  const handleBackToCourse = () => {
    setError(null);
    cierraElDeWhatsApp();
    setGuestTeeKey(NO_TEE_KEY);
    setGuestForm(initialGuestForm);
    setStep(1);
  };

  // El de un invitado por WhatsApp no se edita: su sitio no lleva hándicap,
  // juega con el de su perfil (decisión conservadora, 16 dic 2026)
  const handleConfirmParticipantHandicap = (newHandicap) => {
    const { participantId } = editingHandicapParticipant;
    setEditingHandicapParticipant(null);
    setParticipants((prev) =>
      prev.map((p) =>
        p.participantId === participantId && !p.reservedForLink
          ? conHandicap(p, newHandicap)
          : p,
      ),
    );
  };

  const handleConfirmGuestHandicap = (newHandicap) => {
    setGuestForm((g) => ({
      ...g,
      handicap: newHandicap === null ? '' : String(newHandicap),
    }));
    setShowGuestHandicapPanel(false);
  };

  return {
    participants,
    rosterFull,
    registeredParticipants,
    availableFriends,
    participantTab,
    setParticipantTab,
    selectedTeam,
    setSelectedTeam,
    // Lleno, no se puede elegir: cuenta también el sitio preparado
    equiposLlenos: {
      [Team.A]: llenoConElSitio(Team.A),
      [Team.B]: llenoConElSitio(Team.B),
    },
    reintentaElDeWhatsApp,
    // Su equipo se puede elegir aunque esté lleno por su propio sitio
    equipoDelSitio: suSitioOcupa,
    guestForm,
    guestTeeKey,
    setGuestTeeKey,
    editingHandicapParticipant,
    setEditingHandicapParticipant,
    showGuestHandicapPanel,
    setShowGuestHandicapPanel,
    handleCourseNext,
    handleAddFriend,
    handleGuestFirstNameChange,
    handleGuestLastNameChange,
    handleGuestReservedChange,
    sinBarrasParaWhatsApp,
    handleGuestFromContacts,
    cierraElDeWhatsApp,
    handleAddGuest,
    handleRemoveParticipant,
    handleBackToCourse,
    handleConfirmParticipantHandicap,
    handleConfirmGuestHandicap,
  };
};
