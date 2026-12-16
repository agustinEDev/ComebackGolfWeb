import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import {
  AL_PASAR,
  BOTON_SECUNDARIO_DE_WHATSAPP,
} from '../ui/clasesDeComportamiento';
import customToast from '../../utils/toast';
import { esFalloDeRed } from '../../utils/sinCobertura';
import { mensajeDeLaInvitacion } from '../../utils/mensajeDeLaInvitacion';
import {
  releaseReservedSlotUseCase,
  setQuickMatchParticipantTeamUseCase,
} from '../../composition/enlacesDeInvitacion';
import { Team } from '../../domain/value_objects/Team';
import QuickMatchStatus from '../../domain/value_objects/QuickMatchStatus';
import {
  huecosLiberados,
  huecosOcupados,
  sinEquipo,
  ventanaDeLosHuecosAbierta,
} from '../../domain/services/huecosDeLaPartida';
import ConfirmacionDelEnlace from './ConfirmacionDelEnlace';
import { OtroEnlace } from './InvitadoPorWhatsApp';
import { useConfirmacion } from './useConfirmacion';

// Un sitio libre al que mandar otro enlace: su id y su nombre
const aSitioLibre = (p) => ({ slotId: p.participantId, slot: p.name });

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
 * Quien entró por WhatsApp en la partida rápida, para su creador (ADR-067),
 * PLEGADO bajo la cabecera: una línea («1 ya ha entrado») que se despliega al
 * tocarla, para que la anotación casi no se mueva. Dentro: quien ya entró con
 * su enlace personal, con «Liberar» (si no era él, el creador le libera), y
 * poner equipo a quien entró sin él (datos de antes). Hasta 48 h después de
 * terminar. Los sitios que alguien ocupó y volvieron a quedar libres (los
 * trae la partida, `released`; tras «Liberar» en esta visita, también antes
 * de releer) llevan «Enviar otro enlace»: lo único de enviar que hay aquí;
 * invitar es del asistente (Agustín, 15 y 16 dic 2026). Su enlace se pide
 * solo con el panel desplegado (lo pide quien crea), o justo tras liberarlo.
 *
 * Con una confirmación abierta no se desmonta aunque la relectura de cada 10 s
 * ya no traiga a nadie: se queda hasta que se cierra.
 *
 * @param {Object} props
 * @param {Object} props.quickMatch - El DTO de la partida
 * @param {() => void} props.refetch
 * @param {string|null} [props.courseName] - Para el mensaje del enlace nuevo
 * @param {Date} [props.ahora]
 * @param {(abierta: boolean) => void} [props.alCambiarLaConfirmacion] - Si hay
 *   una confirmación abierta, para que la página no apile otro diálogo
 */
