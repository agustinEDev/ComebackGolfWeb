import { AL_PASAR } from '../ui/clasesDeComportamiento';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  CalendarDays,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  getScheduleUseCase,
  getCompetitionGolfCoursesUseCase,
  createRoundUseCase,
  updateRoundUseCase,
  deleteRoundUseCase,
  takeTeeWindowPlaceUseCase,
  releaseTeeWindowPlaceUseCase,
  joinWaitingListUseCase,
  leaveWaitingListUseCase,
} from '../../composition';
import {
  situacionEnLasFranjas,
  destinosParaMover,
  sinFranja as sinFranjaDe,
} from '../../domain/services/PlazasEnFranjas';
import {
  AccionDelJugador,
  JugadoresDeLaFranja,
  SinFranja,
} from './PlazasDeLaFranja';
import PartidasEnLaFranja from './PartidasEnLaFranja';
import MisPartidas from './MisPartidas';
import customToast from '../../utils/toast';
import { useCargaCancelableEffect } from '../../hooks/useCargaCancelableEffect';
import { mensajeConJugadores } from '../../utils/erroresConJugadores';
import { FRANJAS, diasDelTorneo, franjasLibres } from '../../utils/agenda';
import { aCamposDeLaCompeticion } from '../../utils/camposDeLaCompeticion';
import {
  avisoDeLaFranja,
  errorDeLaFranja,
  numeroDeSalidas,
  cupoDeLaHoja,
  hojaPropuesta,
  INTERVALO_MINIMO,
  INTERVALO_MAXIMO,
  TAMANOS_DE_PARTIDA,
} from '../../domain/value_objects/HojaDeSalidas';
import { mensajeDelError } from '../../utils/mensajeDelError';

/** La hoja del formulario como la pide la API. */
const aTeeSheet = (hoja) => ({
  first_tee_time: hoja.primera,
  last_tee_time: hoja.ultima,
  interval_minutes: hoja.intervalo,
  group_size: hoja.tamano,
});

/**
 * La franja nueva con las horas propuestas de `franja`, si el organizador no
 * las ha tocado; el intervalo y el tamaño que eligió se quedan.
 */
const conHorasDe = (franja, nueva) => {
  if (nueva.tocada) return nueva;
  const { primera, ultima } = hojaPropuesta(franja);
  return { ...nueva, hoja: { ...nueva.hoja, primera, ultima } };
};

/**
 * La franja nueva que se está añadiendo, corregida tras releer: si el día o la
 * franja elegidos ya no están libres (otro organizador, o un cambio de la
 * competición), lo siguiente libre en vez de enviar algo que el selector ya no
 * enseña (revisor); sin hueco en ningún día, null. Si sigue valiendo, la misma
 * (el mismo objeto: así se sabe que no hay nada que corregir).
 */
const corregirNueva = (nueva, diasConHueco, franjas) => {
  const dia = diasConHueco.includes(nueva.dia) ? nueva.dia : diasConHueco[0];
  const libres = dia ? franjasLibres(franjas, dia) : [];
  const franja = libres.includes(nueva.franja) ? nueva.franja : libres[0];
  // El campo no se corrige aquí: lo resuelve `campoVigente` al pintar y al
  // guardar (corregirlo en un efecto dejaba un hueco; CI de la #838)
  if (dia === nueva.dia && franja === nueva.franja) return nueva;
  if (!dia) return null;
  return conHorasDe(franja, { ...nueva, dia, franja });
};

/** La hoja guardada de una franja, como la usa el formulario. */
const deTeeSheet = (teeSheet) => ({
  primera: teeSheet.firstTeeTime,
  ultima: teeSheet.lastTeeTime,
  intervalo: teeSheet.intervalMinutes,
  tamano: teeSheet.groupSize,
});

/**
 * Los campos de una hoja de salidas, con su resumen en vivo y su error.
 * Controlado: recibe la hoja y devuelve la nueva.
 */
// Qué campo marcar con cada error de la hoja
const CAMPOS_DEL_ERROR = {
  teeTimeFormat: ['primera', 'ultima'],
  lastBeforeFirst: ['ultima'],
  intervalRange: ['intervalo'],
  groupSize: ['tamano'],
  firstTeePassed: ['primera'],
};

