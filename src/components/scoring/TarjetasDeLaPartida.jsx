import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil } from 'lucide-react';
import {
  correctTeeGroupHoleUseCase,
  reopenTeeGroupCardUseCase,
  markTeeGroupNoShowUseCase,
  retireTeeGroupPlayerUseCase,
  deleteTeeGroupHoleUseCase,
  validateTeeGroupScoredHolesUseCase,
} from '../../composition';
import customToast from '../../utils/toast';
import StablefordCalculator from '../../domain/services/StablefordCalculator';
import { mensajeDeErrorDePartida } from '../../utils/erroresDePartida';
import { sinMarcadorEnJuego } from '../../domain/services/PartidasDeLaFranja';
import { conGenero } from '../../utils/genero';
import { formatoDeHandicapDeJuego } from '../../utils/formatoDeHandicap';
import CarruselDeTarjetas from './CarruselDeTarjetas';
import GolfFigure from './GolfFigure';
import Tarjeta from './Tarjeta';
import { BajoLaTarjeta, CabeceraDeLaTarjeta } from './piezasDeLaTarjeta';
import { marcasDeLosHoyos } from './marcasDeLaLeyenda';
import { ATENUADO } from './marcasDeLaTarjeta';
import { PuntosDeGolpes } from './marcasDeLaTarjeta';
import { useEsMovil } from '../../hooks/useEsMovil';
import { conLaMiaPrimero } from '../../utils/ordenDeLasTarjetas';
import { nombreDeLaBarra } from '../../utils/nombreDeLaBarra';
import { TournamentType } from '../../domain/value_objects/TournamentType';
import { ValidationStatus } from '../../domain/value_objects/ValidationStatus';
import { tieneHoyosValidados } from '../../domain/services/cuandoSeComparte';
import BotonDeCompartir from '../share/BotonDeCompartir';

const RECOGIDA = 'RECOGIDA';
const SIN_GOLPE = '';
const GOLPES = Array.from({ length: 15 }, (_, i) => i + 1);
// Las tarjetas cerradas se reabren; la que se juega, no
const CERRADAS = ['ENTREGADA', 'RETIRADO', 'NO_PRESENTADO'];
// Fallos que dicen que lo que se ve está viejo: se relee (BE #553).
// La tarjeta que ya estaba abierta no es un error: alguien se adelantó
const RELEER_TRAS_FALLO = ['SCORECARD_ALREADY_OPEN', 'PLAYER_HAS_STROKES'];
const SOLO_AVISO = ['SCORECARD_ALREADY_OPEN'];

/**
 * Las tarjetas de una partida de stroke play, hoyo a hoyo (FE #824, PR 7;
 * casos 12 y 15, decididos con Agustín el 11 oct 2026).
 *
 * Aquí se ARMAN los datos y viven las herramientas del organizador; cada
 * tarjeta la dibuja `Tarjeta`, la pieza única de toda la aplicación (22 dic
 * 2026: «la tarjeta que se haga con tres componentes diferentes no tiene
 * sentido»): la misma de la partida rápida, vertical y deslizable en el móvil
 * y tumbada en tablet y ordenador, con su leyenda debajo.
 *
 * La validación ya no es un color (el verde de lo validado se leía mal): el
 * hoyo validado se ve normal; el que aún no, atenuado; y el que no coincide
 * con el marcador, en rojo y con los dos golpes.
 *
 * El organizador, además: corregir un hoyo de una tarjeta que se juega (el lado
 * del jugador, el del marcador o los dos) o borrar lo anotado en él, reabrir una
 * cerrada, y marcar como no presentado a quien no salió o retirar a quien ya
 * jugó (BE #553); todo menos corregir, con confirmación. Lo que el
 * servidor contesta lo pide el padre de nuevo (`onCambio`).
 *
 * @param {Object} props
 * @param {Object} props.scoringView - La vista de la partida, en la forma de la de la Ryder
 * @param {string} [props.userId] - Quién mira
 * @param {boolean} props.organiza - Si quien mira organiza la competición
 * @param {() => void} props.onCambio - Tras un cambio que sale bien
 */
