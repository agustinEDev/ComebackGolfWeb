import {
  AL_PASAR,
  CLASE_DE_LA_LISTA_DE_PESTANAS,
  COLOR_DE_LO_ELEGIDO,
  claseDePestana,
  BOTON_SECUNDARIO_DE_WHATSAPP,
} from '../ui/clasesDeComportamiento';
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import TeeSelectField from './TeeSelectField';
import InvitadoPorWhatsApp, {
  BotonDeLaAgenda,
} from '../invite_link/InvitadoPorWhatsApp';
import { InviteTargetKind } from '../../domain/value_objects/InviteLink';
import TeeSelectPanel from './TeeSelectPanel';
import TeeColorBadge from '../golf_course/TeeColorBadge';
import { formatoDeIndice } from '../../utils/formatoDeHandicap';
import {
  GrupoDePestanas,
  ListaDePestanas,
  PanelDePestana,
} from '../ui/Pestanas';

import { Team } from '../../domain/value_objects/Team';

/**
 * Wizard step 2: current roster + add participants (friends or guests).
 *
 * The friend's tee is picked in a bottom sheet opened by the + button. It used
 * to be an inline picker on the same row as the name and the button, which on a
 * phone left names as "Eri…" and hid 5 of 8 tees behind a horizontal scrollbar,
 * one per friend.
 */
