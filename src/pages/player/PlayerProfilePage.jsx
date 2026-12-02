import { AL_PASAR } from '../../components/ui/clasesDeComportamiento';
import { useState, useEffect, useMemo, useRef } from 'react';
import { nombrePequeno, nombreVisible } from '../../utils/nombreVisible';
import { Link, Navigate, useLocation, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  Check,
  Flag,
  Loader,
  Lock,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import customToast from '../../utils/toast';
import HeaderAuth from '../../components/layout/HeaderAuth';
import Avatar from '../../components/ui/Avatar';
import ActivityEventCard from '../../components/feed/ActivityEventCard';
import DiasDeActividad from '../../components/feed/DiasDeActividad';
import ConfirmModal from '../../components/modals/ConfirmModal';
import PlayerProfileMenu from '../../components/profile/PlayerProfileMenu';
import ReportPlayerModal from '../../components/profile/ReportPlayerModal';
import HeadToHead from '../../components/profile/HeadToHead';
import GamesTogether from '../../components/profile/GamesTogether';
import {
  armaLaLineaDeActividad,
  primerasTarjetasPorDia,
} from '../../domain/services/lineaDeActividad';
import { useAuth } from '../../hooks/useAuth';
import { useCorreoVerificado } from '../../hooks/useCorreoVerificado';
import AvisoVerificaParaLlegarAOtros from '../../components/auth/AvisoVerificaParaLlegarAOtros';
import { useCargaCancelableEffect } from '../../hooks/useCargaCancelableEffect';
import {
  getPlayerProfileUseCase,
  getPlayerActivityUseCase,
  sendFriendRequestUseCase,
  respondFriendRequestUseCase,
  removeFriendUseCase,
  blockUserUseCase,
  getGamesTogetherUseCase,
  reportPlayerUseCase,
} from '../../composition';
import BlockLoader from '../../components/ui/BlockLoader';
import DibujoDeMarca from '../../components/ui/DibujoDeMarca';
import { formatoDeIndice } from '../../utils/formatoDeHandicap';
import { PANTALLA_MENOS_BARRA_INFERIOR } from '../../utils/barraInferior';
import NombrePequeno from '../../components/ui/NombrePequeno';
import { ProfileRelation } from '../../domain/value_objects/ProfileRelation';

// La actividad de un amigo se enseña de 5 en 5 TARJETAS, como las partidas
// juntos (22 oct). Al servidor se le piden eventos de 20 en 20: los logros de
// una vuelta se juntan en una tarjeta y un tipo desconocido no pinta nada, así
// que 5 eventos no son 5 tarjetas (revisión FE-2)
const ACTIVITY_PAGE_SIZE = 20;
const CARDS_STEP = 5;
const HTTP_NOT_FOUND = 404;
const HTTP_FORBIDDEN = 403;

// La ficha y, entre amigos, la primera página de su actividad: la pantalla
// espera a las dos. Un 403 en la actividad no es un fallo: no la publica,
// aunque seáis amigos, y el resto del perfil sigue valiendo. Otro fallo de la
// actividad tampoco tira la ficha: se avisa y se enseña sin ella
const leeElPerfil = async (userId) => {
  const data = await getPlayerProfileUseCase.execute(userId);
  const sinActividad = {
    data,
    actividad: null,
    actividadOculta: false,
    actividadFallida: false,
  };
  if (!data.isFriend) return sinActividad;
  try {
    const actividad = await getPlayerActivityUseCase.execute(userId, {
      limit: ACTIVITY_PAGE_SIZE,
    });
    return { ...sinActividad, actividad };
  } catch (error) {
    const oculta = error?.status === HTTP_FORBIDDEN;
    return {
      ...sinActividad,
      actividadOculta: oculta,
      actividadFallida: !oculta,
    };
  }
};

/**
 * PlayerProfilePage - El perfil de otro jugador.
 *
 * Tiene dos niveles de detalle, los mismos que el backend: **cualquiera ve la
 * ficha mínima** —foto, nombre, cuántos amigos tiene y su hándicap (BE-3)—,
 * que es lo que hace falta para reconocer a alguien antes de mandarle una
 * solicitud; **las estadísticas, la actividad, el cara a cara y las partidas
 * juntos solo se ven entre amigos**. Con un bloqueo de por medio, en
 * cualquier sentido, solo nombre y foto. El correo de otro, nunca.
 *
 * Los campos privados llegan en null, no recortados ni a cero, así que aquí se
 * distingue "no puedes ver esto" de "no tiene datos": lo primero se explica,
 * lo segundo se dice tal cual.
 *
 * El perfil propio no se pinta aquí. El feed enlaza a `/players/{id}` también
 * para los logros de uno mismo, y verse a través de la ficha de un desconocido
 * —sin poder editar nada— sería desconcertante: se redirige a `/profile`, que
 * es el perfil de verdad.
 */
const PlayerProfilePage = () => {
  const { userId } = useParams();
  const { t, i18n } = useTranslation(['playerProfile', 'common']);
  const { user, loading: isLoadingUser } = useAuth();
  const location = useLocation();

  // Quien enlaza al perfil dice de dónde viene; sin esa pista se vuelve al
  // feed, que es de donde se llega la mayoría de las veces
  const cameFromFriends = location.state?.from === 'friends';
  const backLink = cameFromFriends ? '/friends' : '/feed';
  const backTextKey = cameFromFriends
    ? 'playerProfile:backToFriends'
    : 'playerProfile:backToFeed';

  const [profile, setProfile] = useState(null);
  const [isNotFound, setIsNotFound] = useState(false);
  const [activity, setActivity] = useState(null);
  const [isActivityHidden, setIsActivityHidden] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isActing, setIsActing] = useState(false);
  // Sin el correo verificado no se pide amistad (B-17): el aviso en vez de la petición.
  // Con la ficha en la que pasó: en la de otro jugador no se arrastra (/code-review)
  const [faltaVerificarEn, setFaltaVerificarEn] = useState(null);
  const faltaVerificar = faltaVerificarEn === userId;
  const setFaltaVerificar = (falta) =>
    setFaltaVerificarEn(falta ? userId : null);
  const { sinVerificar: copiaSinVerificar, confirma: confirmaVerificado } =
    useCorreoVerificado();
  const [games, setGames] = useState(null);
  const [isLoadingMoreGames, setIsLoadingMoreGames] = useState(false);
  // 'remove' | 'block' | null: lo que espera confirmación
  const [pendingConfirm, setPendingConfirm] = useState(null);
  // La ventana de «Denunciar» (1 dic 2026)
  const [denunciando, setDenunciando] = useState(false);
  const [visibleCards, setVisibleCards] = useState(CARDS_STEP);
  // Cada recarga del perfil abre una generación nueva: un «Ver más» que
  // conteste después ya no se pega a la ficha recargada (revisión FE-2). Lo
  // tardío de la carga misma lo descarta useCargaCancelableEffect
  const generacion = useRef(0);
  // Una acción que termina cuando ya se ha salido de este perfil no recarga
  // ni toca nada: el perfil que se ve ya es otro (revisión final FE-2)
  const montado = useRef(true);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  const myId = user?.id;
  const isSelf = Boolean(myId) && myId === userId;

  /**
   * Carga el perfil, al entrar y tras cambiar la relación. `t` solo se usa en
   * los avisos, que se leen al llegar la respuesta: cambiar de idioma no lo
   * vuelve a pedir. Se depende del id y no del objeto `user`.
   */
  const { cargando, recargar } = useCargaCancelableEffect(
    () => leeElPerfil(userId),
    [userId, isSelf],
    {
      activa: Boolean(userId) && !isSelf,
      alCargar: ({ data, actividad, actividadOculta, actividadFallida }) => {
        setProfile(data);
        setGames(data.gamesTogether ?? null);
        setIsNotFound(false);
        setActivity(actividad);
        setIsActivityHidden(actividadOculta);
        setVisibleCards(CARDS_STEP);
        if (actividadFallida) customToast.error(t('common:errors.generic'));
      },
      alFallar: (error) => {
        // El backend responde 404 tanto si el jugador no existe como si no se
        // puede ver, a propósito: un 403 confirmaría que la cuenta existe y
        // probar identificadores serviría para averiguar quién está registrado.
        if (error?.status === HTTP_NOT_FOUND) {
          setIsNotFound(true);
          setProfile(null);
          return;
        }
        // Tras una acción no: la acción ya dice que la recarga falló, con su
        // propio aviso (revisión FE-2)
        if (!isActing) customToast.error(t('common:errors.generic'));
      },
    },
  );
  // Sin id no se pide nada y se sigue esperando, como antes
  const isLoading = cargando || !userId;

  // Las tarjetas que salen de lo cargado: las mismas que Actividad (FE-1), con
  // los logros de una vuelta juntos y los tipos que no se conocen, fuera. Van
  // por días, con el separador de Actividad: la tarjeta de otro día solo dice
  // la hora
  const { activityDays, activityCards } = useMemo(() => {
    const dias = activity
      ? armaLaLineaDeActividad({ eventos: activity.events, ahora: new Date() })
          .dias
      : [];
    return {
      activityDays: dias,
      activityCards: dias.flatMap((dia) => dia.tarjetas),
    };
  }, [activity]);

  // «Ver más» enseña 5 tarjetas más; solo pide otra página al servidor cuando
  // ya no quedan tarjetas cargadas sin enseñar
  const handleLoadMore = async () => {
    if (isLoadingMore) return;
    if (activityCards.length > visibleCards) {
      setVisibleCards((n) => n + CARDS_STEP);
      return;
    }
    if (!activity?.nextCursor) return;

    const gen = generacion.current;
    setIsLoadingMore(true);
    try {
      const page = await getPlayerActivityUseCase.execute(userId, {
        limit: ACTIVITY_PAGE_SIZE,
        cursor: activity.nextCursor,
      });
      if (gen !== generacion.current) return;
      setActivity((prev) =>
        prev
          ? {
              events: [...prev.events, ...page.events],
              authors: { ...prev.authors, ...page.authors },
              // Los nombres de campo se acumulan como los autores: si no, las
              // tarjetas ya pintadas perdían el suyo al paginar (revisión FE-1)
              courses: { ...prev.courses, ...page.courses },
              nextCursor: page.nextCursor,
            }
          : prev,
      );
      // Ya se veían todas las cargadas: 5 más a partir de ahí, no del límite
      // anterior, que una página de menos de 5 tarjetas dejaba por encima
      // (CodeRabbit FE-2)
      setVisibleCards(activityCards.length + CARDS_STEP);
    } catch {
      if (gen === generacion.current)
        customToast.error(t('common:errors.generic'));
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleLoadMoreGames = async () => {
    if (!games?.nextCursor || isLoadingMoreGames) return;

    const gen = generacion.current;
    setIsLoadingMoreGames(true);
    try {
      const page = await getGamesTogetherUseCase.execute(userId, {
        cursor: games.nextCursor,
      });
      if (gen !== generacion.current) return;
      setGames((prev) =>
        prev
          ? {
              games: [...prev.games, ...page.games],
              nextCursor: page.nextCursor,
            }
          : prev,
      );
    } catch {
      if (gen === generacion.current)
        customToast.error(t('common:errors.generic'));
    } finally {
      setIsLoadingMoreGames(false);
    }
  };

  // Si la acción salió bien pero la recarga no, la pantalla tiene que decir
  // lo mismo que el aviso de éxito: se pone la relación nueva a mano y se
  // retira lo que solo ven los amigos (revisión FE-2)
  const applyRelationshipLocally = (status, friendshipId) => {
    setProfile((prev) => {
      if (!prev) return prev;
      const sigueAmigo = status === ProfileRelation.ACCEPTED && prev.isFriend;
      return {
        ...prev,
        friendship: {
          status,
          // El id nuevo lo da la respuesta de enviar o bloquear; sin él,
          // «Cancelar solicitud» y «Desbloquear» no tendrían qué deshacer
          friendshipId:
            status === ProfileRelation.NONE
              ? null
              : (friendshipId ?? prev.friendship?.friendshipId ?? null),
        },
        isFriend: sigueAmigo,
        stats: sigueAmigo ? prev.stats : null,
        headToHead: sigueAmigo ? prev.headToHead : null,
        gamesTogether: sigueAmigo ? prev.gamesTogether : null,
        handicap: status === ProfileRelation.BLOCKED ? null : prev.handicap,
        // Quien llega aquí con un bloqueo acaba de ponerlo
        blockedByMe: status === ProfileRelation.BLOCKED ? true : null,
      };
    });
    if (status !== ProfileRelation.ACCEPTED) {
      setGames(null);
      setActivity(null);
    }
  };

  // Tras cambiar la relación se recarga el perfil entero y no solo el botón:
  // aceptar una solicitud abre de golpe las estadísticas y la actividad, que
  // hasta ese momento llegaban en null, y bloquear las cierra. Nada cambia
  // antes de que el servidor conteste: si falla, el botón sigue como estaba
  // y lo dice un aviso.
  const runFriendshipAction = async (
    action,
    successKey,
    { statusAfter, forbiddenKey, notFoundKey } = {},
  ) => {
    if (isActing) return;

    setIsActing(true);
    try {
      let result;
      try {
        result = await action();
      } catch (error) {
        if (!montado.current) return;
        let clave = 'common:errors.generic';
        if (error?.errorCode === 'EMAIL_NOT_VERIFIED') {
          setFaltaVerificar(true);
          return;
        }
        if (error?.status === HTTP_FORBIDDEN && forbiddenKey)
          clave = forbiddenKey;
        // Un 404 puede ser que ese jugador te bloqueó (fase 3): no se dice que no existe
        else if (error?.status === HTTP_NOT_FOUND && notFoundKey)
          clave = notFoundKey;
        customToast.error(t(clave));
        return;
      }
      if (!montado.current) return;
      customToast.success(t(successKey));
      generacion.current += 1;
      const recarga = await recargar();
      if (!montado.current) return;
      // Un 404 ya es una respuesta: la ficha pasa a «no existe»
      const recargaFallida =
        recarga.estado === 'fallida' &&
        recarga.error?.status !== HTTP_NOT_FOUND;
      if (recargaFallida) {
        applyRelationshipLocally(statusAfter, result?.id ?? null);
        customToast.error(t('playerProfile:errors.reloadFailed'));
      }
    } finally {
      if (montado.current) setIsActing(false);
    }
  };

  if (isSelf) {
    return <Navigate to="/profile" replace />;
  }

  if (isLoadingUser || isLoading) {
    // La cabecera se queda puesta durante la espera: aparecer de golpe al
    // terminar es un salto, y de eso va justamente FE #495. El dibujo si es el
    // compartido.
    return (
      <div className={`${PANTALLA_MENOS_BARRA_INFERIOR} bg-fondo`}>
        <HeaderAuth user={user} />
        <BlockLoader texto={t('playerProfile:loading')} />
      </div>
    );
  }

  if (isNotFound || !profile) {
    return (
      <div className={`${PANTALLA_MENOS_BARRA_INFERIOR} bg-fondo`}>
        <HeaderAuth user={user} />
        <main className="max-w-2xl mx-auto px-4 py-6 pb-24">
          <div
            className="text-center py-16 px-6 bg-tarjeta border border-linea rounded-lg"
            data-testid="player-profile-not-found"
          >
            <UserX
              className="w-10 h-10 mx-auto text-tinta-suave"
              aria-hidden="true"
            />
            <h2 className="mt-3 text-base font-semibold text-tinta">
              {t('playerProfile:notFound.title')}
            </h2>
            <p className="mt-1 text-sm text-tinta-suave">
              {t('playerProfile:notFound.hint')}
            </p>
            <Link
              to="/feed"
              className="mt-4 inline-flex items-center px-4 py-2 text-sm font-medium text-sobre-contraste transition-opacity hover:opacity-90 bg-contraste rounded-boton"
            >
              {t('playerProfile:notFound.back')}
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const nombre = nombreVisible(profile);
  const relationship = profile.friendship?.status ?? ProfileRelation.NONE;
  const isBlocked = relationship === ProfileRelation.BLOCKED;
  // Quien te ha bloqueado se queda en nombre y foto, sin ninguna acción (caso 6
  // de las decisiones sociales): tampoco «Denunciar»
  const puedeDenunciar =
    Boolean(myId) &&
    profile.id !== myId &&
    !(isBlocked && profile.blockedByMe === false);
  // El hándicap va en la rejilla de estadísticas cuando la hay; si no, bajo
  // el nombre (y no en los dos sitios a la vez, revisión FE-2)
  const hasStatsGrid = Boolean(
    profile.isFriend && profile.stats && profile.stats.roundsPlayed > 0,
  );

  const handleConfirm = () => {
    const accion = pendingConfirm;
    setPendingConfirm(null);
    if (accion === 'remove') {
      runFriendshipAction(
        () => removeFriendUseCase.execute(profile.friendship.friendshipId),
        'playerProfile:friendship.removed',
        { statusAfter: ProfileRelation.NONE },
      );
    } else if (accion === 'block') {
      runFriendshipAction(
        () => blockUserUseCase.execute(profile.id),
        'playerProfile:friendship.blockedNow',
        { statusAfter: ProfileRelation.BLOCKED },
      );
    }
  };

  return (
    <div className={`${PANTALLA_MENOS_BARRA_INFERIOR} bg-fondo`}>
      <HeaderAuth user={user} />

      <main className="max-w-2xl mx-auto px-4 py-6 pb-24">
        {/* En móvil la vuelta la da la flecha de la cabecera contextual. En
            escritorio esa cabecera no la pinta, así que el enlace vive aquí,
            junto al contenido, igual que en el detalle de un torneo.
            Este nombra su destino, así que lleva ahí de verdad en lugar de
            retroceder a ciegas — y por eso quien enlaza dice de dónde viene:
            desde Amigos, devolver al feed obliga a rehacer el camino, y eso
            se paga en cada solicitud que se revisa */}
        <Link
          to={backLink}
          className="hidden md:flex items-center gap-2 text-tinta-suave hover:text-tinta transition-colors mb-4 w-fit"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span className="text-sm font-medium">{t(backTextKey)}</span>
        </Link>

        {/* La cabecera contextual ya pinta el título en móvil: un segundo
            encabezado de nivel 1 rompería la jerarquía para los lectores de
            pantalla. */}
        <h1 className="hidden md:block text-xl font-bold text-tinta mb-4">
          {t('playerProfile:title')}
        </h1>

        {/* Con la letra grande de Android (2 dic 2026) el texto se quedaba
            en una columna estrechísima junto a la foto y el nombre salía letra
            a letra. Parte de 8rem, que crece con la letra: si no cabe junto a
            la foto, baja debajo con el «···» a su lado. A la letra normal, como
            siempre, en una fila */}
        <section
          className="flex flex-wrap items-center gap-4 p-4 bg-tarjeta border border-linea rounded-lg"
          data-testid="player-profile-card"
        >
          <div className="shrink-0">
            <Avatar userId={profile.id} size="lg" />
          </div>
          {/* El texto y el «···», juntos: si bajan bajo la foto, el menú
              sigue a la derecha del nombre y no se queda solo en otra fila
              (revisión de la PR #121) */}
          <div
            data-testid="player-profile-texto-y-menu"
            className="flex min-w-0 flex-[1_1_8rem] items-center gap-4"
          >
            <div data-testid="player-profile-texto" className="min-w-0 flex-1">
              {/* Partido y no cortado: un nombre largo se leía a medias */}
              <h2
                data-testid="player-profile-name"
                className="break-words text-lg font-bold text-tinta"
              >
                {nombre}
              </h2>
              <NombrePequeno texto={nombrePequeno(profile)} />
              {/* Con un bloqueo de por medio, solo nombre y foto: el backend
                manda el contador a 0 y el hándicap en null, y aquí no se
                pintan para no decir «0 amigos» de quien sí los tiene */}
              {!isBlocked && (
                <>
                  <p className="text-sm text-tinta-suave">
                    {t('playerProfile:friendsCount', {
                      count: profile.friendsCount,
                    })}
                  </p>
                  {!hasStatsGrid && (
                    <p
                      className="text-sm text-tinta-suave"
                      data-testid="player-profile-handicap"
                    >
                      {t('playerProfile:handicap')}{' '}
                      <span className="font-semibold text-tinta">
                        {formatoDeIndice(profile.handicap) ??
                          t('playerProfile:stats.noValue')}
                      </span>
                    </p>
                  )}
                </>
              )}
            </div>
            {!isBlocked && (
              <PlayerProfileMenu
                isFriend={relationship === ProfileRelation.ACCEPTED}
                disabled={isActing || isLoadingMore || isLoadingMoreGames}
                onRemove={() => setPendingConfirm('remove')}
                onBlock={() => setPendingConfirm('block')}
                t={t}
              />
            )}
          </div>
        </section>

        {faltaVerificar && (
          <AvisoVerificaParaLlegarAOtros correo={user?.email} />
        )}

        <FriendshipAction
          profile={profile}
          isActing={isActing}
          t={t}
          onSend={() => {
            const pedir = () =>
              runFriendshipAction(
                () => sendFriendRequestUseCase.execute(profile.id),
                'playerProfile:friendship.requestSent',
                {
                  statusAfter: ProfileRelation.PENDING_SENT,
                  notFoundKey: 'playerProfile:errors.requestNotSent',
                },
              );
            // Verificado (lo normal): en el acto, sin esperar, que un doble toque no
            // mande dos. Si la copia dice que no, se vuelve a preguntar antes (B-17)
            if (!copiaSinVerificar) return pedir();
            return confirmaVerificado().then((verificado) => {
              // Otro toque mientras se pregunta: no cuenta
              if (verificado === null) return;
              setFaltaVerificar(!verificado);
              if (verificado) return pedir();
            });
          }}
          onAccept={() =>
            runFriendshipAction(
              () =>
                respondFriendRequestUseCase.execute(
                  profile.friendship.friendshipId,
                  'ACCEPT',
                ),
              'playerProfile:friendship.accepted',
              { statusAfter: ProfileRelation.ACCEPTED },
            )
          }
          onDecline={() =>
            runFriendshipAction(
              () =>
                respondFriendRequestUseCase.execute(
                  profile.friendship.friendshipId,
                  'DECLINE',
                ),
              'playerProfile:friendship.declined',
              { statusAfter: ProfileRelation.NONE },
            )
          }
          onCancelRequest={() =>
            runFriendshipAction(
              () =>
                removeFriendUseCase.execute(profile.friendship.friendshipId),
              'playerProfile:friendship.cancelled',
              { statusAfter: ProfileRelation.NONE },
            )
          }
          onUnblock={() =>
            runFriendshipAction(
              () =>
                removeFriendUseCase.execute(profile.friendship.friendshipId),
              'playerProfile:friendship.unblocked',
              {
                statusAfter: ProfileRelation.NONE,
                // Solo desbloquea quien bloqueó: el perfil no dice quién fue,
                // y el 403 del otro lado se explica en vez de un error genérico
                forbiddenKey: 'playerProfile:friendship.onlyBlockerCanUnblock',
              },
            )
          }
        />

        {/* Sin `isLoading`: de un modal se sale siempre (4 oct). Confirmar lo
            cierra al momento y la acción sigue en el botón de estado; si
            falla, lo dice un aviso */}
        <ConfirmModal
          isOpen={pendingConfirm !== null}
          title={
            pendingConfirm
              ? t(`playerProfile:confirm.${pendingConfirm}.title`, {
                  name: nombre,
                })
              : ''
          }
          message={
            pendingConfirm
              ? t(`playerProfile:confirm.${pendingConfirm}.message`)
              : ''
          }
          confirmText={
            pendingConfirm
              ? t(`playerProfile:confirm.${pendingConfirm}.confirm`)
              : undefined
          }
          isDestructive
          onCancel={() => setPendingConfirm(null)}
          onConfirm={handleConfirm}
        />

        {profile.isFriend ? (
          <>
            {/* Sin el correo: el de otro jugador no se enseña, ni siendo amigos
                (Agustín, 21 oct). El propio está en /profile */}
            <PlayerStatsSummary profile={profile} t={t} />

            <HeadToHead headToHead={profile.headToHead} t={t} />

            <GamesTogether
              games={games?.games}
              nextCursor={games?.nextCursor}
              isLoadingMore={isLoadingMoreGames}
              onLoadMore={handleLoadMoreGames}
              t={t}
              idioma={i18n?.language}
            />

            <section className="mt-4" data-testid="player-profile-activity">
              <h3 className="mb-2 text-sm font-semibold text-tinta">
                {t('playerProfile:activity.title')}
              </h3>

              {isActivityHidden ||
              (activityCards.length === 0 && !activity?.nextCursor) ? (
                <p className="p-4 text-sm text-tinta-suave bg-tarjeta border border-linea rounded-lg">
                  {isActivityHidden
                    ? t('playerProfile:activity.hidden')
                    : t('playerProfile:activity.empty')}
                </p>
              ) : (
                <>
                  <DiasDeActividad
                    dias={primerasTarjetasPorDia(activityDays, visibleCards)}
                    ahora={new Date()}
                    nivel={4}
                    pintaTarjeta={(tarjeta) => (
                      <ActivityEventCard
                        key={tarjeta.clave}
                        tarjeta={tarjeta}
                        autores={activity.authors}
                        campos={activity.courses}
                        yoId={myId}
                        perfilActualId={userId}
                      />
                    )}
                  />

                  {(activityCards.length > visibleCards ||
                    activity.nextCursor) && (
                    <button
                      type="button"
                      onClick={handleLoadMore}
                      disabled={isLoadingMore}
                      className={`mt-4 w-full py-2.5 text-sm font-medium text-tinta bg-tarjeta border border-linea rounded-lg disabled:opacity-60 ${AL_PASAR}`}
                      data-testid="player-profile-load-more"
                    >
                      {isLoadingMore ? (
                        <Loader className="w-4 h-4 animate-spin mx-auto" />
                      ) : (
                        t('playerProfile:activity.loadMore')
                      )}
                    </button>
                  )}
                </>
              )}
            </section>
          </>
        ) : isBlocked || relationship === ProfileRelation.ACCEPTED ? null : (
          <section
            className="mt-4 p-4 text-center bg-tarjeta border border-linea rounded-lg"
            data-testid="player-profile-private"
          >
            <Lock
              className="w-6 h-6 mx-auto text-tinta-suave"
              aria-hidden="true"
            />
            <h3 className="mt-2 text-sm font-semibold text-tinta">
              {t('playerProfile:private.title')}
            </h3>
            <p className="mt-1 text-sm text-tinta-suave">
              {t('playerProfile:private.hint')}
            </p>
          </section>
        )}

        {/* Denunciar, discreto y al final (1 dic 2026): solo con sesión y nunca
            en el perfil propio. También a quien has bloqueado tú: bloquear no
            quita lo que ya hizo. Al denunciado no se le dice nada */}
        {puedeDenunciar && (
          <>
            <div className="mt-8 flex justify-center">
              <button
                type="button"
                onClick={() => setDenunciando(true)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 px-3 text-sm text-tinta-suave rounded-md hover:text-error ${AL_PASAR}`}
                data-testid="player-profile-report"
              >
                <Flag className="w-4 h-4" aria-hidden="true" />
                {t('playerProfile:report.button')}
              </button>
            </div>
            <ReportPlayerModal
              isOpen={denunciando}
              nombre={nombre}
              onClose={() => setDenunciando(false)}
              alEnviar={(denuncia) =>
                reportPlayerUseCase.execute(profile.id, denuncia)
              }
              alEnviarse={() => {
                setDenunciando(false);
                customToast.success(t('playerProfile:report.sent'));
              }}
            />
          </>
        )}
      </main>
    </div>
  );
};

/**
 * El botón que toca según en qué punto esté la relación. `PENDING_SENT` y
 * `PENDING_RECEIVED` no llevan al mismo sitio: uno espera respuesta del otro,
 * el otro pide una respuesta tuya, y por eso el backend los distingue.
 */
const FriendshipAction = ({
  profile,
  isActing,
  t,
  onSend,
  onAccept,
  onDecline,
  onCancelRequest,
  onUnblock,
}) => {
  const status = profile.friendship?.status ?? ProfileRelation.NONE;

  if (status === ProfileRelation.ACCEPTED) {
    return (
      <p
        className="mt-3 flex items-center justify-center gap-1.5 py-2 text-sm font-medium text-exito bg-tarjeta border border-exito rounded-lg"
        data-testid="player-profile-friendship-accepted"
      >
        <Check className="w-4 h-4" aria-hidden="true" />
        {t('playerProfile:friendship.friends')}
      </p>
    );
  }

  if (status === ProfileRelation.PENDING_SENT) {
    return (
      <div
        className="mt-3 flex items-center justify-between gap-3 py-2 pl-3 pr-2 bg-tarjeta border border-linea rounded-lg"
        data-testid="player-profile-friendship-sent"
      >
        <span className="min-w-0 text-sm text-tinta-suave">
          {t('playerProfile:friendship.sent')}
        </span>
        <button
          type="button"
          onClick={onCancelRequest}
          disabled={isActing}
          className={`shrink-0 px-3 py-1.5 text-sm font-medium text-tinta bg-tarjeta border border-linea rounded-md disabled:opacity-60 ${AL_PASAR}`}
          data-testid="player-profile-cancel-request"
        >
          {t('playerProfile:friendship.cancelRequest')}
        </button>
      </div>
    );
  }

  if (status === ProfileRelation.PENDING_RECEIVED) {
    return (
      <div className="mt-3" data-testid="player-profile-friendship-received">
        <p className="mb-2 text-center text-sm text-tinta-suave">
          {t('playerProfile:friendship.received')}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onAccept}
            disabled={isActing}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 text-sm font-medium text-sobre-contraste transition-opacity hover:opacity-90 bg-contraste rounded-boton disabled:opacity-60"
          >
            <Check className="w-4 h-4" aria-hidden="true" />
            {t('playerProfile:friendship.accept')}
          </button>
          <button
            type="button"
            onClick={onDecline}
            disabled={isActing}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 text-sm font-medium text-tinta bg-tarjeta border border-linea rounded-lg disabled:opacity-60 ${AL_PASAR}`}
          >
            <X className="w-4 h-4" aria-hidden="true" />
            {t('playerProfile:friendship.decline')}
          </button>
        </div>
      </div>
    );
  }

  if (status === ProfileRelation.BLOCKED) {
    return (
      <div
        className="mt-3 flex items-center justify-between gap-3 py-2 pl-3 pr-2 bg-tarjeta border border-linea rounded-lg"
        data-testid="player-profile-friendship-blocked"
      >
        <span className="min-w-0 text-sm font-medium text-tinta-suave">
          {t('playerProfile:friendship.blocked')}
        </span>
        {/* Solo desbloquea quien bloqueó. Si el bloqueo es del otro
            (`blockedByMe` false) no hay nada que hacer aquí: ni botón ni menú.
            Si no se sabe —un backend que no lo dice—, el botón sale y el 403
            se explica con su aviso */}
        {profile.blockedByMe !== false && (
          <button
            type="button"
            onClick={onUnblock}
            disabled={isActing}
            className={`shrink-0 px-3 py-1.5 text-sm font-medium text-tinta bg-tarjeta border border-linea rounded-md disabled:opacity-60 ${AL_PASAR}`}
            data-testid="player-profile-unblock"
          >
            {t('playerProfile:friendship.unblock')}
          </button>
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onSend}
      disabled={isActing}
      className="mt-3 w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-sm font-medium text-sobre-contraste transition-opacity hover:opacity-90 bg-contraste rounded-boton disabled:opacity-60"
      data-testid="player-profile-add-friend"
    >
      <UserPlus className="w-4 h-4" aria-hidden="true" />
      {t('playerProfile:friendship.add')}
    </button>
  );
};

/**
 * El mismo resumen que ve el jugador en su panel, en pequeño.
 *
 * El índice estimado se marca como tal aquí también, y no solo en la página de
 * estadísticas propia: quien lo lee es igual de capaz de confundirlo con el
 * hándicap oficial de la federación, que es lo que no es.
 */
const PlayerStatsSummary = ({ profile, t }) => {
  const stats = profile.stats;

  const format = (value) =>
    value === null || value === undefined
      ? t('playerProfile:stats.noValue')
      : value.toFixed(1);

  const formatToPar = (value) => {
    if (value === null || value === undefined)
      return t('playerProfile:stats.noValue');
    return value > 0 ? `+${value.toFixed(1)}` : value.toFixed(1);
  };

  if (!stats || stats.roundsPlayed === 0) {
    return (
      <section
        className="mt-4 p-4 bg-tarjeta border border-linea rounded-lg"
        data-testid="player-profile-stats-empty"
      >
        <h3 className="text-sm font-semibold text-tinta">
          {t('playerProfile:stats.title')}
        </h3>
        {/* Sin vueltas: la bolsa, más pequeña, que va entre otras secciones
            (Agustín, 27 nov 2026) */}
        <DibujoDeMarca
          nombre="bolsa"
          className="mx-auto mt-3 h-24 w-24 text-tinta"
        />
        <p className="mt-2 text-center text-sm text-tinta-suave">
          {t('playerProfile:stats.empty')}
        </p>
      </section>
    );
  }

  const items = [
    {
      key: 'handicap',
      label: t('playerProfile:stats.handicap'),
      value:
        formatoDeIndice(profile.handicap) ?? t('playerProfile:stats.noValue'),
    },
    {
      key: 'estimatedIndex',
      label: t('playerProfile:stats.estimatedIndex'),
      value:
        formatoDeIndice(stats.estimatedIndex) ??
        t('playerProfile:stats.noValue'),
      hint: t('playerProfile:stats.estimatedIndexHint'),
    },
    {
      key: 'scoringAvg',
      label: t('playerProfile:stats.scoringAvg'),
      value: formatToPar(stats.scoringAvg),
    },
    {
      key: 'roundsPlayed',
      label: t('playerProfile:stats.roundsPlayed'),
      value: String(stats.roundsPlayed),
    },
    {
      key: 'bestDifferential',
      label: t('playerProfile:stats.bestDifferential'),
      value: format(stats.bestDifferential),
    },
    {
      key: 'tournaments',
      label: t('playerProfile:stats.tournaments'),
      value: String(stats.tournamentsTotal),
    },
  ];

  return (
    <section className="mt-4" data-testid="player-profile-stats">
      <h3 className="mb-2 text-sm font-semibold text-tinta">
        {t('playerProfile:stats.title')}
      </h3>
      <div className="grid grid-cols-3 gap-2">
        {items.map((item) => (
          <div
            key={item.key}
            className="p-3 bg-tarjeta border border-linea rounded-lg"
            data-testid={`player-profile-stat-${item.key}`}
          >
            <p className="text-xs text-tinta-suave">{item.label}</p>
            <p className="text-lg font-bold text-tinta">{item.value}</p>
            {item.hint && (
              <p className="mt-0.5 text-[11px] leading-tight text-tinta-suave">
                {item.hint}
              </p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
};

/**
 * Una página por jugador: al pasar de /players/A a /players/B el router
 * reutiliza el componente, y sin remontarlo B heredaba el estado de A —la
 * acción en vuelo, el botón ocupado, la recarga al terminar— (revisión final
 * FE-2). Con la clave en el id, cada perfil empieza de cero.
 */
const PlayerProfileRoute = () => {
  const { userId } = useParams();
  return <PlayerProfilePage key={userId} />;
};

export default PlayerProfileRoute;
