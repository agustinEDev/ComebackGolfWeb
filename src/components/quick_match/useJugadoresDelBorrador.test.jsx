import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useState } from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useJugadoresDelBorrador } from './useJugadoresDelBorrador';
import { peticionDelBorrador } from '../../utils/peticionDelBorrador';

/**
 * Los jugadores del borrador (paso 2):
 *
 *   #   caso                                                    | qué pasa
 *   ----|-------------------------------------------------------|------------------------------
 *   J1  avanzar sin campo / con las barras cargando / sin barra | el aviso de cada uno; no avanza
 *   J2  avanzar bien                                          | quien crea, primero, con su barra
 *   J3  volver y avanzar sin cambiar campo ni formato          | se conserva, con su barra nueva
 *   J4  volver y cambiar el formato                            | se empieza de nuevo
 *   J5  añadir amigo sin barra / con su equipo lleno           | aviso; no entra
 *   J6  invitado con nombre en blanco                          | aviso de nombre
 *   J7  invitado bien                                          | entra y el formulario se vacía
 *   J8  en el paso 2, los amigos (menos los ya añadidos)       | leeTodosLosAmigos
 *   J9  hándicap vacío de un registrado                        | el de su perfil
 *   J10 2 → 3 → 2 rápido y las lecturas llegan al revés         | se queda la última
 *   J11 hueco para el enlace con solo el nombre                | entra reservado, con su nombre
 *   J12 invitado normal sin apellidos                          | aviso de nombre, como siempre
 *   J13 hueco para el enlace sin nombre                        | pide solo el nombre
 *   J14 hueco para el enlace sin barra                         | aviso de la barra, como un invitado
 *                                                             | (Agustín, 12 dic 2026)
 *   J15 invitado normal sin barra                              | aviso de la barra, como siempre
 */
const mockLeeTodosLosAmigos = vi.fn();
vi.mock('./leeTodosLosAmigos', () => ({
  leeTodosLosAmigos: (...a) => mockLeeTodosLosAmigos(...a),
}));

const yo = { id: 'u1', firstName: 'Yo', lastName: 'Mismo', handicap: 10 };
const TEES = [{ color: 'YELLOW', gender: 'MALE' }];
const campo = { id: 'gc-a', name: 'Campo A' };

const useConJugadores = (inicial = {}) => {
  const [step, setStep] = useState(inicial.step ?? 1);
  const [opciones, setOpciones] = useState({
    selectedCourse: campo,
    mode: 'MATCH_PLAY',
    matchFormat: 'SINGLES',
    isTeamFormat: false,
    capacity: 2,
    courseTees: TEES,
    teesLoading: false,
    creatorTeeKey: 'YELLOW|MALE',
    ...inicial,
  });
  const [error, setError] = useState(null);
  const jugadores = useJugadoresDelBorrador({
    copia: null,
    currentUser: yo,
    step,
    setStep,
    setError,
    ...opciones,
  });
  return { ...jugadores, step, setStep, error, setOpciones };
};

const evento = { preventDefault: () => {} };

// El de WhatsApp del asistente, de mentira: `envia` devuelve el id de su sitio
const conWhatsApp = (sitio = 'sitio-1') => ({
  abre: vi.fn(),
  cierra: vi.fn(),
  quita: vi.fn(),
  envia: vi.fn(() => sitio),
});