const ParticipantsStep = ({
  t,
  currentUser,
  participants,
  capacity,
  rosterFull,
  isTeamFormat,
  isFreePlay,
  selectedTeam,
  onSelectedTeamChange,
  // El equipo lleno no se elige (el marcado nunca queda deshabilitado)
  equiposLlenos = {},
  // El equipo del sitio por WhatsApp: lleno por su propia reserva, se elige
  equipoDelSitio = null,
  participantTab,
  onParticipantTabChange,
  availableFriends,
  courseTees,
  // La barra que llevó cada amigo la última vez en este campo (FE #1025, P8)
  barraDeAmigo = () => '',
  onAddFriend,
  guestForm,
  onGuestFirstNameChange,
  onGuestLastNameChange,
  // Un hueco que ocupará con el enlace de WhatsApp: basta el nombre (ADR-066)
  onGuestReservedChange = () => {},
  sinBarrasParaWhatsApp = false,
  onGuestFromContacts = () => {},
  estadoDeWhatsApp = null,
  demasiadasDeWhatsApp = false,
  // El tope de enlaces del día: su aviso, sin «Reintentar» (no lo arregla)
  topeDelDiaDeWhatsApp = false,
  onRetryWhatsApp = () => {},
  idDeLaPartidaGuardada = null,
  mensajeDeWhatsApp = () => '',
  onAddGuest,
  onOpenGuestHandicapPanel,
  guestTeeKey,
  onGuestTeeKeyChange,
  onRemoveParticipant,
  isProcessing,
  onBack,
  onClose,
  onNext,
}) => {
  // El amigo cuyo panel de salidas está abierto. Vive aquí y no en el modal
  // porque no sale de este paso: se abre, se elige y se añade.
  const [friendPickingTee, setFriendPickingTee] = useState(null);

  // Sin salidas que elegir no hay nada que preguntar: se añade directo
  const handleAddClick = (friend) => {
    if (courseTees.length === 0) {
      onAddFriend(friend, null);
      return;
    }
    setFriendPickingTee(friend);
  };

  const handleTeeChosen = (key) => {
    const friend = friendPickingTee;
    setFriendPickingTee(null);
    onAddFriend(friend, key);
  };

  // Lo que enseña el botón decide también su color: con «-» o «2a» guardados no
  // hay índice que leer, sale el texto de ayuda y va en su gris
  const indiceDelInvitado = formatoDeIndice(guestForm.handicap);

  return (
    <div className="p-4 space-y-4">
      <div>
        <p className="text-sm font-medium text-tinta mb-2">
          {t('create.participants.rosterTitle', {
            count: participants.length,
            max: capacity,
          })}
        </p>
        <ul className="space-y-2">
          {participants.map((p) => (
            <li
              key={p.participantId}
              className="flex items-start justify-between gap-2 px-3 py-2 bg-tarjeta rounded-lg"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-medium text-tinta truncate">
                    {p.name}
                  </span>
                  {p.userId === currentUser.id && (
                    <span className="text-xs border border-linea text-tinta px-1.5 py-0.5 rounded flex-shrink-0">
                      {t('create.participants.creatorBadge')}
                    </span>
                  )}
                  {p.isGuest && (
                    <span className="text-xs border border-current text-tinta-suave px-1.5 py-0.5 rounded flex-shrink-0">
                      {t(
                        p.reservedForLink
                          ? 'create.participants.reservedBadge'
                          : 'create.participants.guestBadge',
                      )}
                    </span>
                  )}
                  {isTeamFormat && p.team && (
                    <span className="text-xs text-tinta-suave flex-shrink-0">
                      {p.team === Team.A
                        ? t('create.participants.teamA')
                        : t('create.participants.teamB')}
                    </span>
                  )}
                </div>
                {/* La salida elegida se queda invisible en cuanto se añade al
                  jugador: aquí es el único sitio donde puede comprobarse */}
                {p.color && (
                  <div className="mt-1">
                    <TeeColorBadge color={p.color} gender={p.teeGender} />
                  </div>
                )}
                {/* Volver a mandarle su enlace (el mismo) si no le llegó:
                    WhatsApp se cerró sin enviar, o la hoja de compartir falló */}
                {p.reservedForLink && idDeLaPartidaGuardada && (
                  <div className="mt-2">
                    <InvitadoPorWhatsApp
                      como="div"
                      conNombre={false}
                      yaEnviado
                      targetKind={InviteTargetKind.QUICK_MATCH}
                      targetId={idDeLaPartidaGuardada}
                      personalFor={p.participantId}
                      nombre={p.name}
                      mensaje={mensajeDeWhatsApp(p.name)}
                    />
                  </div>
                )}
              </div>
              {p.userId !== currentUser.id && (
                <button
                  type="button"
                  onClick={() => onRemoveParticipant(p.participantId)}
                  disabled={isProcessing}
                  data-testid={`quick-match-remove-${p.participantId}`}
                  className="text-tinta-suave hover:text-error flex-shrink-0"
                  // Con el nombre: «Quitar» a secas era igual en cada fila, y el
                  // lector de pantalla no decía a quién quita (pasada del Kind)
                  aria-label={t('create.participants.remove', { name: p.name })}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>

      {rosterFull ? (
        <p className="text-sm text-aviso bg-aviso-suave border border-aviso rounded-lg p-3">
          {t('create.participants.rosterFull')}
        </p>
      ) : (
        <>
          {isTeamFormat && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onSelectedTeamChange(Team.A)}
                disabled={
                  equiposLlenos[Team.A] &&
                  selectedTeam !== Team.A &&
                  equipoDelSitio !== Team.A
                }
                data-testid="quick-match-team-A"
                className={`flex-1 px-3 py-1.5 rounded-md text-sm border transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                  selectedTeam === Team.A
                    ? COLOR_DE_LO_ELEGIDO
                    : 'border-linea text-tinta-suave'
                }`}
              >
                {t('create.participants.teamA')}
              </button>
              <button
                type="button"
                onClick={() => onSelectedTeamChange(Team.B)}
                disabled={
                  equiposLlenos[Team.B] &&
                  selectedTeam !== Team.B &&
                  equipoDelSitio !== Team.B
                }
                data-testid="quick-match-team-B"
                className={`flex-1 px-3 py-1.5 rounded-md text-sm border transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                  selectedTeam === Team.B
                    ? COLOR_DE_LO_ELEGIDO
                    : 'border-linea text-tinta-suave'
                }`}
              >
                {t('create.participants.teamB')}
              </button>
            </div>
          )}

          <GrupoDePestanas
            actual={participantTab}
            onElegir={onParticipantTabChange}
          >
            <ListaDePestanas
              etiqueta={t('create.participants.tabsLabel')}
              className={CLASE_DE_LA_LISTA_DE_PESTANAS}
              pestanas={[
                {
                  id: 'friends',
                  contenido: t('create.participants.tabFriends'),
                  testId: 'quick-match-tab-friends',
                },
                {
                  id: 'guest',
                  contenido: t('create.participants.tabGuest'),
                  testId: 'quick-match-tab-guest',
                },
              ]}
              claseDePestana={(abierta) =>
                `flex-1 px-3 py-2 ${claseDePestana(abierta)}`
              }
            />

            <PanelDePestana
              id="friends"
              enfocable
              className="space-y-2 max-h-48 overflow-y-auto"
            >
              {availableFriends.length === 0 ? (
                <p className="text-sm text-tinta-suave">
                  {t('create.participants.noFriends')}
                </p>
              ) : (
                availableFriends.map((f) => (
                  <div
                    key={f.id}
                    data-testid={`quick-match-friend-row-${f.id}`}
                    className="flex items-center gap-2 px-3 py-2 border border-linea rounded-lg"
                  >
                    {/* El nombre manda: es lo único que hay que leer para decidir.
                      La salida se pregunta después, en el panel del + */}
                    <span className="text-sm text-tinta truncate min-w-0">
                      {f.otherUserName}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAddClick(f)}
                      disabled={isProcessing}
                      aria-label={t('create.participants.addFriendNamed', {
                        name: f.otherUserName,
                      })}
                      title={t('create.participants.addFriendNamed', {
                        name: f.otherUserName,
                      })}
                      data-testid={`quick-match-add-friend-${f.id}`}
                      className="flex-shrink-0 ml-auto w-7 h-7 flex items-center justify-center rounded-full bg-contraste text-sobre-contraste disabled:opacity-50 transition-opacity enabled:hover:opacity-90"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </PanelDePestana>

            <PanelDePestana
              id="guest"
              como="form"
              onSubmit={onAddGuest}
              className="space-y-2"
            >
              {/* «Añadir a mano» (le anotas tú) o «Invitar por WhatsApp» (su
                  enlace personal; mientras no entra, le anotas tú): R1-R5 */}
              <fieldset className="grid grid-cols-2 gap-2">
                <legend className="sr-only">
                  {t('create.participants.guestModeLegend')}
                </legend>
                {[
                  [false, 'create.participants.guestModeManual', 'manual'],
                  [true, 'create.participants.guestModeWhatsApp', 'reserved'],
                ].map(([valor, clave, id]) => (
                  <label
                    key={id}
                    className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm text-tinta ${
                      (guestForm.reserved === true) === valor
                        ? 'border-tinta font-semibold'
                        : 'border-borde'
                    }`}
                  >
                    <input
                      type="radio"
                      name="quick-match-guest-mode"
                      checked={(guestForm.reserved === true) === valor}
                      onChange={() => onGuestReservedChange(valor)}
                      disabled={valor && sinBarrasParaWhatsApp}
                      data-testid={
                        valor
                          ? 'quick-match-guest-reserved'
                          : 'quick-match-guest-manual'
                      }
                      className="size-4 shrink-0 accent-tinta"
                    />
                    {t(clave)}
                  </label>
                ))}
              </fieldset>
              {sinBarrasParaWhatsApp && (
                <p
                  className="text-xs text-tinta-suave"
                  data-testid="quick-match-whatsapp-sin-barras"
                >
                  {t('create.participants.whatsappNeedsTees')}
                </p>
              )}
              {guestForm.reserved && (
                <BotonDeLaAgenda
                  etiqueta={t('create.participants.pickContact')}
                  alElegir={onGuestFromContacts}
                  testId="quick-match-guest-contacts"
                />
              )}
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={guestForm.firstName}
                  onChange={(e) => onGuestFirstNameChange(e.target.value)}
                  data-testid="quick-match-guest-first-name"
                  placeholder={t('create.participants.guestFirstName')}
                  className="bg-fondo px-3 py-2 border border-borde rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-tinta"
                />
                <input
                  type="text"
                  required={!guestForm.reserved}
                  value={guestForm.lastName}
                  onChange={(e) => onGuestLastNameChange(e.target.value)}
                  data-testid="quick-match-guest-last-name"
                  placeholder={t(
                    guestForm.reserved
                      ? 'create.participants.guestLastNameOptional'
                      : 'create.participants.guestLastName',
                  )}
                  className="bg-fondo px-3 py-2 border border-borde rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-tinta"
                />
              </div>
              {guestForm.reserved && (
                <p className="text-xs text-tinta-suave">
                  {t('create.participants.reservedHint')}
                </p>
              )}
              {!guestForm.reserved && (
                <button
                  type="button"
                  onClick={onOpenGuestHandicapPanel}
                  data-testid="quick-match-guest-handicap-button"
                  className={`w-full px-3 py-2 border border-borde bg-fondo rounded-lg text-sm text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-tinta ${
                    indiceDelInvitado == null
                      ? 'text-tinta-suave'
                      : 'text-tinta'
                  }`}
                >
                  {/* Como en el resumen: un plus guardado «-2» se lee «+2.0» */}
                  {indiceDelInvitado ?? t('create.participants.guestHandicap')}
                </button>
              )}
              {courseTees.length > 0 && (
                <TeeSelectField
                  value={guestTeeKey}
                  onChange={onGuestTeeKeyChange}
                  courseTees={courseTees}
                  placeholder={t('create.participants.teePlaceholder')}
                  playerName={
                    `${guestForm.firstName} ${guestForm.lastName}`.trim() ||
                    t('create.participants.guestFallbackName')
                  }
                  testIdPrefix="quick-match-guest-tee"
                />
              )}
              {guestForm.reserved && estadoDeWhatsApp === 'fallo' && (
                <div className="flex flex-wrap items-center gap-3">
                  <p role="alert" className="text-sm text-error">
                    {t(
                      topeDelDiaDeWhatsApp
                        ? 'create.participants.whatsappDailyLimit'
                        : demasiadasDeWhatsApp
                          ? 'create.participants.whatsappTooMany'
                          : 'create.participants.whatsappFailed',
                    )}
                  </p>
                  {!topeDelDiaDeWhatsApp && (
                    <button
                      type="button"
                      onClick={onRetryWhatsApp}
                      className={BOTON_SECUNDARIO_DE_WHATSAPP}
                    >
                      {t('create.participants.whatsappRetry')}
                    </button>
                  )}
                </div>
              )}
              <button
                type="submit"
                // Por WhatsApp, solo con su enlace ya listo: abrirlo tras
                // esperar lo bloquea el navegador
                disabled={
                  isProcessing ||
                  (guestForm.reserved && estadoDeWhatsApp !== 'listo')
                }
                data-testid="quick-match-add-guest"
                className="w-full px-4 py-2 text-sm font-medium text-sobre-contraste bg-contraste rounded-boton disabled:opacity-50 transition-opacity hover:opacity-90"
              >
                {t(
                  !guestForm.reserved
                    ? 'create.participants.addGuest'
                    : estadoDeWhatsApp === 'listo'
                      ? 'create.participants.addReserved'
                      : 'create.participants.whatsappPreparing',
                )}
              </button>
            </PanelDePestana>
          </GrupoDePestanas>
        </>
      )}

      <div className="flex items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={onBack}
          disabled={isProcessing}
          data-testid="quick-match-participants-back"
          className={`px-4 py-2 text-sm font-medium text-tinta border-[1.5px] border-tinta bg-fondo rounded-boton disabled:opacity-50 ${AL_PASAR}`}
        >
          {t('create.participants.back')}
        </button>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className={`px-4 py-2 text-sm font-medium text-tinta border-[1.5px] border-tinta bg-fondo rounded-boton disabled:opacity-50 ${AL_PASAR}`}
          >
            {t('create.cancel')}
          </button>
          <button
            type="button"
            onClick={onNext}
            disabled={
              isProcessing ||
              (isFreePlay
                ? participants.length < 1
                : participants.length < capacity)
            }
            data-testid="quick-match-participants-next"
            className="px-4 py-2 text-sm font-medium text-sobre-contraste bg-contraste rounded-boton disabled:opacity-50 transition-opacity hover:opacity-90"
          >
            {t('create.participants.next')}
          </button>
        </div>
      </div>

      {friendPickingTee && (
        <TeeSelectPanel
          courseTees={courseTees}
          playerName={friendPickingTee.otherUserName}
          selectedKey={barraDeAmigo(friendPickingTee.otherUserId)}
          onSelect={handleTeeChosen}
          onClose={() => setFriendPickingTee(null)}
        />
      )}
    </div>
  );
};

export default ParticipantsStep;
