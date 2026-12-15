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
import { Team } from '../../domain/value_objects/Team';
import QuickMatchStatus from '../../domain/value_objects/QuickMatchStatus';
import {
  huecosLibres,
  huecosOcupados,
  sinEquipo,
  ventanaDeLosHuecosAbierta,
} from '../../domain/services/huecosDeLaPartida';
import InvitadoPorWhatsApp from './InvitadoPorWhatsApp';
import { InviteTargetKind } from '../../domain/value_objects/InviteLink';
import { mensajeDeLaInvitacion } from '../../utils/mensajeDeLaInvitacion';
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

/** El teléfono que trajo el asistente para ese invitado, por su nombre. */
const telefonoDe = (telefonos, jugador) =>
  telefonos.find(
    (x) =>
      (x.firstName ?? null) === (jugador.firstName ?? null) &&
      (x.lastName ?? null) === (jugador.lastName ?? null),
  )?.telefono ?? null;

/**
 * Los invitados por WhatsApp de la partida rápida, para su creador (R1-R5,
 * ADR-067), PLEGADOS bajo la cabecera: una línea («Por WhatsApp: Juan ·
 * Enviar») que se despliega al tocarla, para que la anotación casi no se
 * mueva. Dentro: cada invitado que aún no ha entrado, con su enlace personal
 * («Enviar por WhatsApp», «Sacar otro enlace»); quien ya entró, con «Liberar»
 * (si no era él, se libera y se le manda otro); y poner equipo a quien entró
 * sin él (datos de antes). Hasta 48 h después de terminar. Ya no hay enlace
 * de grupo en la partida rápida.
 *
 * Desplegada una vez, cada invitado se queda montado (su enlace ya pedido). Con
 * una confirmación abierta no se desmonta aunque la relectura de cada 10 s ya
 * no lo traiga: se queda hasta que se cierra.
 *
 * @param {Object} props
 * @param {Object} props.quickMatch - El DTO de la partida
 * @param {string|null} props.courseName
 * @param {() => void} props.refetch
 * @param {Date} [props.ahora]
 * @param {Array<{firstName: string, lastName: string|null, telefono: string}>} [props.telefonos]
 *   - Los de la agenda que trajo el asistente al crearla, solo en memoria
 * @param {(abierta: boolean) => void} [props.alCambiarLaConfirmacion] - Si hay
 *   una confirmación abierta, para que la página no apile otro diálogo
 */
const HuecosDeLaPartida = ({
  quickMatch,
  courseName,
  refetch,
  ahora = new Date(),
  telefonos = [],
  alCambiarLaConfirmacion,
}) => {
  const { t, i18n } = useTranslation('invitations');
  const idContenido = useId();
  const tituloDeOcupados = useId();
  const tituloPorEnviar = useId();
  const tituloSinEquipo = useId();
  const [abierto, setAbierto] = useState(false);
  // Los invitados con «Sacar otro» abierto, por id, con sus datos: no se
  // desmontan aunque la relectura ya no los traiga
  const [conConfirmacion, setConConfirmacion] = useState(() => new Map());
  const confirmacion = useConfirmacion();
  // Los jugadores con su equipo en vuelo: uno que acaba no reactiva otro
  const [poniendoEquipo, setPoniendoEquipo] = useState(() => new Set());
  // Si ya se desplegó alguna vez: hasta entonces no se piden los enlaces
  const [desplegada, setDesplegada] = useState(false);

  const enPlazo = ventanaDeLosHuecosAbierta(quickMatch, ahora);
  const jugadores = quickMatch.participants ?? [];
  const libres = enPlazo ? huecosLibres(jugadores) : [];
  const ocupados = enPlazo ? huecosOcupados(jugadores) : [];
  const pendiente = quickMatch.status === QuickMatchStatus.PENDING;
  const sinSuEquipo = enPlazo && pendiente ? sinEquipo(jugadores) : [];
  const porEnviar = [
    ...libres,
    ...[...conConfirmacion.values()].filter(
      (p) => !libres.some((l) => l.participantId === p.participantId),
    ),
  ];
  const confirmandoEnlace = conConfirmacion.size > 0;

  const alCambiarLaDe = (jugador) => (abierta) =>
    setConConfirmacion((antes) => {
      const ahora = new Map(antes);
      if (abierta) ahora.set(jugador.participantId, jugador);
      else ahora.delete(jugador.participantId);
      return ahora;
    });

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
    porEnviar.length === 0 &&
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
  if (libres.length > 0) resumen.push(t('organiser.slots.sendAction'));
  if (resumen.length === 0) resumen.push(t('organiser.slots.title'));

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
        {desplegada && porEnviar.length > 0 && (
          <section
            aria-labelledby={tituloPorEnviar}
            className="rounded-tarjeta border border-contorno bg-tarjeta p-4"
          >
            <h2
              id={tituloPorEnviar}
              className="text-base font-semibold text-tinta"
            >
              {t('organiser.slots.pendingTitle')}
            </h2>
            <p className="mt-1 text-sm text-tinta-suave">
              {t('organiser.slots.pendingHint')}
            </p>
            <ul className="mt-3 flex flex-col gap-4">
              {porEnviar.map((p) => (
                <InvitadoPorWhatsApp
                  key={p.participantId}
                  targetKind={InviteTargetKind.QUICK_MATCH}
                  targetId={quickMatch.id}
                  personalFor={p.participantId}
                  nombre={p.name}
                  mensaje={mensajeDeLaInvitacion(t, {
                    nombre: p.name,
                    campo: courseName,
                    fecha: quickMatch.playedAt ?? quickMatch.createdAt ?? null,
                    idioma: i18n?.language,
                  })}
                  telefono={telefonoDe(telefonos, p)}
                  alCambiarLaConfirmacion={alCambiarLaDe(p)}
                />
              ))}
            </ul>
          </section>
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
