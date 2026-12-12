import { AL_PASAR } from '../ui/clasesDeComportamiento';
import { Link } from 'react-router';
import { diaDeLaSesion } from '../../utils/diaDeLaSesion';
import { ChevronRight, Loader } from 'lucide-react';
import { rutaDeAnotacion } from '../../utils/rutaDeAnotacion';
import { MatchOutcome } from '../../domain/value_objects/MatchOutcome';

const ESTILO_DEL_RESULTADO = {
  [MatchOutcome.WON]: 'text-exito bg-exito-suave border-exito',
  [MatchOutcome.HALVED]: 'text-tinta bg-tarjeta border-linea',
  [MatchOutcome.LOST]: 'text-error bg-error-suave border-error',
};
const SIN_RESULTADO = 'text-tinta-suave bg-tarjeta border-linea';

/**
 * Adónde lleva una partida jugada juntos; null si faltan datos para abrirla.
 *
 * Las dos la jugasteis, así que siempre se lleva a la partida y nunca al
 * perfil. La de franja (stroke play de torneo) necesita su competición para
 * leerse: sin ella no se enlaza.
 */
const rutaDePartidaJuntos = (partida) => {
  if (partida.kind === 'QUICK_MATCH') {
    return partida.quickMatchId
      ? `/quick-matches/${partida.quickMatchId}/scoring`
      : null;
  }
  if (partida.kind === 'TOURNAMENT_MATCH') {
    return partida.matchId ? rutaDeAnotacion({ id: partida.matchId }) : null;
  }
  // Un torneo stroke play entero (J): su id es el del torneo. A su
  // clasificación: la ficha de un privado da 404 a quien ya no está dentro
  // (API, 12 dic 2026), y lo jugado sigue con su regla
  if (partida.kind === 'TOURNAMENT_STROKE_PLAY') {
    const torneo = partida.competitionId ?? partida.id;
    return torneo
      ? `/competitions/${encodeURIComponent(torneo)}/leaderboard`
      : null;
  }
  if (partida.kind === 'TOURNAMENT_GROUP') {
    return partida.matchId && partida.competitionId
      ? rutaDeAnotacion({
          id: partida.matchId,
          competitionId: partida.competitionId,
          esPartidaDeFranja: true,
        })
      : null;
  }
  return null;
};

/**
 * «15 oct 2026». El día llega sin hora («2026-10-15») y se lee como día local:
 * pasarlo por `new Date(texto)` lo tomaría como medianoche UTC y en América
 * caería el día anterior. `Intl` es estricto con la etiqueta de idioma, así
 * que solo se le pasan las dos que hay.
 */
const fechaDe = (dia, idioma) => {
  // Un instante (la partida rápida, H5) se pinta en su día local; un día sin
  // hora, a medianoche local. Lo que no se lea, tal cual
  const fecha = dia instanceof Date ? dia : diaDeLaSesion(dia);
  if (!fecha || Number.isNaN(fecha.getTime()))
    return typeof dia === 'string' ? dia : '';
  const locale = String(idioma || '')
    .toLowerCase()
    .startsWith('en')
    ? 'en-GB'
    : 'es-ES';
  try {
    return fecha.toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dia;
  }
};

const puestoDe = (position, tied, t) => {
  const texto = t('playerProfile:gamesTogether.position', {
    count: position,
    ordinal: true,
  });
  return tied
    ? t('playerProfile:gamesTogether.tied', { position: texto })
    : texto;
};

/**
 * «4.º y 7.º de 16»: el tuyo y el suyo en la general de un torneo stroke play.
 * Sin los dos puestos o sin el total no se dice nada: a medias se leería mal.
 */
const puestosDelTorneo = (partida, t) => {
  if (
    partida.myPosition == null ||
    partida.theirPosition == null ||
    !partida.totalPlayers
  )
    return null;
  return t('playerProfile:gamesTogether.positions', {
    mine: puestoDe(partida.myPosition, partida.myTied, t),
    theirs: puestoDe(partida.theirPosition, partida.theirTied, t),
    total: partida.totalPlayers,
  });
};

