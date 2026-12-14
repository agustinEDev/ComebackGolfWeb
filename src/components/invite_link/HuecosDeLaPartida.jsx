import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import { AL_PASAR } from '../ui/clasesDeComportamiento';
import customToast from '../../utils/toast';
import { esFalloDeRed } from '../../utils/sinCobertura';
import {
  releaseReservedSlotUseCase,
  setQuickMatchParticipantTeamUseCase,
} from '../../composition/enlacesDeInvitacion';
import { InviteTargetKind } from '../../domain/value_objects/InviteLink';
import { Team } from '../../domain/value_objects/Team';
import QuickMatchStatus from '../../domain/value_objects/QuickMatchStatus';
import {
  cabeAlguienMas,
  huecosLibres,
  huecosOcupados,
  sinEquipo,
  ventanaDeLosHuecosAbierta,
} from '../../domain/services/huecosDeLaPartida';
import InvitarPorWhatsApp from './InvitarPorWhatsApp';
import ConfirmacionDelEnlace from './ConfirmacionDelEnlace';
import { useConfirmacion } from './useConfirmacion';

const BOTON = `inline-flex min-h-11 items-center justify-center px-3 py-2 text-sm font-medium text-tinta border-[1.5px] border-tinta bg-fondo rounded-boton disabled:opacity-50 ${AL_PASAR}`;

// Ya lo liberó otro (u otra pestaña): no es un fallo
const YA_LIBRE = 'SLOT_NOT_CLAIMED';

// Lo que dice la API al liberar o poner equipo, en palabras
const textoDelFallo = (t) => (error) => {
  if (error?.errorCode === 'SLOT_CLAIM_WINDOW_CLOSED')
    return t('organiser.slots.errors.windowClosed');
  if (esFalloDeRed(error)) return t('organiser.slots.errors.offline');
  return t('organiser.slots.errors.generic');
};

/**
 * Lo del enlace de WhatsApp en la partida rápida, para su creador (W3-W5,
 * ADR-066), PLEGADO bajo la cabecera: una línea («Huecos libres: Juan ·
 * Invitar») que se despliega al tocarla, para que la anotación casi no se
 * mueva (Agustín, 11 dic). Dentro: invitar mientras queden huecos libres (o la
 * partida no haya empezado y quepa alguien), liberar el hueco que alguien
 * ocupó y poner equipo a quien entró sin él. Hasta 7 días después de
 * terminar. Plegado, lo de dentro sigue montado: el enlace ya está pedido
 * cuando se pulsa «Invitar».
 *
 * Con una confirmación abierta no se desmonta aunque deje de haber huecos (la
 * relectura de cada 10 s): se queda hasta que se cierra.
 *
 * @param {Object} props
 * @param {Object} props.quickMatch - El DTO de la partida
 * @param {string|null} props.courseName
 * @param {() => void} props.refetch
 * @param {Date} [props.ahora]
 * @param {(abierta: boolean) => void} [props.alCambiarLaConfirmacion] - Si hay
 *   una confirmación abierta, para que la página no apile otro diálogo
 */