const CamposDeLaHoja = ({ hoja, dia, primeraAntes, onCambio, resumenId }) => {
  const { t } = useTranslation('schedule');
  const error = errorDeLaFranja({ dia, hoja, primeraAntes });
  // El cambio de hora, con la zona del móvil: avisa sin bloquear (CodeRabbit)
  const aviso = avisoDeLaFranja({ dia, hoja });
  const errorId = `${resumenId}-error`;
  // El campo que falla se marca y apunta a su error (revisor)
  const marca = (campo) =>
    CAMPOS_DEL_ERROR[error]?.includes(campo)
      ? { 'aria-invalid': true, 'aria-describedby': errorId }
      : {};
  const cambia = (cambios) => onCambio({ ...hoja, ...cambios });
  const campo = 'min-h-9 rounded-lg border border-linea px-2 py-1 text-sm';
  // Safari en iOS dibuja `input[type="time"]` como control nativo que IMPONE su
  // ancho y su alto: «Última salida» se salía de la tarjeta (21 dic 2026), como
  // les pasó a las fechas (FE #648). Solo lo libera quitarle la apariencia nativa;
  // y con alto propio en todos los campos, que sin apariencia y vacío queda en una raya
  const hora = `mt-0.5 block w-full min-w-0 max-w-full appearance-none text-left [&::-webkit-date-and-time-value]:text-left ${campo}`;
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <label className="min-w-0 text-xs text-tinta-suave">
          {t('franjas.firstTee')}
          <input
            type="time"
            aria-label={t('franjas.firstTee')}
            {...marca('primera')}
            value={hoja.primera}
            onChange={(e) => cambia({ primera: e.target.value })}
            className={hora}
          />
        </label>
        <label className="min-w-0 text-xs text-tinta-suave">
          {t('franjas.lastTee')}
          <input
            type="time"
            aria-label={t('franjas.lastTee')}
            {...marca('ultima')}
            value={hoja.ultima}
            onChange={(e) => cambia({ ultima: e.target.value })}
            className={hora}
          />
        </label>
        <label className="text-xs text-tinta-suave">
          {t('franjas.interval')}
          <input
            type="number"
            aria-label={t('franjas.interval')}
            {...marca('intervalo')}
            min={INTERVALO_MINIMO}
            max={INTERVALO_MAXIMO}
            value={Number.isNaN(hoja.intervalo) ? '' : hoja.intervalo}
            onChange={(e) =>
              cambia({
                intervalo: e.target.value === '' ? NaN : Number(e.target.value),
              })
            }
            className={`mt-0.5 block w-full ${campo}`}
          />
        </label>
        <label className="text-xs text-tinta-suave">
          {t('franjas.groupSize')}
          <select
            aria-label={t('franjas.groupSize')}
            {...marca('tamano')}
            value={String(hoja.tamano)}
            onChange={(e) => cambia({ tamano: Number(e.target.value) })}
            className={`mt-0.5 block w-full ${campo}`}
          >
            {TAMANOS_DE_PARTIDA.map((n) => (
              <option key={n} value={String(n)}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-xs text-tinta-suave">{t('franjas.lastTeeHint')}</p>
      {!error && aviso && (
        <p
          data-testid={`${resumenId}-aviso`}
          role="status"
          className="text-sm text-aviso"
        >
          {t(`franjas.errors.${aviso}`)}
        </p>
      )}
      {error ? (
        <p id={errorId} role="alert" className="text-sm text-error">
          {t(`franjas.errors.${error}`)}
        </p>
      ) : (
        <p data-testid={resumenId} className="text-sm text-tinta">
          {t('franjas.capacity', {
            count: numeroDeSalidas(hoja),
            tamano: hoja.tamano,
            cupo: cupoDeLaHoja(hoja),
          })}
        </p>
      )}
    </>
  );
};

/**
 * Las franjas de un Stableford o un Medal, en la ficha (FE #824, PR 3).
 *
 * La hermana de `AgendaDeLaCompeticion` para el stroke play: por jornada,
 * cada franja con su hoja de salidas —primera y última salida, intervalo y
 * jugadores por partida—, su cupo y quién hay. El organizador las añade, las
 * cambia en línea y las borra aquí mismo. Hasta tres por jornada (mañana,
 * tarde y noche), con unas horas propuestas que se cambian antes de guardar
 * (Agustín, 10 oct 2026).
 *
 * Las reglas que rompen otras cosas (solaparse en el mismo campo, dejar a
 * alguien sin plaza, partidas que ya no caben) las decide el servidor: su
 * motivo se enseña tal cual y lo escrito se conserva.
 *
 * @param {Object} props
 * @param {string} props.competitionId
 * @param {string} props.startDate - YYYY-MM-DD
 * @param {string} props.endDate - YYYY-MM-DD
 * @param {boolean} props.canManage - Si quien mira la organiza y aún no ha empezado
 * @param {number} props.maxPlayers - El máximo de jugadores, para avisar si no caben
 * @param {string} [props.version] - Cambia cuando cambia la competición: se relee
 * @param {number} [props.versionCampos] - Cambia cuando cambian los campos
 * @param {(agenda: Object|null) => void} [props.onAgenda] - Lo leído, para la ficha
 * @param {string} [props.userId] - Quién mira
 * @param {string} [props.genero] - El suyo: «la 1.ª en espera» a una jugadora
 * @param {number|null} [props.miCategoria] - La suya, si salió más de una, para «Tu partida»
 * @param {boolean} [props.estoyInscrito] - Si quien mira es un inscrito aprobado
 * @param {boolean} [props.puedeElegir] - Si el jugador elige ya (inscripciones abiertas)
 * @param {number} [props.maxMatchdaysPerPlayer] - Jornadas por jugador
 * @param {Array<{userId: string, userName: string}>} [props.inscritos] - Aprobados, para los nombres
 * @param {boolean} [props.puedeColocar] - El organizador coloca y mueve (hasta iniciar)
 * @param {boolean} [props.puedeQuitar] - Y quita (solo con las inscripciones abiertas)
 * @param {number} [props.irASinFranja] - Sube cuando la ficha pide llevar a «Sin franja»
 * @param {boolean} [props.verPartidas] - Ya hay partidas que ver (cerrada o en juego; PR 6)
 * @param {boolean} [props.puedeVerPartidas] - Quien organiza las ve aunque no juegue
 * @param {boolean} [props.organizaPartidas] - Y las cambia (el servidor dice hasta cuándo)
 * @param {() => void} [props.onCambioEnPartidas] - Tras cerrar una franja (la ficha relee su clasificación)
 * @param {boolean} [props.inscripcionesAbiertas] - Si aún se apunta gente: si no, «caben N de los M» ya no dice nada (FE #856)
 */
const FranjasDeLaCompeticion = ({
  soloAmigos = false,
  competitionId,
  startDate,
  endDate,
  canManage,
  maxPlayers,
  version,
  versionCampos,
  onAgenda,
  userId,
  genero,
  miCategoria = null,
  estoyInscrito = false,
  puedeElegir = false,
  maxMatchdaysPerPlayer,
  inscritos = [],
  puedeColocar = false,
  puedeQuitar = false,
  irASinFranja = 0,
  verPartidas = false,
  puedeVerPartidas = false,
  organizaPartidas = false,
  onCambioEnPartidas,
  inscripcionesAbiertas = true,
}) => {
  const { t, i18n } = useTranslation('schedule');
  const [agenda, setAgenda] = useState(null);
  const [campos, setCampos] = useState([]);
  // Si los campos no se pudieron leer: no es lo mismo que no tener ninguno
  const [camposSinCargar, setCamposSinCargar] = useState(false);
  const [sinCargar, setSinCargar] = useState(false);
  // Cuántas lecturas buenas lleva: para hacer algo «con lo releído»
  const [lecturas, setLecturas] = useState(0);
  // Sube con cada cambio en las partidas: «Tu partida» se relee (PR 6, revisor)
  const [cambiosEnPartidas, setCambiosEnPartidas] = useState(0);
  const [ocupado, setOcupado] = useState(false);
  // Lo que está abierto: una franja nueva, una que se cambia o una que se borra
  const [nueva, setNueva] = useState(null);
  const [editando, setEditando] = useState(null);
  const [borrando, setBorrando] = useState(null);

  // Solo se pinta la última lectura pedida (como en la agenda de la Ryder): se
  // vuelve a leer al cambiar la competición (`version`), y lo que llega tarde
  // o tras desmontar no se aplica
  const { recargar } = useCargaCancelableEffect(
    () => getScheduleUseCase.execute(competitionId),
    [competitionId, version],
    {
      alCargar: (leida) => {
        setAgenda(leida);
        setSinCargar(false);
        setLecturas((n) => n + 1);
      },
      alFallar: () => setSinCargar(true),
    },
  );

  useEffect(() => {
    let vigente = true;
    (async () => getCompetitionGolfCoursesUseCase.execute(competitionId))()
      .then((resultado) => {
        if (!vigente) return;
        setCampos(aCamposDeLaCompeticion(resultado));
        setCamposSinCargar(false);
      })
      .catch(() => vigente && setCamposSinCargar(true));
    return () => {
      vigente = false;
    };
  }, [competitionId, versionCampos]);

  useEffect(() => {
    // El segundo dato dice si falló: con null y sin fallo, aún se está leyendo
    onAgenda?.(agenda && !sinCargar ? agenda : null, sinCargar);
  }, [agenda, sinCargar, onAgenda]);

  const franjas = useMemo(() => agenda?.rounds || [], [agenda]);
  const dias = useMemo(
    () => diasDelTorneo(startDate, endDate),
    [startDate, endDate],
  );
  const diasConHueco = useMemo(
    () => dias.filter((dia) => franjasLibres(franjas, dia).length > 0),
    [dias, franjas],
  );

  // Al releer, el formulario de «Añadir» se corrige en el mismo pintado
  // (`corregirNueva`): sin pasar por un pintado con lo que ya no vale. Se
  // guarda lo corregido, no se deriva: elegir día, franja u horas parte de ello
  const corregida = nueva && corregirNueva(nueva, diasConHueco, franjas);
  if (nueva && corregida !== nueva) setNueva(corregida);

  const porDia = useMemo(() => {
    const orden = (f) => FRANJAS.indexOf(f.sessionType);
    return [...new Set(franjas.map((f) => f.roundDate))].sort().map((dia) => ({
      dia,
      franjas: franjas
        .filter((f) => f.roundDate === dia)
        .sort((a, b) => orden(a) - orden(b)),
    }));
  }, [franjas]);

  const nombreDelCampo = (id) => campos.find((c) => c.id === id)?.name || '';
  // El elegido, si sigue siendo de la competición; si no, el primero, el que
  // ya enseña el selector. Al guardar se usa este: el efecto que corrige el
  // estado llega un instante después, y pulsar en ese hueco mandaba el viejo
  // (falló en el CI de la #838)
  const campoVigente = (id) =>
    campos.some((c) => c.id === id) ? id : campos[0]?.id;

  // --- Plazas y esperas (PR 4) ---

  // Qué puede hacer quien mira en cada franja (la agenda no dice «la mía»)
  const situacion = useMemo(
    () =>
      estoyInscrito && userId
        ? situacionEnLasFranjas(franjas, userId, maxMatchdaysPerPlayer)
        : null,
    [estoyInscrito, userId, franjas, maxMatchdaysPerPlayer],
  );
  const franjasPorId = useMemo(
    () => Object.fromEntries(franjas.map((f) => [f.id, f])),
    [franjas],
  );
  // Una vez por lectura, no en cada pintada: con 200 jugadores se nota (/code-review)
  const conSitio = useMemo(
    () =>
      franjas.filter(
        (f) => f.teeSheet && f.teeSheet.placesTaken < f.teeSheet.capacity,
      ),
    [franjas],
  );
  const nombres = useMemo(
    () => new Map(inscritos.map((i) => [i.userId, i.userName])),
    [inscritos],
  );
  const nombreDe = (id) => nombres.get(id) || t('franjas.unknownPlayer');
  const etiqueta = (f) => ({
    franja: t(`sessions.${f.sessionType}`),
    dia: fecha(f.roundDate),
  });
  const sinFranja = useMemo(
    () => sinFranjaDe(franjas, inscritos),
    [franjas, inscritos],
  );
  // Llevar a «Sin franja» cuando lo pide la ficha, pero con lo releído: con lo
  // de antes el bloque puede no estar todavía (CodeRabbit en la #836)
  // Se cuenta en lecturas, no comparando agendas: dos lecturas iguales también
  // son una lectura nueva
  const irAtendido = useRef(0);
  const lecturasAlPedir = useRef(null);
  useEffect(() => {
    if (irASinFranja <= irAtendido.current) return;
    // La primera vez solo se apunta: el efecto vuelve a correr cuando llega
    // la lectura siguiente (cambia `lecturas`), y entonces se salta
    if (lecturasAlPedir.current === null) {
      lecturasAlPedir.current = lecturas;
      return;
    }
    irAtendido.current = irASinFranja;
    lecturasAlPedir.current = null;
    document
      .getElementById('sin-franja')
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [irASinFranja, lecturas]);
  const casos = {
    coger: takeTeeWindowPlaceUseCase,
    soltar: releaseTeeWindowPlaceUseCase,
    esperar: joinWaitingListUseCase,
    dejarDeEsperar: leaveWaitingListUseCase,
  };
  const variosCampos = campos.length > 1;

  const fecha = (dia) => {
    try {
      return new Date(`${dia}T00:00:00`).toLocaleDateString(i18n.language, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      });
    } catch {
      return dia;
    }
  };

  /**
   * Manda un cambio y vuelve a leer. Si sale bien, `alAcabar` cierra lo que
   * estaba abierto; si no, se enseña el motivo y lo escrito se queda.
   */
  const cambiar = async (accion, alAcabar, aviso) => {
    setOcupado(true);
    try {
      await accion();
      alAcabar();
      // Dicho al momento: si luego falla releer, que no quede la duda de si se
      // guardó (CodeRabbit en la #835)
      customToast.success(t(aviso));
    } catch (error) {
      // Con la lista de afectados, sus nombres; si no, el motivo del servidor
      customToast.error(
        mensajeConJugadores(t, error, 'agenda.errors') ||
          mensajeDelError(error, t('agenda.error')),
      );
    } finally {
      // Sin espera: lo de ahora se queda a la vista hasta que llega lo releído
      await recargar({ silenciosa: true });
      setOcupado(false);
    }
  };

  // Una acción de plaza o espera: sin nada abierto que cerrar al acabar
  const hacer = (accion, aviso) => cambiar(accion, () => {}, aviso);

  // --- Añadir ---

  const nuevaPara = (dia, franja, campo) => ({
    dia,
    franja,
    campo,
    hoja: hojaPropuesta(franja),
    // Si el organizador ya tocó las horas, cambiar de franja no se las pisa
    tocada: false,
  });

  const empezarAAnadir = () => {
    const dia = diasConHueco[0];
    setEditando(null);
    setBorrando(null);
    setNueva(nuevaPara(dia, franjasLibres(franjas, dia)[0], campos[0]?.id));
  };

  const elegirDia = (dia) => {
    const franja = franjasLibres(franjas, dia)[0];
    setNueva((n) => conHorasDe(franja, { ...n, dia, franja }));
  };

  const elegirFranja = (franja) =>
    setNueva((n) => conHorasDe(franja, { ...n, franja }));

  // Solo las horas cuentan como «tocadas»: el intervalo o el tamaño elegidos se
  // conservan, y las horas siguen a la franja (revisor)
  const cambiaLaHojaNueva = (hoja) =>
    setNueva((n) => ({
      ...n,
      hoja,
      tocada:
        n.tocada ||
        hoja.primera !== n.hoja.primera ||
        hoja.ultima !== n.hoja.ultima,
    }));

  const guardarNueva = () =>
    cambiar(
      () =>
        createRoundUseCase.execute(competitionId, {
          golf_course_id: campoVigente(nueva.campo),
          round_date: nueva.dia,
          session_type: nueva.franja,
          tee_sheet: aTeeSheet(nueva.hoja),
        }),
      () => setNueva(null),
      'franjas.saved',
    );

  // --- Cambiar ---

  const empezarACambiar = (f) => {
    setNueva(null);
    setBorrando(null);
    const hoja = deTeeSheet(f.teeSheet);
    setEditando({
      id: f.id,
      campo: f.golfCourseId,
      campoOriginal: f.golfCourseId,
      hoja,
      hojaOriginal: hoja,
    });
  };

  const guardarCambio = () =>
    cambiar(
      () =>
        updateRoundUseCase.execute(editando.id, {
          // Solo lo que cambia: cada cosa dispara sus comprobaciones en el
          // servidor, y cambiar el campo recalcula las partidas (BE #534)
          ...(JSON.stringify(editando.hoja) !==
          JSON.stringify(editando.hojaOriginal)
            ? { tee_sheet: aTeeSheet(editando.hoja) }
            : {}),
          ...(campoVigente(editando.campo) !== editando.campoOriginal
            ? { golf_course_id: campoVigente(editando.campo) }
            : {}),
        }),
      () => setEditando(null),
      'franjas.changed',
    );

  const selectorDeCampo = (valor, onChange) =>
    campos.length > 0 && (
      <label className="block text-xs text-tinta-suave">
        {t('franjas.course')}
        <select
          aria-label={t('franjas.course')}
          value={valor ?? ''}
          onChange={(e) => onChange(e.target.value)}
          className="mt-0.5 block w-full min-w-0 truncate rounded-lg border border-linea px-2 py-1 text-sm"
        >
          {campos.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
    );

  const botonesDeGuardar = (franja, guardar, cancelar, sinCambios = false) => (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={guardar}
        disabled={ocupado || sinCambios || errorDeLaFranja(franja) !== null}
        className="rounded-boton bg-contraste px-3 py-1 text-sm font-semibold text-sobre-contraste disabled:opacity-50"
      >
        {t('franjas.save')}
      </button>
      <button
        type="button"
        onClick={cancelar}
        className="text-sm text-tinta-suave"
      >
        {t('agenda.cancel')}
      </button>
    </div>
  );

  const cupoTotal = agenda?.teeSheetCapacity ?? null;
  // Booleano: con `maxPlayers` a 0, un `&&` pintaba un «0» suelto (revisor)
  // Solo mientras se apunta gente: con las inscripciones cerradas, los que no
  // caben ya no van a llegar (FE #856)
  const cupoCorto =
    inscripcionesAbiertas &&
    franjas.length > 0 &&
    cupoTotal !== null &&
    maxPlayers > 0 &&
    cupoTotal < maxPlayers;
  // Por qué no se puede añadir, si no se puede
  const porQueNoSeAnade = camposSinCargar
    ? 'franjas.coursesNotLoaded'
    : campos.length === 0
      ? 'franjas.noCourses'
      : diasConHueco.length === 0
        ? 'franjas.allFull'
        : null;

  return (
    <section
      data-testid="franjas"
      className="bg-tarjeta border border-contorno rounded-tarjeta p-5"
    >
      <h2 className="text-tinta font-bold text-lg mb-1 flex items-center gap-2">
        <CalendarDays className="w-5 h-5 text-tinta" />
        {t('franjas.title')}
      </h2>

      {sinCargar && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-tinta-suave">
          {t('agenda.notLoaded')}
          {/* Sin otra forma de verlas en stroke play, se puede reintentar (/code-review) */}
          <button
            type="button"
            onClick={() => recargar()}
            className="font-medium text-tinta"
          >
            {t('franjas.retry')}
          </button>
        </p>
      )}

      {!sinCargar && agenda && franjas.length === 0 && (
        <p className="mb-3 flex items-start gap-2 rounded-lg bg-fondo p-3 text-sm text-aviso">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          {t(canManage ? 'franjas.emptyManage' : 'franjas.empty')}
        </p>
      )}

      {/* Si no se pudo releer, su situación es vieja: mejor no decirla (/code-review) */}
      {situacion && !sinCargar && (
        <p
          data-testid="franjas-mis-jornadas"
          className="mb-3 text-sm text-tinta"
        >
          {/* El plural lo decide el máximo: «de tu 1 jornada», «de tus 2 jornadas» */}
          {t('franjas.myDays', {
            count: situacion.jornadas.maximo,
            juega: situacion.jornadas.juega,
          })}
        </p>
      )}

      {/* Las partidas (PR 6): la mía de cada jornada, releída con cada lectura de
          la agenda. Tras la primera: antes se pedía dos veces al abrir la ficha */}
      {verPartidas && estoyInscrito && agenda && (
        <MisPartidas
          competitionId={competitionId}
          userId={userId}
          fecha={fecha}
          version={`${lecturas}|${cambiosEnPartidas}`}
          categoria={miCategoria}
        />
      )}

      {cupoCorto && (
        <p data-testid="franjas-cupo-corto" className="mb-3 text-sm text-aviso">
          {t('franjas.capacityShort', { count: cupoTotal, maximo: maxPlayers })}
        </p>
      )}

      <div className="space-y-4">
        {porDia.map(({ dia, franjas: delDia }) => (
          <div key={dia} data-testid={`franjas-dia-${dia}`}>
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-tinta-suave">
              {fecha(dia)}
            </p>
            <ul className="divide-y divide-linea rounded-lg border border-linea">
              {delDia.map((f) => {
                const hoja = f.teeSheet;
                // Las del servidor; las cuentas propias, si no las manda
                const salidas = hoja
                  ? hoja.teeTimes.length || numeroDeSalidas(deTeeSheet(hoja))
                  : 0;
                return (
                  <li
                    key={f.id}
                    data-testid={`franja-${f.id}`}
                    className="space-y-1 p-3 text-sm"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-semibold text-tinta">
                        {t(`sessions.${f.sessionType}`)}
                      </span>
                      {variosCampos && nombreDelCampo(f.golfCourseId) && (
                        <span className="min-w-0 truncate text-tinta-suave">
                          {nombreDelCampo(f.golfCourseId)}
                        </span>
                      )}
                      {canManage && editando?.id !== f.id && (
                        <span className="ml-auto flex gap-1">
                          {/* Sin hoja (una de antes) no hay nada que cambiar */}
                          {hoja && (
                            <button
                              type="button"
                              aria-label={t('franjas.change', {
                                franja: t(`sessions.${f.sessionType}`),
                                dia: fecha(dia),
                              })}
                              disabled={ocupado}
                              onClick={() => empezarACambiar(f)}
                              className={`flex h-11 w-11 items-center justify-center rounded-lg text-tinta-suave ${AL_PASAR}`}
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={t('franjas.remove', {
                              franja: t(`sessions.${f.sessionType}`),
                              dia: fecha(dia),
                            })}
                            disabled={ocupado}
                            onClick={() => {
                              // Una cosa abierta a la vez (/code-review)
                              setNueva(null);
                              setEditando(null);
                              setBorrando(f.id);
                            }}
                            className="flex h-11 w-11 items-center justify-center rounded-lg text-tinta-suave hover:bg-tarjeta hover:text-error"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </span>
                      )}
                    </div>
                    {hoja && (
                      <>
                        <p className="text-tinta">
                          {t('franjas.hours', {
                            primera: hoja.firstTeeTime,
                            ultima: hoja.lastTeeTime,
                            intervalo: hoja.intervalMinutes,
                          })}
                        </p>
                        <p className="text-tinta">
                          {t('franjas.capacity', {
                            count: salidas,
                            tamano: hoja.groupSize,
                            cupo:
                              hoja.capacity ?? cupoDeLaHoja(deTeeSheet(hoja)),
                          })}
                        </p>
                        <p className="text-tinta-suave">
                          {t('franjas.taken', {
                            count: hoja.placesTaken,
                            espera: hoja.waitingCount,
                          })}
                        </p>
                        {situacion && !sinCargar && (
                          <AccionDelJugador
                            franja={f}
                            accion={situacion.porFranja[f.id]}
                            // Si no se pudo releer, lo pintado es viejo: nada de
                            // acciones sobre ello (revisor; la agenda tiene 20
                            // lecturas por minuto)
                            puedeElegir={puedeElegir && !sinCargar}
                            userId={userId}
                            etiqueta={etiqueta}
                            franjasPorId={franjasPorId}
                            ocupado={ocupado}
                            hacer={hacer}
                            casos={casos}
                            genero={genero}
                          />
                        )}
                        {/* Los nombres, para los inscritos y el organizador */}
                        {(estoyInscrito || canManage) && (
                          <JugadoresDeLaFranja
                            franja={f}
                            soloAmigos={soloAmigos}
                            yo={userId}
                            destinosDe={(id) =>
                              destinosParaMover(franjas, id, f.id)
                            }
                            nombreDe={nombreDe}
                            etiqueta={etiqueta}
                            puedeColocar={puedeColocar && !sinCargar}
                            puedeQuitar={puedeQuitar}
                            ocupado={ocupado}
                            hacer={hacer}
                            casos={casos}
                          />
                        )}
                        {/* Las partidas, para los inscritos y quien organiza;
                            se releen con cada lectura de la agenda (PR 6) */}
                        {verPartidas && (estoyInscrito || puedeVerPartidas) && (
                          <PartidasEnLaFranja
                            competitionId={competitionId}
                            franja={f}
                            nombre={`${etiqueta(f).franja} · ${etiqueta(f).dia}`}
                            salidas={salidas}
                            userId={userId}
                            organiza={organizaPartidas}
                            version={lecturas}
                            onCambio={({ cerrada } = {}) => {
                              setCambiosEnPartidas((n) => n + 1);
                              // Solo cerrar la franja cambia la clasificación (/code-review)
                              if (cerrada) onCambioEnPartidas?.();
                            }}
                          />
                        )}
                      </>
                    )}

                    {editando?.id === f.id && (
                      <div className="mt-2 space-y-2 rounded-lg bg-fondo p-3">
                        {variosCampos &&
                          selectorDeCampo(editando.campo, (campo) =>
                            setEditando((e) => ({ ...e, campo })),
                          )}
                        <CamposDeLaHoja
                          hoja={editando.hoja}
                          dia={f.roundDate}
                          primeraAntes={editando.hojaOriginal.primera}
                          onCambio={(h) =>
                            setEditando((e) => ({ ...e, hoja: h }))
                          }
                          resumenId={`franjas-resumen-${f.id}`}
                        />
                        {botonesDeGuardar(
                          {
                            dia: f.roundDate,
                            hoja: editando.hoja,
                            primeraAntes: editando.hojaOriginal.primera,
                          },
                          guardarCambio,
                          () => setEditando(null),
                          // Sin cambios no hay nada que mandar (/code-review)
                          JSON.stringify(editando.hoja) ===
                            JSON.stringify(editando.hojaOriginal) &&
                            campoVigente(editando.campo) ===
                              editando.campoOriginal,
                        )}
                      </div>
                    )}

                    {borrando === f.id && (
                      <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg bg-fondo p-2 text-xs text-aviso">
                        <span className="min-w-0 flex-1">
                          {t('franjas.confirmRemove')}
                        </span>
                        <button
                          type="button"
                          // Un doble toque mandaba dos DELETE (revisor)
                          disabled={ocupado}
                          onClick={() =>
                            cambiar(
                              () => deleteRoundUseCase.execute(f.id),
                              () => setBorrando(null),
                              'franjas.removed',
                            )
                          }
                          className="rounded-md bg-aviso px-2 py-1 font-semibold text-sobre-contraste"
                        >
                          {t('franjas.yes')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setBorrando(null)}
                          className="rounded-md px-2 py-1"
                        >
                          {t('agenda.no')}
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      {puedeColocar && !sinCargar && agenda && (
        <SinFranja
          jugadores={sinFranja}
          conSitio={conSitio}
          etiqueta={etiqueta}
          ocupado={ocupado}
          hacer={hacer}
          casos={casos}
        />
      )}

      {canManage && !sinCargar && agenda && (
        <div className="mt-4">
          {!nueva ? (
            <button
              type="button"
              onClick={empezarAAnadir}
              disabled={
                ocupado || campos.length === 0 || diasConHueco.length === 0
              }
              className="flex items-center gap-1 text-sm font-medium text-tinta disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {t('franjas.add')}
            </button>
          ) : null}
          {!nueva && porQueNoSeAnade && (
            <p className="mt-1 text-xs text-tinta-suave">
              {t(porQueNoSeAnade)}
            </p>
          )}
          {nueva && (
            <div className="space-y-2 rounded-lg border border-linea p-3">
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-tinta-suave">
                  {t('franjas.day')}
                  <select
                    aria-label={t('franjas.day')}
                    value={nueva.dia}
                    onChange={(e) => elegirDia(e.target.value)}
                    className="mt-0.5 block min-h-9 w-full rounded-lg border border-linea px-2 py-1 text-sm"
                  >
                    {diasConHueco.map((dia) => (
                      <option key={dia} value={dia}>
                        {fecha(dia)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-tinta-suave">
                  {t('franjas.slot')}
                  <select
                    aria-label={t('franjas.slot')}
                    value={nueva.franja}
                    onChange={(e) => elegirFranja(e.target.value)}
                    className="mt-0.5 block min-h-9 w-full rounded-lg border border-linea px-2 py-1 text-sm"
                  >
                    {franjasLibres(franjas, nueva.dia).map((franja) => (
                      <option key={franja} value={franja}>
                        {t(`sessions.${franja}`)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {selectorDeCampo(nueva.campo, (campo) =>
                setNueva((n) => ({ ...n, campo })),
              )}
              <CamposDeLaHoja
                hoja={nueva.hoja}
                dia={nueva.dia}
                onCambio={cambiaLaHojaNueva}
                resumenId="franjas-resumen-nueva"
              />
              {botonesDeGuardar(
                { dia: nueva.dia, hoja: nueva.hoja },
                guardarNueva,
                () => setNueva(null),
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default FranjasDeLaCompeticion;