const TarjetasDeLaPartida = ({ scoringView, userId, organiza, onCambio }) => {
  const { t } = useTranslation('scoring');
  const { t: tc } = useTranslation('common');
  const { t: tCourses } = useTranslation('golfCourses');
  const esMovil = useEsMovil();
  const [corrigiendo, setCorrigiendo] = useState(null);
  const [confirmando, setConfirmando] = useState(null);
  // Adónde va el foco al acabar una acción: cuando el botón deja de estar
  // desactivado (CodeRabbit en la #844)
  const focoPendiente = useRef(null);
  // Cada tarjeta, para llevarle el foco si el botón que lo tenía desaparece
  const secciones = useRef(new Map());
  const [ocupado, setOcupado] = useState(false);

  const { strokePlay } = scoringView;
  const esMedal = strokePlay.tournamentType === TournamentType.MEDAL;
  const golpeDe = (userId, hoyo) =>
    scoringView.scores
      .find((s) => s.holeNumber === hoyo)
      ?.playerScores.find((p) => p.userId === userId) ?? null;
  // Cada jugador por su id, una vez por vista: el hándicap de juego y los pares
  // vienen en `players`, no en la tarjeta (QA del 21 oct 2026)
  const jugadores = useMemo(
    () => new Map(scoringView.players.map((p) => [p.userId, p])),
    [scoringView],
  );
  // Lo que se ve en cada hoyo: el golpe validado, los dos si no coinciden
  const textoDe = (golpe) => {
    if (!golpe) return '·';
    const uno = (valor, enviado) =>
      !enviado ? '·' : valor == null ? '—' : `${valor}`;
    if (golpe.validationStatus === ValidationStatus.MISMATCH) {
      return `${uno(golpe.ownScore, golpe.ownSubmitted)}/${uno(golpe.markerScore, golpe.markerSubmitted)}`;
    }
    return golpe.ownSubmitted
      ? uno(golpe.ownScore, true)
      : uno(golpe.markerScore, golpe.markerSubmitted);
  };

  useEffect(() => {
    if (ocupado || !focoPendiente.current) return;
    focoPendiente.current.focus();
    focoPendiente.current = null;
  }, [ocupado]);

  // El corrector se abre BAJO la tarjeta, que en el móvil son los 18 hoyos:
  // quedaba fuera de la pantalla y parecía que tocar el hoyo no hacía nada
  // (revisión del 22 dic 2026). Al abrirse, a la vista y con el foco en su
  // primer desplegable; al cerrarse, el foco vuelve a la casilla
  const corrector = useRef(null);
  const jugadorCorregido = corrigiendo?.jugador;
  const hoyoCorregido = corrigiendo?.hoyo;
  useEffect(() => {
    const panel = corrector.current;
    if (jugadorCorregido == null || !panel) return;
    panel.scrollIntoView?.({ block: 'nearest' });
    panel.querySelector('select')?.focus();
  }, [jugadorCorregido, hoyoCorregido]);
  const casillaDelHoyo = (jugador, hoyo) =>
    document.querySelector(`[data-testid="hoyo-${jugador}-${hoyo}"]`);

  const hacer = async (accion, aviso, alAcabar, despues, alFallar) => {
    setOcupado(true);
    let respuesta;
    try {
      respuesta = await accion();
    } catch (error) {
      const codigo = error?.errorCode;
      if (SOLO_AVISO.includes(codigo))
        customToast.info(mensajeDeErrorDePartida(t, error));
      else customToast.error(mensajeDeErrorDePartida(t, error));
      // Una confirmación no se queda abierta tras el error (QA 3)
      alFallar?.(codigo);
      if (RELEER_TRAS_FALLO.includes(codigo)) onCambio?.();
      return;
    } finally {
      setOcupado(false);
    }
    // Lo de después ya no es un fallo de la petición (/code-review)
    alAcabar?.();
    customToast.success(
      typeof aviso === 'string' ? t(aviso) : t(aviso.clave, aviso.params),
    );
    try {
      despues?.(respuesta);
      onCambio?.();
    } catch {
      // El refresco se reintenta solo con el sondeo
    }
  };

  const aValor = (golpe, enviado) =>
    !enviado ? SIN_GOLPE : golpe == null ? RECOGIDA : String(golpe);
  const abrirCorreccion = (jugador, hoyo) => {
    const golpe = golpeDe(jugador, hoyo);
    const propio = aValor(golpe?.ownScore, golpe?.ownSubmitted);
    const marcador = aValor(golpe?.markerScore, golpe?.markerSubmitted);
    setConfirmando(null);
    setCorrigiendo({
      jugador,
      hoyo,
      propio,
      marcador,
      propioAntes: propio,
      marcadorAntes: marcador,
      borrar: null,
    });
  };
  // Qué lados se pueden borrar: los que tienen algo anotado ahora, aunque haya
  // llegado con la hoja abierta (BE #553; revisor)
  const ladosParaBorrar = ({ jugador, hoyo }) => {
    const golpe = golpeDe(jugador, hoyo);
    const lados = [];
    if (golpe?.ownSubmitted) lados.push('own');
    if (golpe?.markerSubmitted) lados.push('marker');
    if (lados.length === 2) lados.push('both');
    return lados;
  };
  const borrarHoyo = () => {
    const { jugador, hoyo, borrar } = corrigiendo;
    hacer(
      () =>
        deleteTeeGroupHoleUseCase.execute(
          scoringView.matchId,
          jugador,
          hoyo,
          borrar,
        ),
      'partida.deleted',
      () => {
        setCorrigiendo(null);
        // La hoja se cierra: el foco, a la celda del hoyo (revisor)
        focoPendiente.current = casillaDelHoyo(jugador, hoyo);
      },
      undefined,
      // Si falla, la hoja sigue con lo que había
      () => setCorrigiendo((c) => (c ? { ...c, borrar: null } : c)),
    );
  };
  const golpeAEnviar = (valor) => (valor === RECOGIDA ? null : Number(valor));
  // Lo que se manda: los lados que cambian y tienen golpe. Una sola regla para
  // el botón y para el envío (/code-review)
  const ladosCambiados = ({ propio, marcador, propioAntes, marcadorAntes }) => {
    const lados = {};
    if (propio !== propioAntes && propio !== SIN_GOLPE)
      lados.ownScore = golpeAEnviar(propio);
    if (marcador !== marcadorAntes && marcador !== SIN_GOLPE)
      lados.markerScore = golpeAEnviar(marcador);
    return lados;
  };
  const guardarCorreccion = () => {
    const { jugador, hoyo } = corrigiendo;
    hacer(
      () =>
        correctTeeGroupHoleUseCase.execute(
          scoringView.matchId,
          jugador,
          hoyo,
          ladosCambiados(corrigiendo),
        ),
      'partida.corrected',
      () => {
        setCorrigiendo(null);
        focoPendiente.current = casillaDelHoyo(jugador, hoyo);
      },
    );
  };
  const hayCambios =
    Boolean(corrigiendo) && Object.keys(ladosCambiados(corrigiendo)).length > 0;
  // «Sin golpe» en un lado que tenía uno no lo borra (el servidor no borra):
  // sin decirlo, «Guardar» se quedaba apagado sin más (QA del 11 oct 2026)
  const quiereBorrar =
    Boolean(corrigiendo) &&
    ((corrigiendo.propio === SIN_GOLPE &&
      corrigiendo.propioAntes !== SIN_GOLPE) ||
      (corrigiendo.marcador === SIN_GOLPE &&
        corrigiendo.marcadorAntes !== SIN_GOLPE));

  // Sin nadie en juego que le marque (se fue, o ya entregó): valida el
  // organizador, de una vez, lo que anotó (BE #539)
  const porValidar = (jugador) =>
    scoringView.scores.filter((s) => {
      const golpe = s.playerScores.find((p) => p.userId === jugador);
      return golpe?.ownSubmitted && !golpe.markerSubmitted;
    }).length;

  // Si al marcar un no presentado viene alguien de otra partida, se dice
  const avisarSiVieneAlguien = (respuesta) => {
    const antes = new Set(strokePlay.cards.map((c) => c.userId));
    const tarjetas = respuesta?.strokePlay?.cards ?? [];
    const viene = tarjetas.find((c) => c.broughtIn && !antes.has(c.userId));
    // A quien viene a acompañar: al que marca (/code-review)
    const acompana = tarjetas.find((c) => c.userId === viene?.marksUserId);
    if (viene && acompana)
      customToast.info(
        t('partida.broughtInToast', {
          viene: viene.name,
          jugador: acompana.name,
        }),
      );
  };

  const selectorDeGolpe = (etiqueta, valor, onCambiar) => (
    <label className="flex min-w-0 flex-1 flex-col text-xs text-tinta-suave">
      {t(etiqueta)}
      <select
        aria-label={t(etiqueta)}
        value={valor}
        onChange={(e) => onCambiar(e.target.value)}
        className="mt-0.5 min-h-11 rounded-lg border border-borde px-2 text-sm"
      >
        <option value={SIN_GOLPE}>{t('partida.noScore')}</option>
        {GOLPES.map((g) => (
          <option key={g} value={String(g)}>
            {g}
          </option>
        ))}
        {strokePlay.pickedUpAllowed && (
          <option value={RECOGIDA}>{t('partida.pickedUp')}</option>
        )}
      </select>
    </label>
  );

  const total = (tarjeta) =>
    esMedal
      ? StablefordCalculator.formatToPar(tarjeta.totals.toParNet)
      : t('partida.points', { count: tarjeta.totals.points });

  // El golpe que se ve en un hoyo: el del jugador si lo anotó; si no, el que
  // le puso su marcador. `undefined`, sin anotar; `null`, la raya
  const golpeVisible = (golpe) => {
    if (golpe?.ownSubmitted) return golpe.ownScore;
    if (golpe?.markerSubmitted) return golpe.markerScore;
    return undefined;
  };

  // Lo que se sabe de un hoyo de una tarjeta, una vez: lo leen la casilla, la
  // columna de puntos o neto, las sumas y la leyenda
  const hoyoDe = (jugador, { holeNumber, par, strokeIndex }) => {
    const golpe = golpeDe(jugador, holeNumber);
    const estado = golpe?.validationStatus ?? ValidationStatus.PENDING;
    const visto = golpeVisible(golpe);
    const recibidos = golpe?.strokesReceivedThisHole ?? 0;
    const raya = visto === null;
    // La raya cuenta su doble bogey NETO (Agustín, 23 oct 2026), como en la
    // partida rápida
    const cuenta =
      visto === undefined || par == null
        ? null
        : raya
          ? StablefordCalculator.netDoubleBogey(par, recibidos)
          : visto;
    // Solo lo validado puntúa: es lo que suma el total de la cabecera
    const validado = estado === ValidationStatus.MATCH && cuenta != null;
    // «Golpes» suma TODO lo que se ve en la tarjeta, validado o no (Agustín,
    // 22 dic 2026, opción A): si no, la suma no cuadraba con los golpes que se
    // leen encima. En un descuadre, el lado del JUGADOR; sin golpe suyo, nada
    const descuadre = estado === ValidationStatus.MISMATCH;
    const paraSumar = !descuadre
      ? visto
      : golpe?.ownSubmitted
        ? golpe.ownScore
        : undefined;
    const sumado =
      paraSumar === undefined
        ? null
        : paraSumar === null
          ? par == null
            ? null
            : StablefordCalculator.netDoubleBogey(par, recibidos)
          : paraSumar;
    const extra = !validado
      ? null
      : esMedal
        ? cuenta - recibidos
        : StablefordCalculator.holePoints(cuenta, par, recibidos);
    return {
      holeNumber,
      par,
      strokeIndex,
      golpe,
      estado,
      visto,
      raya,
      recibidos,
      validado,
      golpes: sumado,
      extra,
      descuadre,
      sinValidar: estado === ValidationStatus.PENDING && visto !== undefined,
    };
  };

  // La casilla de un hoyo: la figura con los golpes recibidos, o los dos
  // golpes en rojo si no coinciden. Quien organiza la toca para corregirla
  const casillaDe = (jugador, name, hoyo, seToca) => {
    const dibujo = hoyo.descuadre ? (
      <span className="inline-flex min-h-7 items-center whitespace-nowrap rounded bg-error-suave px-1 text-[11px] font-semibold text-error">
        {textoDe(hoyo.golpe)}
        <span className="sr-only">{t('scorecard.legend.mismatch')}</span>
      </span>
    ) : (
      // Atenuado, lo que aún no ha validado su marcador. Al 70 %: al 50 % se
      // quedaba en 2,95:1 y al sol no se leía; así pasa de 4,5:1 en los dos
      // temas (5,2 en claro, 5,9 en oscuro) y se sigue distinguiendo
      <span
        className={hoyo.sinValidar ? `inline-flex ${ATENUADO}` : 'inline-flex'}
      >
        <GolfFigure
          score={hoyo.raya ? null : hoyo.visto}
          par={hoyo.par}
          pickedUp={hoyo.raya}
        />
        {hoyo.sinValidar && (
          <span className="sr-only">{t('scorecard.legend.pending')}</span>
        )}
      </span>
    );
    const contenido = (
      <span className="flex flex-col items-center gap-0.5">
        {dibujo}
        <PuntosDeGolpes
          golpes={hoyo.recibidos}
          // Con hándicap plus los cede: no es un golpe recibido
          titulo={t(
            hoyo.recibidos < 0
              ? 'scorecard.legend.strokeGiven'
              : 'scorecard.legend.strokeReceived',
          )}
        />
      </span>
    );
    return seToca ? (
      <button
        type="button"
        data-testid={`hoyo-${jugador}-${hoyo.holeNumber}`}
        data-estado={hoyo.estado}
        disabled={ocupado}
        // Con lo anotado y, si lo tiene, su estado: la etiqueta sustituye al
        // contenido de la celda, y con él al «sin validar» que lleva dentro
        // (CodeRabbit, 22 dic)
        aria-label={[
          t('partida.correct', {
            jugador: name,
            hoyo: hoyo.holeNumber,
            golpe: textoDe(hoyo.golpe),
          }),
          hoyo.descuadre && t('scorecard.legend.mismatch'),
          hoyo.sinValidar && t('scorecard.legend.pending'),
        ]
          .filter(Boolean)
          .join('. ')}
        onClick={() => abrirCorreccion(jugador, hoyo.holeNumber)}
        // Llena su celda: con un ancho mínimo propio no cabía en la columna de
        // la tarjeta tumbada entre 640 y 710 px, que es de ancho fijo
        className="inline-flex min-h-11 w-full items-center justify-center rounded hover:bg-tarjeta focus:outline-none focus-visible:ring-2 focus-visible:ring-tinta"
      >
        {contenido}
      </button>
    ) : (
      <span
        data-testid={`hoyo-${jugador}-${hoyo.holeNumber}`}
        data-estado={hoyo.estado}
        className="inline-flex justify-center"
      >
        {contenido}
      </span>
    );
  };

  const suma = (hoyos, campo) => {
    const valores = hoyos.map((h) => h[campo]).filter((v) => v != null);
    return valores.length === 0 ? null : valores.reduce((a, v) => a + v, 0);
  };

  const tarjetaDe = (tarjeta) => {
    const { userId: jugador, name, cardStatus, teeGender } = tarjeta;
    const seJuega = cardStatus === 'JUGANDO';
    const confirmaEsta = confirmando?.jugador === jugador ? confirmando : null;
    const sinMarcador =
      organiza && sinMarcadorEnJuego(strokePlay.cards, jugador);
    // Sin ningún hoyo solo suyo no hay nada que validar de una vez (revisor)
    const cuantosPorValidar = sinMarcador ? porValidar(jugador) : 0;
    // Si el lado elegido para borrar ya no está (llegó un cambio), se vuelve a elegir (/code-review)
    const enEsta = corrigiendo?.jugador === jugador ? corrigiendo : null;
    const pasoDeBorrar =
      enEsta &&
      ['own', 'marker', 'both'].includes(enEsta.borrar) &&
      !ladosParaBorrar(enEsta).includes(enEsta.borrar)
        ? 'eligiendo'
        : (enEsta?.borrar ?? null);

    const suBarra = jugadores.get(jugador);
    const barra = suBarra?.color
      ? nombreDeLaBarra(tCourses, {
          color: suBarra.color,
          gender: suBarra.teeGender,
        })
      : null;

    const hcpDeJuego = formatoDeHandicapDeJuego(suBarra?.playingHandicap);

    const cabecera = (
      <div
        data-testid={`cabecera-${jugador}`}
        className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1"
      >
        {/* El nombre en su línea, entero (puede partir en dos), y debajo el
            hándicap de juego y las barras, como en la partida rápida: en una
            sola línea, un nombre largo se cortaba a 360 px (22 dic 2026) */}
        <div className="min-w-0 basis-full sm:basis-auto">
          <p
            data-testid={`nombre-${jugador}`}
            className="break-words font-semibold text-tinta"
          >
            {name}
          </p>
          {(hcpDeJuego !== null || barra) && (
            <p className="flex flex-wrap items-baseline gap-x-1 text-[11px] text-tinta-suave">
              {hcpDeJuego !== null && (
                <span
                  data-testid={`hcp-de-juego-${jugador}`}
                  className="whitespace-nowrap"
                >
                  <span aria-hidden="true">
                    {t('scorecard.playingHandicapShort', { value: hcpDeJuego })}
                  </span>
                  <span className="sr-only">
                    {t('scorecard.playingHandicap', { value: hcpDeJuego })}
                  </span>
                </span>
              )}
              {hcpDeJuego !== null && barra && (
                <span aria-hidden="true">·</span>
              )}
              {/* Desde qué barras juega, con su (M)/(F). Sin color, nada */}
              {barra && (
                <span
                  data-testid={`barras-${jugador}`}
                  className="whitespace-nowrap"
                >
                  {barra}
                </span>
              )}
            </p>
          )}
        </div>
        <span className="rounded-full bg-tarjeta px-2 py-0.5 text-xs text-tinta">
          {t(`partida.cardStatus.${cardStatus}`, conGenero(teeGender))}
        </span>
        {/* A la derecha, en un grupo que no se parte: el total y «Compartir»
                  (con algún hoyo validado, ADR-069), compacto (a 360 px, el icono) */}
        <span
          data-testid={`cabecera-${jugador}-derecha`}
          className="ml-auto flex shrink-0 flex-nowrap items-center gap-2"
        >
          {cardStatus === 'NO_PRESENTADO' ? (
            // Sin «PAR · tras 0 hoyos»: no jugó (#854)
            <span className="text-sm font-bold text-tinta-suave">
              {t('partida.noShowTotal')}
            </span>
          ) : (
            <>
              <span className="text-sm font-bold text-tinta">
                {total(tarjeta)}
              </span>
              <span className="text-xs text-tinta-suave">
                {t('partida.thru', { count: tarjeta.totals.thru })}
              </span>
            </>
          )}
          {tieneHoyosValidados(scoringView.scores, jugador) && (
            <BotonDeCompartir
              kind="SCORECARD"
              scope="STROKE_GROUP"
              targetId={scoringView.matchId}
              subjectId={jugador}
              que="SCORECARD"
              etiqueta={tc('share.cardOf', { name })}
              compacto
            />
          )}
        </span>
      </div>
    );

    // Las herramientas de quien organiza, bajo la tarjeta de ese jugador
    const herramientas = (
      <>
        {corrigiendo?.jugador === jugador && (
          <div
            ref={corrector}
            data-testid={`corregir-${jugador}-${corrigiendo.hoyo}`}
            className="space-y-2 rounded-lg border border-contorno bg-tarjeta p-2"
          >
            <p className="flex items-center gap-1 text-xs font-semibold text-tinta">
              <Pencil className="h-3 w-3" />
              {t('partida.correctingHole', { hoyo: corrigiendo.hoyo })}
            </p>
            {/* Mientras se elige qué borrar, no se corrige a la vez (revisor) */}
            {pasoDeBorrar == null && (
              <div className="flex flex-wrap gap-2">
                {selectorDeGolpe('partida.ownSide', corrigiendo.propio, (v) =>
                  setCorrigiendo((c) => ({ ...c, propio: v })),
                )}
                {selectorDeGolpe(
                  'partida.markerSide',
                  corrigiendo.marcador,
                  (v) => setCorrigiendo((c) => ({ ...c, marcador: v })),
                )}
              </div>
            )}
            {quiereBorrar && pasoDeBorrar == null && (
              <p className="text-xs text-aviso">{t('partida.cannotClear')}</p>
            )}
            {/* Borrar lo anotado, por lados y con confirmación (BE #553) */}
            {ladosParaBorrar(corrigiendo).length > 0 &&
              pasoDeBorrar == null && (
                <button
                  type="button"
                  disabled={ocupado}
                  // Al volver de «Cancelar», el foco aquí (/code-review)
                  autoFocus={corrigiendo.focoEnBorrar}
                  onClick={() =>
                    setCorrigiendo((c) => ({ ...c, borrar: 'eligiendo' }))
                  }
                  className="min-h-11 rounded-lg border border-error/40 px-3 text-sm text-error"
                >
                  {t('partida.deleteScored')}
                </button>
              )}
            {pasoDeBorrar === 'eligiendo' && (
              <div className="flex flex-wrap gap-2">
                {ladosParaBorrar(corrigiendo).map((lado, i) => (
                  <button
                    key={lado}
                    type="button"
                    disabled={ocupado}
                    // Cada paso deja el foco en el siguiente (/code-review)
                    autoFocus={i === 0}
                    onClick={() =>
                      setCorrigiendo((c) => ({ ...c, borrar: lado }))
                    }
                    className="min-h-11 rounded-lg border border-error/40 px-3 text-sm text-error"
                  >
                    {t(`partida.deleteSide.${lado}`)}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() =>
                    setCorrigiendo((c) => ({
                      ...c,
                      borrar: null,
                      focoEnBorrar: true,
                    }))
                  }
                  className="min-h-11 rounded-lg px-3 text-sm text-tinta-suave"
                >
                  {t('partida.cancel')}
                </button>
              </div>
            )}
            {['own', 'marker', 'both'].includes(pasoDeBorrar) && (
              <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg bg-aviso-suave p-2 text-xs text-aviso">
                <span className="w-full">
                  {t(`partida.deleteConfirm.${corrigiendo.borrar}`, {
                    hoyo: corrigiendo.hoyo,
                    jugador: name,
                  })}
                </span>
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={borrarHoyo}
                  className="min-h-11 rounded-md bg-aviso px-3 font-semibold text-sobre-contraste"
                >
                  {t('partida.yes')}
                </button>
                <button
                  type="button"
                  disabled={ocupado}
                  autoFocus
                  onClick={() =>
                    setCorrigiendo((c) => ({ ...c, borrar: 'eligiendo' }))
                  }
                  className="min-h-11 rounded-md px-3"
                >
                  {t('partida.no')}
                </button>
              </div>
            )}
            {pasoDeBorrar == null && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={ocupado || !hayCambios}
                  onClick={guardarCorreccion}
                  className="min-h-11 rounded-lg bg-contraste px-3 text-sm font-semibold text-sobre-contraste disabled:opacity-50"
                >
                  {t('partida.save')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const { jugador: suJugador, hoyo: suHoyo } = corrigiendo;
                    setCorrigiendo(null);
                    casillaDelHoyo(suJugador, suHoyo)?.focus();
                  }}
                  className="min-h-11 rounded-lg px-3 text-sm text-tinta-suave"
                >
                  {t('partida.cancel')}
                </button>
              </div>
            )}
          </div>
        )}

        {sinMarcador && (
          <p className="text-xs text-aviso">{t('partida.noMarkerInPlay')}</p>
        )}
        {organiza && (
          <div className="flex flex-wrap gap-2">
            {cuantosPorValidar > 0 && (
              <button
                type="button"
                disabled={ocupado}
                aria-label={t('partida.validateScored', { jugador: name })}
                onClick={(e) =>
                  setConfirmando({
                    jugador,
                    accion: 'validar',
                    cuantos: cuantosPorValidar,
                    origen: e.currentTarget,
                  })
                }
                className="min-h-11 rounded-lg border border-tinta px-3 text-sm font-semibold text-tinta"
              >
                {t('partida.validateScoredShort')}
              </button>
            )}
            {CERRADAS.includes(cardStatus) && (
              <button
                type="button"
                disabled={ocupado}
                aria-label={t('partida.reopen', { jugador: name })}
                onClick={(e) =>
                  setConfirmando({
                    jugador,
                    accion: 'reabrir',
                    origen: e.currentTarget,
                  })
                }
                className="min-h-11 rounded-lg border border-borde px-3 text-sm text-tinta"
              >
                {t('partida.reopenShort')}
              </button>
            )}
            {/* Si ya jugó, no es un no presentado: se le retira (BE #553) */}
            {seJuega && tarjeta.played && (
              <button
                type="button"
                disabled={ocupado}
                aria-label={t(
                  'partida.retirePlayer',
                  conGenero(teeGender, { jugador: name }),
                )}
                onClick={(e) =>
                  setConfirmando({
                    jugador,
                    accion: 'retirar',
                    origen: e.currentTarget,
                  })
                }
                className="min-h-11 rounded-lg border border-borde px-3 text-sm text-tinta"
              >
                {t('partida.retirePlayerShort')}
              </button>
            )}
            {seJuega && !tarjeta.played && (
              <button
                type="button"
                disabled={ocupado}
                aria-label={t(
                  'partida.noShow',
                  conGenero(teeGender, { jugador: name }),
                )}
                onClick={(e) =>
                  setConfirmando({
                    jugador,
                    accion: 'noPresentado',
                    origen: e.currentTarget,
                  })
                }
                className="min-h-11 rounded-lg border border-borde px-3 text-sm text-tinta"
              >
                {t('partida.noShowShort', conGenero(teeGender))}
              </button>
            )}
          </div>
        )}

        {confirmaEsta && (
          <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg bg-aviso-suave p-2 text-xs text-aviso">
            {/* El texto en su línea, los botones debajo (gemelo de «Cerrar la franja») */}
            <span className="w-full">
              {confirmaEsta.accion === 'validar'
                ? t('partida.validateScoredConfirm', {
                    jugador: name,
                    count: confirmaEsta.cuantos,
                  })
                : confirmaEsta.accion === 'reabrir'
                  ? t('partida.reopenConfirm', { jugador: name })
                  : confirmaEsta.accion === 'retirar'
                    ? t(
                        'partida.retirePlayerConfirm',
                        conGenero(teeGender, { jugador: name }),
                      )
                    : t(
                        'partida.noShowConfirm',
                        conGenero(teeGender, { jugador: name }),
                      )}
            </span>
            <button
              type="button"
              disabled={ocupado}
              onClick={() => {
                // Con éxito, el botón que la abrió suele desaparecer: a la tarjeta (/code-review)
                const cerrar = () => {
                  setConfirmando(null);
                  focoPendiente.current = secciones.current.get(jugador);
                };
                // Tras un fallo, el foco vuelve al botón que la abrió (revisor)
                // Si se relee, su botón puede desaparecer: a la tarjeta (revisor)
                const alFallar = (codigo) => {
                  setConfirmando(null);
                  focoPendiente.current = RELEER_TRAS_FALLO.includes(codigo)
                    ? secciones.current.get(jugador)
                    : confirmaEsta.origen;
                };
                if (confirmaEsta.accion === 'reabrir') {
                  hacer(
                    () =>
                      reopenTeeGroupCardUseCase.execute(
                        scoringView.matchId,
                        jugador,
                      ),
                    'partida.reopened',
                    cerrar,
                    undefined,
                    alFallar,
                  );
                } else if (confirmaEsta.accion === 'validar') {
                  hacer(
                    () =>
                      validateTeeGroupScoredHolesUseCase.execute(
                        scoringView.matchId,
                        jugador,
                      ),
                    {
                      clave: 'partida.scoredValidated',
                      params: { count: confirmaEsta.cuantos },
                    },
                    cerrar,
                    undefined,
                    alFallar,
                  );
                } else if (confirmaEsta.accion === 'retirar') {
                  hacer(
                    () =>
                      retireTeeGroupPlayerUseCase.execute(
                        scoringView.matchId,
                        jugador,
                      ),
                    {
                      clave: 'partida.retiredByOrganiser',
                      params: conGenero(teeGender),
                    },
                    cerrar,
                    undefined,
                    alFallar,
                  );
                } else {
                  hacer(
                    () =>
                      markTeeGroupNoShowUseCase.execute(
                        scoringView.matchId,
                        jugador,
                      ),
                    {
                      clave: 'partida.markedNoShow',
                      params: conGenero(teeGender),
                    },
                    cerrar,
                    avisarSiVieneAlguien,
                    alFallar,
                  );
                }
              }}
              className="min-h-11 rounded-md bg-aviso px-3 font-semibold text-sobre-contraste"
            >
              {t('partida.yes')}
            </button>
            <button
              type="button"
              onClick={() => {
                // El foco vuelve al botón que la abrió (/code-review)
                const { origen } = confirmaEsta;
                setConfirmando(null);
                origen?.focus();
              }}
              className="min-h-11 rounded-md px-3"
            >
              {t('partida.no')}
            </button>
          </div>
        )}
      </>
    );
    const hayHerramientas =
      organiza || Boolean(enEsta) || Boolean(confirmaEsta);
    const pie = hayHerramientas ? (
      <div className="space-y-2">{herramientas}</div>
    ) : null;

    const esMia = jugador === userId;
    // La tarjeta de SU barra. Si el jugador no viene en `players`, los hoyos
    // sin par ni hándicap del hoyo: no se inventan los de otro (QA del 21 oct
    // 2026; `holes` lleva los del primer jugador)
    const hoyos = (
      jugadores.get(jugador)?.holeCard ??
      scoringView.holes.map((h) => ({ ...h, par: null, strokeIndex: null }))
    ).map((h) => hoyoDe(jugador, h));
    const ida = hoyos.filter((h) => h.holeNumber <= 9);
    const vuelta = hoyos.filter((h) => h.holeNumber > 9);
    const conVuelta = vuelta.length > 0;
    const cifra = (valor) =>
      valor == null ? null : (
        <span className="text-xs font-semibold text-tinta">{valor}</span>
      );

    return (
      <section
        key={jugador}
        data-testid={`tarjeta-${jugador}`}
        tabIndex={-1}
        ref={(el) => {
          if (el) secciones.current.set(jugador, el);
          else secciones.current.delete(jugador);
        }}
        className="rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-tinta"
      >
        {cardStatus === 'NO_PRESENTADO' ? (
          // La de un no presentado no enseña golpes: los que metiera su
          // marcador no son suyos (QA del 11 oct 2026)
          <div
            data-testid={`tarjeta-sin-golpes-${jugador}`}
            className={`rounded-xl border overflow-hidden ${esMia ? 'border-tinta' : 'border-linea'}`}
          >
            <CabeceraDeLaTarjeta esMia={esMia}>{cabecera}</CabeceraDeLaTarjeta>
            <BajoLaTarjeta pie={pie} />
          </div>
        ) : (
          <Tarjeta
            vertical={esMovil}
            casillasTactiles={organiza && seJuega}
            clave={jugador}
            testId={`tarjeta-dibujo-${jugador}`}
            esMia={esMia}
            cabecera={cabecera}
            columnaExtra={t(
              esMedal ? 'scorecard.netShort' : 'scorecard.pointsShort',
            )}
            hoyos={hoyos.map((h) => ({
              holeNumber: h.holeNumber,
              par: h.par,
              strokeIndex: h.strokeIndex,
              casilla: casillaDe(jugador, name, h, organiza && seJuega),
              extra: cifra(h.extra),
            }))}
            sumas={{
              ida: conVuelta ? (suma(ida, 'golpes') ?? 0) : undefined,
              vuelta: conVuelta ? (suma(vuelta, 'golpes') ?? 0) : undefined,
              // Sin nada validado, cero: la fila sigue, con su «-»
              total: suma(hoyos, 'golpes') ?? 0,
            }}
            sumasExtra={{
              ida: conVuelta ? cifra(suma(ida, 'extra')) : undefined,
              vuelta: conVuelta ? cifra(suma(vuelta, 'extra')) : undefined,
              total: cifra(suma(hoyos, 'extra')),
            }}
            marcas={marcasDeLosHoyos(
              hoyos.map((h) => ({
                // La raya y el descuadre no dibujan figura
                golpes: h.descuadre || h.raya ? null : (h.visto ?? null),
                par: h.par,
                recibidos: h.recibidos,
                descuadre: h.descuadre,
                sinValidar: h.sinValidar,
              })),
            )}
            pie={pie}
          />
        )}
      </section>
    );
  };

  // En el móvil, una tarjeta cada vez y deslizables, como en la partida
  // rápida, con la de quien mira la primera. Se ordena lo que se PINTA: el
  // resto sigue por orden de salida
  if (esMovil) {
    return (
      <CarruselDeTarjetas
        tarjetas={conLaMiaPrimero(strokePlay.cards, {
          esMia: (tarjeta) => tarjeta.userId === userId,
        }).map((tarjeta) => ({
          clave: tarjeta.userId,
          nombre: tarjeta.name,
          contenido: tarjetaDe(tarjeta),
        }))}
      />
    );
  }

  return <div className="space-y-4">{strokePlay.cards.map(tarjetaDe)}</div>;
};

export default TarjetasDeLaPartida;