describe('useJugadoresDelBorrador', () => {
  beforeEach(() => {
    mockLeeTodosLosAmigos.mockReset();
    mockLeeTodosLosAmigos.mockResolvedValue([]);
  });

  it.each([
    [{ selectedCourse: null }, 'create.course.errorCourseRequired'],
    [{ teesLoading: true }, 'create.course.errorTeeRequired'],
    [{ creatorTeeKey: '' }, 'create.course.errorTeeRequired'],
  ])('J1: %o no deja avanzar (%s)', (opciones, aviso) => {
    const { result } = renderHook(() => useConJugadores(opciones));
    act(() => result.current.handleCourseNext());
    expect(result.current.error).toBe(aviso);
    expect(result.current.step).toBe(1);
    expect(result.current.participants).toEqual([]);
  });

  it('J1b: un campo sin barras deja avanzar sin barra', () => {
    const { result } = renderHook(() =>
      useConJugadores({ courseTees: [], creatorTeeKey: '' }),
    );
    act(() => result.current.handleCourseNext());
    expect(result.current.step).toBe(2);
  });

  it('J2: avanzar pone a quien crea, con su hándicap y su barra', () => {
    const { result } = renderHook(() => useConJugadores());
    act(() => result.current.handleCourseNext());
    expect(result.current.step).toBe(2);
    expect(result.current.error).toBeNull();
    expect(result.current.participants).toEqual([
      expect.objectContaining({
        userId: 'u1',
        handicap: 10,
        team: null,
        color: 'YELLOW',
        teeGender: 'MALE',
      }),
    ]);
  });

  it('J3: volver y avanzar igual conserva la plantilla, con la barra nueva', () => {
    const { result } = renderHook(() => useConJugadores());
    act(() => result.current.handleCourseNext());
    act(() =>
      result.current.handleAddFriend(
        { otherUserId: 'u2', otherUserName: 'Luis', otherUserHandicap: 5 },
        'YELLOW|MALE',
      ),
    );
    act(() => result.current.handleBackToCourse());
    expect(result.current.step).toBe(1);
    act(() =>
      result.current.setOpciones((o) => ({
        ...o,
        courseTees: [...TEES, { color: 'WHITE', gender: 'MALE' }],
        creatorTeeKey: 'WHITE|MALE',
      })),
    );
    act(() => result.current.handleCourseNext());
    expect(result.current.participants.map((p) => p.userId)).toEqual([
      'u1',
      'u2',
    ]);
    expect(result.current.participants[0].color).toBe('WHITE');
  });

  it('J4: con otro formato, la plantilla empieza de nuevo', () => {
    const { result } = renderHook(() => useConJugadores());
    act(() => result.current.handleCourseNext());
    act(() =>
      result.current.handleAddFriend(
        { otherUserId: 'u2', otherUserName: 'Luis' },
        'YELLOW|MALE',
      ),
    );
    act(() => result.current.handleBackToCourse());
    act(() =>
      result.current.setOpciones((o) => ({
        ...o,
        matchFormat: 'FOURBALL',
        capacity: 4,
        isTeamFormat: true,
      })),
    );
    act(() => result.current.handleCourseNext());
    expect(result.current.participants).toHaveLength(1);
    expect(result.current.participants[0].team).toBe('A');
  });

  it('J5: un amigo sin barra, o con su equipo lleno, no entra', () => {
    const { result } = renderHook(() =>
      useConJugadores({
        matchFormat: 'FOURBALL',
        capacity: 4,
        isTeamFormat: true,
      }),
    );
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleAddFriend({ otherUserId: 'u2' }, ''));
    expect(result.current.error).toBe('create.participants.errorTeeRequired');
    act(() =>
      result.current.handleAddFriend(
        { otherUserId: 'u2', otherUserName: 'Luis' },
        'YELLOW|MALE',
      ),
    );
    expect(result.current.error).toBeNull();
    // El equipo A (el de quien crea) ya tiene a sus dos
    act(() =>
      result.current.handleAddFriend(
        { otherUserId: 'u3', otherUserName: 'Eva' },
        'YELLOW|MALE',
      ),
    );
    expect(result.current.error).toBe('create.participants.errorTeamFull');
    expect(result.current.participants).toHaveLength(2);
    expect(result.current.rosterFull).toBe(false);
  });

  it('J6: un invitado con el nombre en blanco no entra', () => {
    const { result } = renderHook(() => useConJugadores());
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestFirstNameChange('   '));
    act(() => result.current.handleGuestLastNameChange('Gil'));
    act(() => result.current.handleAddGuest(evento));
    expect(result.current.error).toBe('create.participants.errorGuestName');
    expect(result.current.participants).toHaveLength(1);
  });

  it('J7: un invitado bien entra y el formulario se vacía', () => {
    const { result } = renderHook(() => useConJugadores());
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestFirstNameChange(' Ana '));
    act(() => result.current.handleGuestLastNameChange('Gil'));
    act(() => result.current.handleAddGuest(evento));
    expect(result.current.error).toBe('create.participants.errorTeeRequired');
    act(() => result.current.setGuestTeeKey('YELLOW|MALE'));
    act(() => result.current.handleConfirmGuestHandicap(12.5));
    act(() => result.current.handleAddGuest(evento));
    expect(result.current.error).toBeNull();
    expect(result.current.participants[1]).toEqual(
      expect.objectContaining({
        isGuest: true,
        firstName: 'Ana',
        lastName: 'Gil',
        handicap: 12.5,
        color: 'YELLOW',
      }),
    );
    expect(result.current.guestForm.firstName).toBe('');
    expect(result.current.guestTeeKey).toBe('');
    expect(result.current.rosterFull).toBe(true);
    expect(result.current.registeredParticipants).toHaveLength(1);

    act(() =>
      result.current.handleRemoveParticipant(
        result.current.participants[1].participantId,
      ),
    );
    expect(result.current.participants).toHaveLength(1);
  });

  it('J11: por WhatsApp, abrir prepara su sitio y «Añadir y enviar» lo envía con su nombre y su barra', () => {
    const whatsapp = conWhatsApp();
    const { result } = renderHook(() => useConJugadores({ whatsapp }));
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestReservedChange(true));
    expect(whatsapp.abre).toHaveBeenCalledWith(false, null);
    act(() => result.current.handleGuestFirstNameChange(' Juan '));
    act(() => result.current.setGuestTeeKey('YELLOW|MALE'));
    act(() => result.current.handleAddGuest(evento));
    expect(result.current.error).toBeNull();
    expect(whatsapp.envia).toHaveBeenCalledWith(
      {
        firstName: 'Juan',
        lastName: null,
        teeColor: 'YELLOW',
        teeGender: 'MALE',
        team: null,
      },
      expect.any(Function),
    );
    expect(result.current.participants[1]).toEqual(
      expect.objectContaining({
        participantId: 'sitio-1',
        isGuest: true,
        reservedForLink: true,
        firstName: 'Juan',
        lastName: null,
        name: 'Juan',
        handicap: null,
      }),
    );
    // El formulario vuelve a ser el de a mano
    expect(result.current.guestForm.reserved).toBe(false);
  });

  it('J11c: con su sitio aún sin preparar no se añade nada', () => {
    const whatsapp = { ...conWhatsApp(), envia: vi.fn(() => null) };
    const { result } = renderHook(() => useConJugadores({ whatsapp }));
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestReservedChange(true));
    act(() => result.current.handleGuestFirstNameChange('Juan'));
    act(() => result.current.setGuestTeeKey('YELLOW|MALE'));
    act(() => result.current.handleAddGuest(evento));
    expect(result.current.participants).toHaveLength(1);
    expect(result.current.guestForm.reserved).toBe(true);
  });

  it('J11d: si no se pudo confirmar su sitio, sale de la lista', () => {
    const whatsapp = conWhatsApp();
    const { result } = renderHook(() => useConJugadores({ whatsapp }));
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestReservedChange(true));
    act(() => result.current.handleGuestFirstNameChange('Juan'));
    act(() => result.current.setGuestTeeKey('YELLOW|MALE'));
    act(() => result.current.handleAddGuest(evento));
    expect(result.current.participants).toHaveLength(2);
    const alFallar = whatsapp.envia.mock.calls[0][1];
    act(() => alFallar('sitio-1'));
    expect(result.current.participants).toHaveLength(1);
  });

  it('J11e: quitar de la lista a un invitado por WhatsApp quita su sitio; a uno a mano, no', () => {
    const whatsapp = conWhatsApp();
    const { result } = renderHook(() => useConJugadores({ whatsapp }));
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestReservedChange(true));
    act(() => result.current.handleGuestFirstNameChange('Juan'));
    act(() => result.current.setGuestTeeKey('YELLOW|MALE'));
    act(() => result.current.handleAddGuest(evento));
    act(() => result.current.handleRemoveParticipant('sitio-1'));
    expect(whatsapp.quita).toHaveBeenCalledWith('sitio-1');
    expect(result.current.participants).toHaveLength(1);
  });

  it('J11f: volver a mano, o salir del formulario, quita su sitio', () => {
    const whatsapp = conWhatsApp();
    const { result } = renderHook(() => useConJugadores({ whatsapp }));
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestReservedChange(true));
    act(() => result.current.handleGuestReservedChange(false));
    expect(whatsapp.cierra).toHaveBeenCalledTimes(1);
    act(() => result.current.handleGuestReservedChange(true));
    act(() => result.current.cierraElDeWhatsApp());
    expect(whatsapp.cierra).toHaveBeenCalledTimes(2);
    expect(result.current.guestForm.reserved).toBe(false);
    // Sin el formulario abierto no hay nada que cerrar
    act(() => result.current.cierraElDeWhatsApp());
    expect(whatsapp.cierra).toHaveBeenCalledTimes(2);
  });

  it('J16: de la agenda, solo el nombre: ningún teléfono en el formulario, la fila ni la petición', () => {
    const whatsapp = conWhatsApp();
    const { result } = renderHook(() => useConJugadores({ whatsapp }));
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestReservedChange(true));
    act(() =>
      result.current.handleGuestFromContacts({
        firstName: 'Juan',
        lastName: 'Pérez',
        telefono: '+34 600',
      }),
    );
    expect(result.current.guestForm).toEqual(
      expect.objectContaining({ firstName: 'Juan', lastName: 'Pérez' }),
    );
    expect(result.current.guestForm).not.toHaveProperty('telefono');
    act(() => result.current.setGuestTeeKey('YELLOW|MALE'));
    act(() => result.current.handleAddGuest(evento));
    expect(whatsapp.envia.mock.calls[0][0]).not.toHaveProperty('telefono');
    expect(result.current.participants[1]).not.toHaveProperty('telefono');
    const peticion = peticionDelBorrador({
      participants: result.current.participants,
      currentUserId: 'u1',
      creatorTeeKey: 'YELLOW|MALE',
      selectedCourse: { id: 'c1' },
      isFreePlay: true,
      matchFormat: 'SINGLES',
      scoringFormat: 'STROKE_PLAY',
      matchName: '',
      nombreSugerido: 'x',
      allowancePercentage: 100,
      playMode: 'x',
      scorerIds: [],
    });
    expect(JSON.stringify(peticion)).not.toContain('600');
  });

  it('J17: pasar a «Añadir a mano» conserva el nombre, sin WhatsApp', () => {
    const { result } = renderHook(() => useConJugadores());
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestReservedChange(true));
    act(() =>
      result.current.handleGuestFromContacts({
        firstName: 'Ana',
        lastName: 'Gil',
      }),
    );
    act(() => result.current.handleGuestReservedChange(false));
    expect(result.current.guestForm.firstName).toBe('Ana');
    act(() => result.current.setGuestTeeKey('YELLOW|MALE'));
    act(() => result.current.handleAddGuest(evento));
    expect(result.current.participants[1].reservedForLink).toBeUndefined();
  });

  it('J11b: por WhatsApp con apellidos los conserva', () => {
    const whatsapp = conWhatsApp();
    const { result } = renderHook(() => useConJugadores({ whatsapp }));
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestReservedChange(true));
    act(() => result.current.handleGuestFirstNameChange('Juan'));
    act(() => result.current.handleGuestLastNameChange(' P. '));
    act(() => result.current.setGuestTeeKey('YELLOW|MALE'));
    act(() => result.current.handleAddGuest(evento));
    expect(result.current.participants[1]).toEqual(
      expect.objectContaining({ lastName: 'P.', name: 'Juan P.' }),
    );
  });

  it('J14: un hueco también necesita su barra', () => {
    const { result } = renderHook(() => useConJugadores());
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestReservedChange(true));
    act(() => result.current.handleGuestFirstNameChange('Ana'));
    act(() => result.current.handleAddGuest(evento));
    expect(result.current.error).toBe('create.participants.errorTeeRequired');
    expect(result.current.participants).toHaveLength(1);
  });

  it('J18: en un campo sin barras no hay WhatsApp: su sitio lleva la barra', () => {
    const whatsapp = conWhatsApp();
    const { result } = renderHook(() =>
      useConJugadores({ whatsapp, courseTees: [] }),
    );
    act(() => result.current.handleCourseNext());
    expect(result.current.sinBarrasParaWhatsApp).toBe(true);
    act(() => result.current.handleGuestReservedChange(true));
    expect(result.current.guestForm.reserved).toBeFalsy();
    expect(whatsapp.abre).not.toHaveBeenCalled();
    act(() => result.current.handleGuestFirstNameChange('Ana'));
    act(() => result.current.handleAddGuest(evento));
    expect(whatsapp.envia).not.toHaveBeenCalled();
  });

  it('J18b: con barras, sí', () => {
    const whatsapp = conWhatsApp();
    const { result } = renderHook(() => useConJugadores({ whatsapp }));
    expect(result.current.sinBarrasParaWhatsApp).toBe(false);
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestReservedChange(true));
    expect(result.current.guestForm.reserved).toBe(true);
    expect(whatsapp.abre).toHaveBeenCalled();
  });

  it('J15: un invitado normal sigue necesitando su barra', () => {
    const { result } = renderHook(() => useConJugadores());
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestFirstNameChange('Ana'));
    act(() => result.current.handleGuestLastNameChange('Gil'));
    act(() => result.current.handleAddGuest(evento));
    expect(result.current.error).toBe('create.participants.errorTeeRequired');
  });

  it('J13: un hueco sin nombre pide solo el nombre', () => {
    const { result } = renderHook(() => useConJugadores());
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestReservedChange(true));
    act(() => result.current.handleGuestFirstNameChange('  '));
    act(() => result.current.setGuestTeeKey('YELLOW|MALE'));
    act(() => result.current.handleAddGuest(evento));
    expect(result.current.error).toBe('create.participants.errorReservedName');
    expect(result.current.participants).toHaveLength(1);
  });

  it('J12: un invitado normal sin apellidos sigue sin entrar', () => {
    const { result } = renderHook(() => useConJugadores());
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestFirstNameChange('Juan'));
    act(() => result.current.setGuestTeeKey('YELLOW|MALE'));
    act(() => result.current.handleAddGuest(evento));
    expect(result.current.error).toBe('create.participants.errorGuestName');
    expect(result.current.participants).toHaveLength(1);
  });

  it('J8: en el paso 2 se leen tus amigos, sin los ya añadidos', async () => {
    mockLeeTodosLosAmigos.mockResolvedValue([
      { otherUserId: 'u2' },
      { otherUserId: 'u1' },
    ]);
    const { result } = renderHook(() => useConJugadores());
    expect(mockLeeTodosLosAmigos).not.toHaveBeenCalled();
    act(() => result.current.handleCourseNext());
    await waitFor(() =>
      expect(result.current.availableFriends).toEqual([{ otherUserId: 'u2' }]),
    );
    expect(mockLeeTodosLosAmigos).toHaveBeenCalledWith('u1');
  });

  it('J10: si vas y vuelves al paso 2, una lectura vieja no pisa la nueva', async () => {
    const lecturas = [];
    mockLeeTodosLosAmigos.mockImplementation(
      () =>
        new Promise((resolve) => {
          lecturas.push(resolve);
        }),
    );
    const { result } = renderHook(() => useConJugadores());
    act(() => result.current.handleCourseNext());
    act(() => result.current.setStep(3));
    act(() => result.current.setStep(2));
    expect(lecturas).toHaveLength(2);
    // La nueva llega antes; la vieja, después
    await act(async () => lecturas[1]([{ otherUserId: 'nuevo' }]));
    await act(async () => lecturas[0]([{ otherUserId: 'viejo' }]));
    expect(result.current.availableFriends).toEqual([{ otherUserId: 'nuevo' }]);
  });

  it('J9: el hándicap vacío de un registrado vuelve al de su perfil', () => {
    const { result } = renderHook(() => useConJugadores());
    act(() => result.current.handleCourseNext());
    act(() =>
      result.current.setEditingHandicapParticipant(
        result.current.participants[0],
      ),
    );
    act(() => result.current.handleConfirmParticipantHandicap(3));
    expect(result.current.participants[0].handicap).toBe(3);
    expect(result.current.editingHandicapParticipant).toBeNull();
    act(() =>
      result.current.setEditingHandicapParticipant(
        result.current.participants[0],
      ),
    );
    act(() => result.current.handleConfirmParticipantHandicap(null));
    expect(result.current.participants[0].handicap).toBe(10);
  });

  it('J19: el hándicap de un invitado por WhatsApp no se edita (juega con el de su perfil); a mano, sí', () => {
    const whatsapp = conWhatsApp();
    const { result } = renderHook(() => useConJugadores({ whatsapp }));
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestReservedChange(true));
    act(() => result.current.handleGuestFirstNameChange('Juan'));
    act(() => result.current.setGuestTeeKey('YELLOW|MALE'));
    act(() => result.current.handleAddGuest(evento));
    const porWhatsApp = result.current.participants[1];
    expect(porWhatsApp.reservedForLink).toBe(true);
    act(() => result.current.setEditingHandicapParticipant(porWhatsApp));
    act(() => result.current.handleConfirmParticipantHandicap(5));
    expect(result.current.participants[1].handicap).toBeNull();
    expect(result.current.editingHandicapParticipant).toBeNull();
  });

  // Parejas (pasada del Kind, A20): el sitio por WhatsApp lleva equipo
  const enParejas = (whatsapp) =>
    renderHook(() =>
      useConJugadores({
        whatsapp,
        matchFormat: 'FOURBALL',
        isTeamFormat: true,
        capacity: 4,
      }),
    );

  // Añade uno a mano en ese equipo
  const aMano = (result, equipo, nombre) => {
    act(() => result.current.setSelectedTeam(equipo));
    act(() => result.current.handleGuestFirstNameChange(nombre));
    act(() => result.current.handleGuestLastNameChange('Gil'));
    act(() => result.current.setGuestTeeKey('YELLOW|MALE'));
    act(() => result.current.handleAddGuest(evento));
  };

  it('J20: abrir WhatsApp no pisa el equipo elegido si tiene plaza; la confirmación manda el elegido', () => {
    const whatsapp = conWhatsApp();
    const { result } = enParejas(whatsapp);
    act(() => result.current.handleCourseNext());
    // Quien crea va en el A, que aún tiene plaza
    act(() => result.current.handleGuestReservedChange(true));
    expect(whatsapp.abre).toHaveBeenLastCalledWith(false, 'A');
    expect(result.current.selectedTeam).toBe('A');
    // Lo cambia a mano
    act(() => result.current.setSelectedTeam('B'));
    act(() => result.current.handleGuestFirstNameChange('Juan'));
    act(() => result.current.setGuestTeeKey('YELLOW|MALE'));
    act(() => result.current.handleAddGuest(evento));
    expect(whatsapp.envia.mock.calls[0][0].team).toBe('B');
  });

  it('J21: con el elegido lleno, el otro; al cerrar sin enviar vuelve el de antes', () => {
    const whatsapp = conWhatsApp();
    const { result } = enParejas(whatsapp);
    act(() => result.current.handleCourseNext());
    aMano(result, 'A', 'Ana');
    expect(result.current.selectedTeam).toBe('A');
    act(() => result.current.handleGuestReservedChange(true));
    expect(whatsapp.abre).toHaveBeenLastCalledWith(false, 'B');
    expect(result.current.selectedTeam).toBe('B');
    act(() => result.current.handleGuestReservedChange(false));
    expect(result.current.selectedTeam).toBe('A');
    // Y por la otra salida (otra pestaña o paso), igual
    act(() => result.current.handleGuestReservedChange(true));
    expect(result.current.selectedTeam).toBe('B');
    act(() => result.current.cierraElDeWhatsApp());
    expect(result.current.selectedTeam).toBe('A');
  });

  it('J22: el sitio preparado cuenta: su equipo, lleno, pero el marcado se puede seguir eligiendo', () => {
    const whatsapp = conWhatsApp();
    const { result } = enParejas(whatsapp);
    act(() => result.current.handleCourseNext());
    expect(result.current.equiposLlenos).toEqual({ A: false, B: false });
    // A: quien crea + el sitio de WhatsApp = lleno
    act(() => result.current.handleGuestReservedChange(true));
    expect(result.current.equiposLlenos).toEqual({ A: true, B: false });
    // Cerrado, el sitio ya no cuenta
    act(() => result.current.handleGuestReservedChange(false));
    expect(result.current.equiposLlenos).toEqual({ A: false, B: false });
  });

  it('J23: con los dos equipos llenos, WhatsApp ni se abre ni reserva', () => {
    const whatsapp = conWhatsApp();
    const { result } = enParejas(whatsapp);
    act(() => result.current.handleCourseNext());
    aMano(result, 'A', 'Ana');
    aMano(result, 'B', 'Eva');
    aMano(result, 'B', 'Sol');
    act(() => result.current.handleGuestReservedChange(true));
    expect(whatsapp.abre).not.toHaveBeenCalled();
    expect(result.current.guestForm.reserved).toBeFalsy();
  });

  it('J24: sin el de WhatsApp no se cambia el equipo', () => {
    const { result } = renderHook(() =>
      useConJugadores({
        matchFormat: 'FOURBALL',
        isTeamFormat: true,
        capacity: 4,
      }),
    );
    act(() => result.current.handleCourseNext());
    aMano(result, 'A', 'Ana');
    act(() => result.current.handleGuestReservedChange(true));
    expect(result.current.selectedTeam).toBe('A');
  });

  it('J25: «Reintentar» con el equipo de ahora (y otro con plaza si el elegido se llenó)', () => {
    const whatsapp = { ...conWhatsApp(), reintenta: vi.fn() };
    const { result } = enParejas(whatsapp);
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestReservedChange(true));
    act(() => result.current.setSelectedTeam('B'));
    act(() => result.current.reintentaElDeWhatsApp());
    expect(whatsapp.reintenta).toHaveBeenLastCalledWith(false, 'B');
    // Con el B lleno (dos a mano), el A
    act(() => result.current.handleGuestReservedChange(false));
    aMano(result, 'B', 'Eva');
    aMano(result, 'B', 'Sol');
    act(() => result.current.setSelectedTeam('B'));
    act(() => result.current.reintentaElDeWhatsApp());
    expect(whatsapp.reintenta).toHaveBeenLastCalledWith(false, 'A');
    expect(result.current.selectedTeam).toBe('A');
  });

  // La ocupación del sitio por WhatsApp sigue a su estado (CodeRabbit)
  it('J26: si la preparación falla antes de reservarlo, su equipo deja de contar; reservado y sin enlace, cuenta', () => {
    // El mismo objeto, con su `sitio` cambiando (como el del asistente)
    const whatsapp = { ...conWhatsApp(), sitio: { estado: 'preparando' } };
    const { result, rerender } = enParejas(whatsapp);
    act(() => result.current.handleCourseNext());
    act(() => result.current.handleGuestReservedChange(true));
    expect(result.current.equiposLlenos.A).toBe(true);
    expect(result.current.equipoDelSitio).toBe('A');
    // Falló antes de reservar: la plaza vuelve
    whatsapp.sitio = { estado: 'fallo', reservado: false };
    rerender();
    expect(result.current.equiposLlenos.A).toBe(false);
    expect(result.current.equipoDelSitio).toBeNull();
    // Reservado y falló su enlace: sigue ocupando
    whatsapp.sitio = { estado: 'fallo', reservado: true };
    rerender();
    expect(result.current.equiposLlenos.A).toBe(true);
    expect(result.current.equipoDelSitio).toBe('A');
  });
});