const HuecosDeLaPartida = ({
  quickMatch,
  courseName,
  refetch,
  ahora = new Date(),
  alCambiarLaConfirmacion,
}) => {
  const { t } = useTranslation('invitations');
  const idContenido = useId();
  const tituloDeOcupados = useId();
  const tituloSinEquipo = useId();
  const [abierto, setAbierto] = useState(false);
  // La confirmación de «Sacar otro», que vive dentro de la tarjeta de invitar
  const [confirmandoEnlace, setConfirmandoEnlace] = useState(false);
  const confirmacion = useConfirmacion();
  // Los jugadores con su equipo en vuelo: uno que acaba no reactiva otro
  const [poniendoEquipo, setPoniendoEquipo] = useState(() => new Set());
  // Si ya se desplegó alguna vez: una partida sin huecos libres no pide el
  // enlace hasta entonces
  const [desplegada, setDesplegada] = useState(false);
  // Pedido el enlace, la tarjeta de invitar se queda montada aunque la
  // relectura de cada 10 s cambie los huecos: no se vuelve a pedir
  const [conEnlace, setConEnlace] = useState(false);

  const enPlazo = ventanaDeLosHuecosAbierta(quickMatch, ahora);
  const jugadores = quickMatch.participants ?? [];
  const libres = enPlazo ? huecosLibres(jugadores) : [];
  const ocupados = enPlazo ? huecosOcupados(jugadores) : [];
  const pendiente = quickMatch.status === QuickMatchStatus.PENDING;
  const sinSuEquipo = enPlazo && pendiente ? sinEquipo(jugadores) : [];
  const cabe = cabeAlguienMas(quickMatch);
  const invitar = enPlazo && (libres.length > 0 || (pendiente && cabe));
  // Se pide con huecos libres al entrar; sin ellos, al desplegar
  if (invitar && !conEnlace && (libres.length > 0 || desplegada))
    setConEnlace(true);
  const conInvitar = invitar || confirmandoEnlace;

  // Si hay una confirmación abierta («Liberar» o «Sacar otro»): la página
  // aplaza las discrepancias hasta que se cierre
  const hayConfirmacion = confirmacion.abierta || confirmandoEnlace;
  const avisar = useEffectEvent((abierta) =>
    alCambiarLaConfirmacion?.(abierta),
  );
  useEffect(() => {
    avisar(hayConfirmacion);
  }, [hayConfirmacion]);
  useEffect(() => () => avisar(false), []);

  // Liberado un hueco, su fila desaparece al releer: si el foco seguía en su
  // botón (y con él se ha ido al `body`), pasa a la línea de plegar. Si quien
  // usa la página lo movió a otro sitio, no se toca
  const plegableRef = useRef(null);
  const focoTrasLiberar = useRef(null);
  const idsOcupados = ocupados.map((p) => p.participantId).join('|');
  useEffect(() => {
    const id = focoTrasLiberar.current;
    if (!id || idsOcupados.split('|').includes(id)) return;
    focoTrasLiberar.current = null;
    const activo = document.activeElement;
    if (!activo || activo === document.body)
      plegableRef.current?.focus({ preventScroll: true });
  }, [idsOcupados]);

  if (
    !conInvitar &&
    ocupados.length === 0 &&
    sinSuEquipo.length === 0 &&
    !confirmacion.abierta
  )
    return null;

  const liberar = () => {
    const jugador = confirmacion.datos;
    let yaEstabaLibre = false;
    confirmacion
      .ejecutar(async () => {
        try {
          await releaseReservedSlotUseCase.execute(
            quickMatch.id,
            jugador.participantId,
          );
        } catch (error) {
          if (error?.errorCode !== YA_LIBRE) throw error;
          yaEstabaLibre = true;
        }
      }, textoDelFallo(t))
      .then((bien) => {
        if (!bien) return;
        focoTrasLiberar.current = jugador.participantId;
        if (!yaEstabaLibre) customToast.success(t('organiser.slots.released'));
        refetch();
      });
  };

  const enVuelo = (id, si) =>
    setPoniendoEquipo((antes) => {
      const ahora = new Set(antes);
      if (si) ahora.add(id);
      else ahora.delete(id);
      return ahora;
    });

  const ponerEquipo = async (jugador, equipo) => {
    enVuelo(jugador.participantId, true);
    try {
      await setQuickMatchParticipantTeamUseCase.execute(
        quickMatch.id,
        jugador.participantId,
        equipo,
      );
      refetch();
    } catch (error) {
      customToast.error(textoDelFallo(t)(error));
    } finally {
      enVuelo(jugador.participantId, false);
    }
  };

  const nombresLibres = libres.map((p) => p.name).join(', ');
  const resumen = [
    libres.length > 0 &&
      t('organiser.slots.free', { count: libres.length, names: nombresLibres }),
    ocupados.length > 0 &&
      t('organiser.slots.claimedSummary', { count: ocupados.length }),
    sinSuEquipo.length > 0 &&
      t('organiser.slots.noTeamSummary', { count: sinSuEquipo.length }),
  ].filter(Boolean);
  if (resumen.length === 0) resumen.push(t('organiser.title'));
  else if (invitar) resumen.push(t('organiser.slots.inviteAction'));

  return (
    <div className="mb-4" data-testid="huecos-de-la-partida">
      <button
        type="button"
        ref={plegableRef}
        aria-expanded={abierto}
        aria-controls={idContenido}
        onClick={() => {
          setAbierto((a) => !a);
          setDesplegada(true);
        }}
        data-testid="huecos-de-la-partida-plegable"
        className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-tarjeta border border-contorno bg-tarjeta px-3 py-2 text-left text-sm text-tinta ${AL_PASAR}`}
      >
        <span className="min-w-0 break-words">{resumen.join(' · ')}</span>
        <ChevronDown
          aria-hidden="true"
          className={`size-4 shrink-0 transition-transform ${abierto ? 'rotate-180' : ''}`}
        />
      </button>

      <div
        id={idContenido}
        hidden={!abierto}
        className="mt-2 flex flex-col gap-3"
      >
        {conEnlace && (enPlazo || confirmandoEnlace) && (
          <div hidden={!conInvitar}>
            <InvitarPorWhatsApp
              key={quickMatch.id}
              margen=""
              targetKind={InviteTargetKind.QUICK_MATCH}
              targetId={quickMatch.id}
              mensaje={
                courseName
                  ? t('organiser.message.QUICK_MATCH', { course: courseName })
                  : t('organiser.message.QUICK_MATCH_NoCourse')
              }
              pista={t('organiser.hintMatch')}
              alCambiarLaConfirmacion={setConfirmandoEnlace}
            />
          </div>
        )}

        {ocupados.length > 0 && (
          <section
            aria-labelledby={tituloDeOcupados}
            className="rounded-tarjeta border border-contorno bg-tarjeta p-4"
          >
            <h2
              id={tituloDeOcupados}
              className="text-base font-semibold text-tinta"
            >
              {t('organiser.slots.claimedTitle')}
            </h2>
            <ul className="mt-2 flex flex-col gap-2">
              {ocupados.map((p) => (
                <li
                  key={p.participantId}
                  className="flex items-center justify-between gap-3"
                >
                  <span className="min-w-0 text-sm text-tinta break-words">
                    {t('organiser.slots.claimedRow', {
                      name: p.name,
                      slot: p.slotName ?? p.name,
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() => confirmacion.abrir(p)}
                    aria-label={t('organiser.slots.releaseAria', {
                      slot: p.slotName ?? p.name,
                    })}
                    className={`${BOTON} shrink-0`}
                  >
                    {t('organiser.slots.release')}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {sinSuEquipo.length > 0 && (
          <section
            aria-labelledby={tituloSinEquipo}
            className="rounded-tarjeta border border-aviso bg-aviso-suave p-4"
          >
            <h2
              id={tituloSinEquipo}
              className="text-base font-semibold text-tinta"
            >
              {t('organiser.slots.noTeamTitle')}
            </h2>
            <p className="text-sm text-tinta-suave">
              {t('organiser.slots.noTeamHint')}
            </p>
            <ul className="mt-2 flex flex-col gap-2">
              {sinSuEquipo.map((p) => (
                <li
                  key={p.participantId}
                  className="flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="min-w-0 text-sm font-medium text-tinta break-words">
                    {p.name}
                  </span>
                  <span className="flex gap-2">
                    {[Team.A, Team.B].map((equipo) => {
                      const nombre = t(`organiser.slots.team${equipo}`);
                      return (
                        <button
                          key={equipo}
                          type="button"
                          disabled={poniendoEquipo.has(p.participantId)}
                          onClick={() => ponerEquipo(p, equipo)}
                          aria-label={t('organiser.slots.teamAria', {
                            name: p.name,
                            team: nombre,
                          })}
                          className={BOTON}
                        >
                          {nombre}
                        </button>
                      );
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {confirmacion.abierta && (
        <ConfirmacionDelEnlace
          abierto
          titulo={t('organiser.slots.confirmTitle', {
            slot: confirmacion.datos.slotName ?? confirmacion.datos.name,
          })}
          cuerpo={t('organiser.slots.confirmBody', {
            name: confirmacion.datos.name,
          })}
          confirmar={t('organiser.slots.confirm')}
          enviando={confirmacion.enviando}
          fallo={confirmacion.fallo}
          onConfirmar={liberar}
          onCerrar={confirmacion.cerrar}
          testId="liberar-hueco-confirmar"
        />
      )}
    </div>
  );
};

export default HuecosDeLaPartida;