const HuecosDeLaPartida = ({
  quickMatch,
  refetch,
  courseName = null,
  ahora = new Date(),
  alCambiarLaConfirmacion,
}) => {
  const { t } = useTranslation('invitations');
  const idContenido = useId();
  const tituloDeOcupados = useId();
  const tituloSinEquipo = useId();
  const [abierto, setAbierto] = useState(false);
  const confirmacion = useConfirmacion();
  // Los sitios liberados en esta visita: cada uno, con su enlace nuevo
  const [liberados, setLiberados] = useState([]);
  // Los jugadores con su equipo en vuelo: uno que acaba no reactiva otro
  const [poniendoEquipo, setPoniendoEquipo] = useState(() => new Set());
  const enPlazo = ventanaDeLosHuecosAbierta(quickMatch, ahora);
  const jugadores = quickMatch.participants ?? [];
  const ocupados = enPlazo ? huecosOcupados(jugadores) : [];
  // Los sitios a los que mandar otro enlace: los que la partida trae liberados
  // (siguen tras recargar). Si alguien vuelve a ocuparlo, deja de estar libre.
  // Lo liberado en esta visita solo cuenta con una API que no trae el campo:
  // con él, la relectura ya lo dice (y si no lo trae, no está libre)
  const conElCampo = jugadores.some((p) => typeof p.released === 'boolean');
  const ocupadosPorSitio = new Set(ocupados.map((p) => p.slotId));
  const sigueLibre = (l) => !ocupadosPorSitio.has(l.slotId);
  const deLaPartida = huecosLiberados(jugadores)
    .map(aSitioLibre)
    .filter(sigueLibre);
  const enLaPartida = new Set(deLaPartida.map((d) => d.slotId));
  const libres = enPlazo
    ? [
        ...deLaPartida,
        ...(conElCampo
          ? []
          : liberados.filter(
              (l) => sigueLibre(l) && !enLaPartida.has(l.slotId),
            )),
      ]
    : [];
  // Su enlace se prepara (se pide, o se saca otro) solo si quien crea lo pide:
  // con el panel desplegado, o el que acaba de liberar
  const recienLiberados = new Set(liberados.map((l) => l.slotId));
  const pendiente = quickMatch.status === QuickMatchStatus.PENDING;
  const sinSuEquipo = enPlazo && pendiente ? sinEquipo(jugadores) : [];
  // Si hay una confirmación de «Liberar» abierta: la página
  // aplaza las discrepancias hasta que se cierre
  const hayConfirmacion = confirmacion.abierta;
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
    ocupados.length === 0 &&
    sinSuEquipo.length === 0 &&
    libres.length === 0 &&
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
            jugador.slotId,
          );
        } catch (error) {
          if (error?.errorCode !== YA_LIBRE) throw error;
          yaEstabaLibre = true;
        }
      }, textoDelFallo(t))
      .then((bien) => {
        if (!bien) return;
        focoTrasLiberar.current = jugador.participantId;
        // El enlace nuevo es el de su SITIO (`slotId`), no el de su cuenta;
        // sin él (una API anterior) no se puede pedir: no se ofrece
        const { slotId } = jugador;
        if (slotId)
          setLiberados((antes) => [
            ...antes.filter((l) => l.slotId !== slotId),
            { slotId, slot: jugador.slotName ?? jugador.name },
          ]);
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

  const resumen = [
    ocupados.length > 0 &&
      t('organiser.slots.claimedSummary', { count: ocupados.length }),
    sinSuEquipo.length > 0 &&
      t('organiser.slots.noTeamSummary', { count: sinSuEquipo.length }),
    libres.length > 0 &&
      t('organiser.slots.releasedSummary', { count: libres.length }),
  ].filter(Boolean);
  if (resumen.length === 0) resumen.push(t('organiser.slots.title'));

  return (
    <div className="mb-4" data-testid="huecos-de-la-partida">
      <button
        type="button"
        ref={plegableRef}
        aria-expanded={abierto}
        aria-controls={idContenido}
        onClick={() => setAbierto((a) => !a)}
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
        {(ocupados.length > 0 || libres.length > 0) && (
          <section
            aria-labelledby={tituloDeOcupados}
            className="rounded-tarjeta border border-contorno bg-tarjeta p-4"
          >
            <h2
              id={tituloDeOcupados}
              className="text-base font-semibold text-tinta"
            >
              {/* Solo sitios libres: su propio título */}
              {t(
                ocupados.length > 0
                  ? 'organiser.slots.claimedTitle'
                  : 'organiser.slots.releasedTitle',
              )}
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
                    className={`${BOTON_SECUNDARIO_DE_WHATSAPP} shrink-0`}
                  >
                    {t('organiser.slots.release')}
                  </button>
                </li>
              ))}
              {libres.map((l) => (
                <OtroEnlace
                  key={l.slotId}
                  prepara={abierto || recienLiberados.has(l.slotId)}
                  quickMatchId={quickMatch.id}
                  participantId={l.slotId}
                  slot={l.slot}
                  mensaje={mensajeDeLaInvitacion(t, {
                    nombre: l.slot,
                    campo: courseName,
                    fecha: new Date(),
                  })}
                />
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
                          className={BOTON_SECUNDARIO_DE_WHATSAPP}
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
          cuerpo={
            // Sin el nombre del sitio, sin repetir el suyo
            confirmacion.datos.slotName
              ? t('organiser.slots.confirmBody', {
                  name: confirmacion.datos.name,
                  slot: confirmacion.datos.slotName,
                })
              : t('organiser.slots.confirmBodyOwnSpot', {
                  name: confirmacion.datos.name,
                })
          }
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