const FilaDePartida = ({ partida, t, idioma }) => {
  const ruta = rutaDePartidaJuntos(partida);
  const esTorneo = partida.kind === 'TOURNAMENT_STROKE_PLAY';
  // De un torneo stroke play no hay campo: el título es el torneo, y debajo,
  // los puestos de los dos
  const titulo = esTorneo
    ? partida.competitionName ||
      t('playerProfile:gamesTogether.unknownTournament')
    : partida.golfCourseName || t('playerProfile:gamesTogether.unknownCourse');
  const subtitulo = esTorneo ? null : partida.competitionName;
  const puestos = esTorneo ? puestosDelTorneo(partida, t) : null;
  const resultado = partida.result
    ? t(`playerProfile:gamesTogether.result.${partida.result}`)
    : t('playerProfile:gamesTogether.result.none');
  const detalle = [
    fechaDe(partida.playedAt ?? partida.playedOn, idioma),
    partida.format
      ? t(`playerProfile:gamesTogether.format.${partida.format}`)
      : null,
    partida.relation
      ? t(`playerProfile:gamesTogether.relation.${partida.relation}`)
      : null,
  ].filter(Boolean);

  const contenido = (
    <>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-tinta truncate">{titulo}</p>
        {subtitulo && (
          <p className="text-xs text-tinta-suave truncate">{subtitulo}</p>
        )}
        {puestos && (
          <p
            className="text-xs text-tinta"
            data-testid="player-profile-game-positions"
          >
            {puestos}
          </p>
        )}
        <p className="text-xs text-tinta-suave">{detalle.join(' · ')}</p>
      </div>
      <span
        className={`shrink-0 px-2 py-0.5 text-xs font-medium border rounded-full ${
          ESTILO_DEL_RESULTADO[partida.result] || SIN_RESULTADO
        }`}
      >
        {resultado}
      </span>
      {ruta && (
        <ChevronRight
          className="w-4 h-4 shrink-0 text-tinta-suave"
          aria-hidden="true"
        />
      )}
    </>
  );

  const clases =
    'flex items-center gap-3 p-3 bg-tarjeta border border-linea rounded-lg';
  const testId = `player-profile-game-${partida.id}`;

  return ruta ? (
    <Link to={ruta} className={`${clases} hover:bg-fondo`} data-testid={testId}>
      {contenido}
    </Link>
  ) : (
    <div className={clases} data-testid={testId}>
      {contenido}
    </div>
  );
};

/**
 * Las partidas terminadas que habéis jugado juntos, de la más reciente a la
 * más antigua (el orden lo pone el backend), de 5 en 5 con «Ver más». Sin
 * ninguna no se pinta, igual que un apartado vacío del cara a cara.
 */
const GamesTogether = ({
  games,
  nextCursor,
  isLoadingMore,
  onLoadMore,
  t,
  idioma,
}) => {
  // Una página puede llegar vacía y con cursor: entonces queda «Ver más»
  const sinPartidas = !games || games.length === 0;
  if (sinPartidas && !nextCursor) return null;

  return (
    <section className="mt-4" data-testid="player-profile-games">
      <h3 className="mb-2 text-sm font-semibold text-tinta">
        {t('playerProfile:gamesTogether.title')}
      </h3>
      <ul className="space-y-2">
        {(games ?? []).map((partida) => (
          <li key={`${partida.kind}-${partida.id}`}>
            <FilaDePartida partida={partida} t={t} idioma={idioma} />
          </li>
        ))}
      </ul>
      {nextCursor && (
        <button
          type="button"
          onClick={onLoadMore}
          disabled={isLoadingMore}
          className={`mt-3 w-full py-2.5 text-sm font-medium text-tinta bg-tarjeta border border-linea rounded-lg disabled:opacity-60 ${AL_PASAR}`}
          data-testid="player-profile-games-more"
        >
          {isLoadingMore ? (
            <Loader
              className="w-4 h-4 animate-spin mx-auto"
              aria-hidden="true"
            />
          ) : (
            t('playerProfile:gamesTogether.loadMore')
          )}
        </button>
      )}
    </section>
  );
};

export default GamesTogether;
