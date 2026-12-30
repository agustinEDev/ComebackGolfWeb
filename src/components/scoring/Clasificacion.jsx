import { Fragment, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import StablefordCalculator from '../../domain/services/StablefordCalculator';
import { useLaMasNueva } from '../../hooks/useLaMasNueva';
import { useSondeoMientras } from '../../hooks/useSondeoMientras';
import { useCentrarEnMiFila } from '../../hooks/useCentrarEnMiFila';
import { conGenero } from '../../utils/genero';
import { esDeUnaPrivada } from '../../utils/competicionPrivada';
import { TournamentType } from '../../domain/value_objects/TournamentType';
import { rutaDeSuTarjeta } from '../../utils/rutasDeUnAmigo';
import { jornadaDe } from '../../utils/jornadaDeLaTarjeta';
import BotonDeCompartir from '../share/BotonDeCompartir';
import { AL_PASAR_EN_ENLACE } from '../ui/clasesDeComportamiento';
import NombreQueAbreSuTarjeta from './NombreQueAbreSuTarjeta';

const HOYOS = 18;

/**
 * Una clasificación de stroke play (FE #824, PR 7 y 8): la de una franja, la
 * general o la scratch. El orden, los puestos compartidos («T3»), NR y NP los
 * decide el servidor (BE #535): aquí solo se pintan. Con varias
 * categorías, se filtra por una pidiéndosela al servidor, que recalcula sus
 * puestos.
 *
 * Se pide al abrirla y se relee cada `cada` ms mientras sigue abierta.
 *
 * @param {Object} props
 * @param {(categoria?: number) => Promise<Object>} props.pedir - Estable (`useCallback`)
 * @param {string} [props.userId] - Quién mira, destacado
 * @param {boolean} props.activa - Si está a la vista
 * @param {number|null} [props.cada] - Cada cuánto se relee; null, nunca
 * @param {number|string} [props.version] - Al cambiar, se relee (se cerró la franja)
 * @param {boolean} [props.conRegla] - La regla del torneo arriba (la general)
 * @param {string} [props.vacia] - Qué decir sin nadie todavía
 * @param {boolean} [props.filtrable] - Con filtro de categoría (la scratch no lo tiene)
 * @param {'una'|'alAbrir'} [props.centraEnMi] - Si participo, llevarme a mi fila
 * @param {{scope: string, targetId: string}} [props.compartir] - «Compartir» por
 *   WhatsApp (ADR-069), cuando alguien ya tiene puesto y no hay categoría filtrada
 * @param {string} [props.competitionId] - Con ella, tocar a un jugador abre su
 *   tarjeta (29 dic 2026): la fila trae en qué partidas tiene algo anotado y
 *   quien mira puede verlo. Con varias jornadas, elige cuál. Sin ella, o sin
 *   sesión, las filas no se tocan
 * @param {string} [props.estaPartida] - La partida desde la que se mira (la
 *   pestaña de la franja): sus tarjetas ya están en su pestaña y no se enlazan
 * @param {(fila: Object) => void} [props.alAbrir] - Justo antes de irse a la
 *   tarjeta de esa fila: para dejar apuntado adónde volver
 */
const Clasificacion = ({
  pedir,
  userId,
  activa,
  cada = null,
  version,
  conRegla = false,
  vacia = 'partida.standingsEmpty',
  filtrable = true,
  centraEnMi = null,
  compartir = null,
  competitionId = null,
  estaPartida = null,
  alAbrir = null,
}) => {
  const { t, i18n } = useTranslation('scoring');
  // De quién está abierta la lista de jornadas (su fila): una cada vez
  const [eligiendo, setEligiendo] = useState(null);
  // Solo si de verdad se va de aquí: con Ctrl/Cmd/Mayús o el botón central la tarjeta
  // se abre en otra pestaña y esta página no debe moverse (CodeRabbit, 30 dic 2026)
  const alIrse = (fila) =>
    alAbrir
      ? (e) => {
          if (
            e.button !== 0 ||
            e.metaKey ||
            e.ctrlKey ||
            e.shiftKey ||
            e.altKey
          )
            return;
          alAbrir(fila);
        }
      : undefined;
  const [clasificacion, setClasificacion] = useState(null);
  // Con qué pregunta (`pedir` y categoría) se leyó lo pintado: lo de otra
  // franja no se enseña mientras llega lo suyo, y lo de otra franja o
  // categoría tampoco con el aviso si la lectura nueva falla
  const [leidaPara, setLeidaPara] = useState(null);
  const [sinCargar, setSinCargar] = useState(false);
  // De una privada en la que no está, sin llave: reintentar no lo arregla
  const [privada, setPrivada] = useState(false);
  const [categoria, setCategoria] = useState(null);
  // Las que hay, de la lectura sin filtro: al filtrar no desaparecen
  const [categorias, setCategorias] = useState([]);
  // Cambió el filtro y aún no ha llegado lo suyo: no se enseña lo de antes
  // bajo la categoría nueva (/code-review)
  const [cambiandoDeFiltro, setCambiandoDeFiltro] = useState(false);
  const lecturas = useLaMasNueva();
  // Cada lectura que responde, bien o mal: con ella se decide si llevarme a
  // mi fila (ver useCentrarEnMiFila)
  const [respuestas, setRespuestas] = useState(0);

  const leer = useCallback(async () => {
    const turno = lecturas.turno();
    try {
      const leida = await pedir(categoria ?? undefined);
      if (!lecturas.aplicar(turno)) return;
      setClasificacion(leida);
      setLeidaPara({ pedir, categoria });
      setRespuestas((n) => n + 1);
      setSinCargar(false);
      setCambiandoDeFiltro(false);
      if (categoria == null) {
        setCategorias(
          [
            ...new Set(
              leida.rows.map((r) => r.category).filter((c) => c != null),
            ),
          ].sort((a, b) => a - b),
        );
      }
    } catch (error) {
      if (!lecturas.aplicar(turno)) return;
      if (esDeUnaPrivada(error)) {
        setPrivada(true);
        return;
      }
      setSinCargar(true);
      setRespuestas((n) => n + 1);
    }
  }, [pedir, categoria, lecturas]);

  // Al abrirla, y otra vez si deja de releerse (la competición acaba: lo sin
  // terminar pasa a NR/NP y lo pintado era de hasta un minuto antes; revisor)
  // De una privada sin llave, tampoco al volver a su pestaña (/code-review)
  useEffect(() => {
    if (!activa || privada) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leer al abrir y al cambiar de filtro, versión o cadencia: leer solo cambia estado tras el await y useLaMasNueva descarta lo viejo; useCargaCancelableEffect («gana la última») revertiría eaf6599f
    leer();
  }, [activa, leer, cada, version, privada]);
  // Solo al cambiar de PREGUNTA (otra franja u otra categoría), lo que estaba
  // en vuelo con la de antes no se pinta nunca: llegaba antes que lo nuevo y
  // dejaba las filas de otra categoría bajo el selector (T6). Con la misma
  // pregunta (cambia la cadencia, la versión, se abre o se cierra) sigue
  // «nunca retroceder» sin congelarse: una respuesta reciente vale
  useEffect(() => () => lecturas.corta(), [pedir, categoria, lecturas]);
  // De una privada sin llave, ni se repite: otro 403 no arregla nada (revisor)
  useSondeoMientras(activa && cada != null && !privada, leer, cada ?? 0);
  const bloqueRef = useCentrarEnMiFila({
    modo: centraEnMi,
    activa,
    respuestas,
  });

  if (!activa) return null;

  if (privada) {
    return (
      <p
        data-testid="clasificacion-privada"
        className="text-sm text-tinta-suave"
      >
        {t('partida.standingsPrivate')}
      </p>
    );
  }

  if (sinCargar && !clasificacion) {
    return (
      <div className="space-y-2 text-sm text-aviso">
        <p>{t('partida.standingsNotLoaded')}</p>
        <button
          type="button"
          onClick={leer}
          className="min-h-11 rounded-lg border border-borde px-3 text-tinta"
        >
          {t('partida.retry')}
        </button>
      </div>
    );
  }
  if (!clasificacion) return null;
  const deOtraFranja = leidaPara?.pedir !== pedir;
  // Lo pintado no responde a la pregunta de ahora: sus filas no se enseñan
  const ajena = deOtraFranja || leidaPara?.categoria !== categoria;

  const esMedal = clasificacion.tournamentType === TournamentType.MEDAL;
  const SIN = t('partida.none');
  const valor = (fila) =>
    fila.value == null
      ? SIN
      : esMedal
        ? StablefordCalculator.formatToPar(fila.value)
        : fila.value;
  const puesto = (fila) =>
    fila.position == null
      ? SIN
      : fila.tied
        ? `T${fila.position}`
        : `${fila.position}`;
  // THRU, como en los circuitos: los hoyos jugados, F acabado, o el código
  // (NR, NP) con su nombre entero al pasar por encima (pasada, FE #824)
  // Un retirado en Stableford conserva su puesto con lo jugado, pero sus hoyos
  // decían que seguía en el campo: «R» (QA del 11 oct 2026)
  // El nombre entero, en femenino si la fila es de una jugadora: «No
  // presentada», «Retirada» (FE #856)
  const codigo = (estado, genero) => ({
    texto: t(`partida.statusShort.${estado}`),
    titulo: t(`partida.status.${estado}`, conGenero(genero)),
  });
  const thru = (fila) => {
    if (fila.status !== 'CLASIFICADO')
      return codigo(fila.status, fila.teeGender);
    if (fila.retired) return codigo('RETIRADO', fila.teeGender);
    return {
      texto: fila.thru >= HOYOS ? t('partida.thruFinished') : String(fila.thru),
      titulo: undefined,
    };
  };

  // Una línea por jugador, en columnas: POS · JUGADOR · PTS/PAR · THRU, como
  // los leaderboards de los circuitos (decidido con Agustín tras la pasada)
  const pintaFila = (fila, testId) => {
    // Sin quien mira (un visitante), ninguna es la mía (revisor)
    const yo = userId != null && fila.userId === userId;
    const { texto, titulo } = thru(fila);
    // Lo que se puede abrir de esta fila: solo sabiendo de qué competición y
    // de quién (sin sesión llega sin id)
    // La partida en la que ya estoy (su pestaña «Tarjetas») no se ofrece: la
    // página de la tarjeta me devolvería aquí mismo (revisor)
    const tarjetas =
      competitionId && fila.userId != null
        ? (fila.playedCards ?? []).filter((c) => c.groupId !== estaPartida)
        : [];
    const abierta = tarjetas.length > 1 && eligiendo === testId;
    const listaId = `jornadas-${testId}`;
    return (
      <Fragment key={testId}>
        <tr
          data-testid={testId}
          data-abre={tarjetas.length > 0 ? 'true' : undefined}
          data-yo={String(yo)}
          // Enfocable a mano: al llevarme a ella, el foco viene con la vista
          tabIndex={yo ? -1 : undefined}
          // Con sus jornadas abiertas, sin la línea que las separaría de él
          className={`${yo ? 'bg-realce outline-none' : ''} ${abierta ? 'border-b-0!' : ''}`}
        >
          {/* «T22» no cabía en w-10 y se pegaba al nombre (QA del 11 oct 2026) */}
          {/* La marca de mi fila, en su primera celda: Safari no pinta sombras
            en una fila de tabla (revisor) */}
          <td
            className={`w-12 py-2.5 pr-2 pl-3 text-xs font-medium text-tinta-suave tabular-nums ${
              yo ? 'shadow-[inset_3px_0_0_var(--cbg-tinta)]' : ''
            }`}
          >
            {puesto(fila)}
          </td>
          {/* El nombre entero, en dos líneas si no cabe: cortado a 360 px se leía
            «Helena Pru…» (2.ª pasada del QA, 12 oct 2026) */}
          <td
            title={fila.name}
            className={`break-words py-2.5 pr-2 leading-snug text-tinta ${yo ? 'font-semibold' : ''}`}
          >
            {tarjetas.length > 0 ? (
              <NombreQueAbreSuTarjeta
                fila={{ ...fila, playedCards: tarjetas }}
                competitionId={competitionId}
                eligiendo={abierta}
                onElegir={() => setEligiendo(abierta ? null : testId)}
                listaId={listaId}
                alAbrir={alIrse(fila)}
              />
            ) : (
              fila.name
            )}
          </td>
          <td className="w-12 py-2.5 text-right text-[15px] font-semibold text-tinta tabular-nums">
            {valor(fila)}
          </td>
          <td
            data-columna="thru"
            className="w-12 py-2.5 pr-3 text-right text-[11px] text-tinta-suave tabular-nums"
          >
            {/* NR, NP: abreviatura con su nombre entero, que los lectores de pantalla sí dicen (revisor) */}
            {titulo ? (
              <abbr title={titulo} className="no-underline">
                {texto}
              </abbr>
            ) : (
              texto
            )}
          </td>
        </tr>
        {/* Sus jornadas, para elegir cuál abrir (decidido con Agustín, 29 dic 2026) */}
        {abierta && (
          <tr data-testid={`jornadas-de-${fila.userId}`}>
            <td colSpan={4} className="px-3 pb-2.5">
              <ul
                id={listaId}
                aria-label={t('partida.chooseRound', { nombre: fila.name })}
                className="flex flex-wrap gap-2"
              >
                {tarjetas.map((tarjeta) => (
                  <li key={tarjeta.groupId}>
                    <Link
                      to={rutaDeSuTarjeta(
                        competitionId,
                        tarjeta.groupId,
                        fila.userId,
                      )}
                      onClick={alIrse(fila)}
                      className={`inline-flex min-h-11 items-center rounded-lg border border-borde bg-fondo px-3 text-sm text-tinta ${AL_PASAR_EN_ENLACE}`}
                    >
                      {jornadaDe(tarjeta, t, i18n.language)}
                    </Link>
                  </li>
                ))}
              </ul>
            </td>
          </tr>
        )}
      </Fragment>
    );
  };

  const tabla = (filas, conCabecera, nombre) => (
    <table
      aria-label={nombre}
      className="w-full table-fixed border-collapse text-sm"
    >
      {conCabecera && (
        <thead className="border-b border-linea text-left text-[10px] font-medium uppercase tracking-wider text-tinta-suave">
          <tr>
            <th scope="col" className="w-12 pt-1 pb-1.5 pr-2 pl-3 font-medium">
              {t('partida.colPos')}
            </th>
            <th scope="col" className="pt-1 pb-1.5 pr-2 font-medium">
              {t('partida.colPlayer')}
            </th>
            <th scope="col" className="w-12 pt-1 pb-1.5 text-right font-medium">
              {t(esMedal ? 'partida.colToPar' : 'partida.colPoints')}
            </th>
            <th
              scope="col"
              className="w-12 pt-1 pb-1.5 pr-3 text-right font-medium"
            >
              {t('partida.colThru')}
            </th>
          </tr>
        </thead>
      )}
      <tbody className="divide-y divide-linea">{filas}</tbody>
    </table>
  );

  // Con alguien con puesto y sin categoría filtrada: la API guarda la general entera
  // (ADR-069; DECISIÓN)
  const conPuestos =
    !ajena &&
    categoria === null &&
    (clasificacion.rows ?? []).some((fila) => fila.position != null);

  return (
    <div ref={bloqueRef} className="space-y-3">
      {/* Su cabecera: la regla y, a su derecha, «Compartir» (opción A del canvas) */}
      {(conRegla || (compartir && conPuestos)) && (
        <div
          data-testid="cabecera-de-la-clasificacion"
          className="flex items-center justify-between gap-3"
        >
          {conRegla ? (
            <p className="min-w-0 text-xs text-tinta-suave">
              {t(`partida.rule.${clasificacion.rule}`)}
            </p>
          ) : (
            <span />
          )}
          {compartir && conPuestos && (
            <BotonDeCompartir
              kind="STANDINGS"
              scope={compartir.scope}
              targetId={compartir.targetId}
              que="STANDINGS"
            />
          )}
        </div>
      )}
      {/* Solo donde hay categorías: las filas de la scratch traen la suya,
          pero la scratch no se filtra (revisor) */}
      {filtrable && categorias.length > 1 && (
        <label className="block text-xs text-tinta-suave">
          {t('partida.category')}
          <select
            aria-label={t('partida.category')}
            value={categoria ?? ''}
            onChange={(e) => {
              setCambiandoDeFiltro(true);
              // Otra tabla: la lista de jornadas abierta era de la de antes
              setEligiendo(null);
              setCategoria(
                e.target.value === '' ? null : Number(e.target.value),
              );
            }}
            className="mt-0.5 block min-h-11 w-full rounded-lg border border-borde px-2 text-sm"
          >
            <option value="">{t('partida.allCategories')}</option>
            {categorias.map((c) => (
              <option key={c} value={c}>
                {t('partida.categoryN', { numero: c })}
              </option>
            ))}
          </select>
        </label>
      )}

      {/* Falló una lectura con algo ya pintado: se dice (/code-review) */}
      {sinCargar && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 text-xs text-aviso"
        >
          <span>{t('partida.standingsNotLoaded')}</span>
          <button
            type="button"
            onClick={leer}
            className="min-h-11 rounded-lg border border-borde px-3 text-tinta"
          >
            {t('partida.retry')}
          </button>
        </div>
      )}

      {(cambiandoDeFiltro || deOtraFranja) && !sinCargar ? (
        <p aria-busy="true" className="text-sm text-tinta-suave">
          {t('partida.loadingStandings')}
        </p>
      ) : ajena ? null : clasificacion.rows.length === 0 ? (
        <p className="text-sm text-tinta-suave">{t(vacia)}</p>
      ) : (
        // Redondeada: sobre el fondo gris (su página, la anotación) no queda un
        // rectángulo blanco plano, y casa con «Tu posición» de debajo (revisor)
        <div className="overflow-hidden rounded-lg bg-fondo">
          {tabla(
            // Sin sesión las filas llegan sin id (release social 3): su puesto en la lista
            clasificacion.rows.map((fila, i) =>
              pintaFila(fila, `fila-${fila.userId ?? `n${i}`}`),
            ),
            true,
            t('partida.standingsTable'),
          )}
        </div>
      )}
      {/* La scratch corta en el 25.º: quien queda fuera ve su fila debajo */}
      {/* Sin haber jugado no tiene posición (QA 3) */}
      {!ajena &&
        clasificacion.me &&
        clasificacion.me.status !== 'SIN_EMPEZAR' && (
          <div>
            <p className="mb-1 text-xs font-semibold text-tinta-suave">
              {t('partida.yourPosition')}
            </p>
            <div className="overflow-hidden rounded-lg border border-dashed border-borde bg-fondo">
              {/* Con su cabecera también: sin ella sus celdas no dicen de qué columna son (revisor) */}
              {tabla(
                pintaFila(clasificacion.me, 'fila-fuera-del-corte'),
                true,
                t('partida.yourPosition'),
              )}
            </div>
          </div>
        )}
    </div>
  );
};

export default Clasificacion;
