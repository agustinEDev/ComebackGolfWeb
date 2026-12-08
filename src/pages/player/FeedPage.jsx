import {
  AL_PASAR,
  AL_PASAR_EN_ENLACE,
} from '../../components/ui/clasesDeComportamiento';
import {
  useState,
  useEffect,
  useLayoutEffect,
  useCallback,
  useRef,
  useMemo,
} from 'react';
import { Link, useLocation } from 'react-router';
import {
  AlertCircle,
  Loader,
  RefreshCw,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import customToast from '../../utils/toast';
import { esFalloDeRed } from '../../utils/sinCobertura';
import HeaderAuth from '../../components/layout/HeaderAuth';
import { useAuth } from '../../hooks/useAuth';
import {
  leeLasNovedades,
  ponLasNovedadesACero,
  suscribeALasNovedades,
} from '../../hooks/useNovedadesDeActividad';
import { useCargaCancelableEffect } from '../../hooks/useCargaCancelableEffect';
import ActivityEventCard from '../../components/feed/ActivityEventCard';
import FriendRequestCard from '../../components/feed/FriendRequestCard';
import DiasDeActividad from '../../components/feed/DiasDeActividad';
import { armaLaLineaDeActividad } from '../../domain/services/lineaDeActividad';
import {
  getFriendsFeedUseCase,
  markFeedAsSeenUseCase,
  respondFriendRequestUseCase,
} from '../../composition';
import BlockLoader from '../../components/ui/BlockLoader';
import { PANTALLA_MENOS_BARRA_INFERIOR } from '../../utils/barraInferior';
import { marcaDeAgua } from '../../utils/marcaDeAgua';
import DibujoDeMarca from '../../components/ui/DibujoDeMarca';
import TarjetaDeAvisos from '../../components/feed/TarjetaDeAvisos';
import { refrescaElNumeroDelIcono } from '../../hooks/useNumeroDelIcono';

const PAGE_SIZE = 20;

// Lo de una recarga sobre lo ya cargado: lo conocido se actualiza en su sitio
// (por id) y lo nuevo entra arriba
const mezclaArriba = (cargados, frescos) => {
  const porId = new Map(frescos.map((e) => [e.id, e]));
  const nuevos = frescos.filter((e) => !cargados.some((c) => c.id === e.id));
  return [...nuevos, ...cargados.map((c) => porId.get(c.id) ?? c)];
};

// Una página más, al final, sin repetir lo que ya hay
const mezclaAbajo = (cargados, pagina) => {
  const ya = new Set(cargados.map((e) => e.id));
  return [...cargados, ...pagina.filter((e) => !ya.has(e.id))];
};

// El número del botón y del icono se pone a cero cuando el backend ha guardado
// la visita. Que falle no debe impedir leer el feed: lo peor que pasa es que el
// número siga puesto hasta la próxima visita.
const marcaComoVisto = () => {
  markFeedAsSeenUseCase
    .execute()
    .then(() => {
      ponLasNovedadesACero();
      // Y el del icono de la app, que es otro: lo pide a la API (ADR-018)
      refrescaElNumeroDelIcono();
    })
    .catch(() => {});
};

/**
 * FeedPage - Actividad: lo propio y lo de los amigos en una sola línea de
 * tiempo (FE-1).
 *
 * Arriba, las solicitudes de amistad, que se aceptan ahí mismo. Debajo, las
 * tarjetas de lo más reciente a lo más antiguo, separadas por días, con la
 * marca de «nuevo» en lo llegado desde la última visita. Sin pestañas.
 *
 * Sustituye a Amigos en la barra inferior: la lista de amigos vive a un toque
 * de aquí, que es donde uno acaba mirando a sus amigos de todos modos.
 */
const FeedPage = () => {
  const { t } = useTranslation(['feed', 'common']);
  const { user, loading: isLoadingUser } = useAuth();

  const [events, setEvents] = useState([]);
  const [authors, setAuthors] = useState({});
  const [courses, setCourses] = useState({});
  const [requests, setRequests] = useState([]);
  const [unseenCount, setUnseenCount] = useState(0);
  const [nextCursor, setNextCursor] = useState(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  // null, 'red' (sin cobertura) u 'otro': con fallo no se dice «no hay nada»
  const [loadError, setLoadError] = useState(null);
  // Por solicitud: 'enviando' mientras se responde, 'aceptada' después
  const [requestStates, setRequestStates] = useState({});

  // Lo que hace falta para recargar estando ya en Actividad (revisión FE-1):
  // si la primera carga ya llegó y si hay una recarga en marcha
  const cargado = useRef(false);
  const recargando = useRef(false);
  const cargandoMas = useRef(false);
  const recargaPendiente = useRef(false);
  // Lo cargado, para que la recarga sepa si su página enlaza con ello. Se
  // escribe a la vez que `events`, en el mismo sitio, y no en un efecto al
  // pintar: una recarga que salta justo al llegar la primera página, antes de
  // que React la pinte, veía aún el feed vacío de antes, no enlazaba y cambiaba
  // el cursor de lo cargado por el suyo. Por eso solo se cambian con
  // `ponEventos`, que escribe los dos
  const cargados = useRef([]);
  const ponEventos = useCallback((siguientes) => {
    cargados.current = siguientes;
    setEvents(siguientes);
  }, []);

  // Se marca como visto una sola vez por visita. Sin esto, cada paginación
  // volvería a marcarlo, y el aviso se apagaría por refrescar en vez de por
  // haber mirado.
  const yaMarcado = useRef(false);

  // Depende del id y no del objeto `user`: si el proveedor de sesión devuelve
  // un objeto nuevo por render —aunque represente al mismo usuario—, atarse a
  // su identidad vuelve a pedir el feed sin parar.
  const userId = user?.id;

  // De quién es el feed que se ve. La recarga de fondo y «Cargar más» van por
  // su cuenta, fuera de la carga de la página: si al contestar la cuenta ya es
  // otra, lo suyo no se mezcla en el feed nuevo ni se da por visto en ella.
  // Se pone al confirmar el cambio, antes de que conteste nada
  const deQuienRef = useRef(userId);
  // Con otra cuenta, lo cargado era de la anterior: hasta que llegue la
  // primera página de esta no hay sobre qué recargar —una recarga mezclaría lo
  // suyo con lo de la otra cuenta—. Y cambiar de cuenta con Actividad abierta
  // es otra visita: su primera página se da por vista, una vez por cuenta.
  // Solo refs: `cargados` y el estado los pone `alCargar` al llegar, antes de
  // que nada los pueda leer
  useLayoutEffect(() => {
    deQuienRef.current = userId;
    cargado.current = false;
    yaMarcado.current = false;
  }, [userId]);

  /**
   * Hay novedades estando ya en Actividad —el número subió al volver a la
   * aplicación o a la red, o se ha vuelto a pulsar Actividad—: se pide otra
   * vez la primera página y se da por vista, con lo que el número vuelve a
   * cero. Se MEZCLA con lo cargado, no lo sustituye: lo nuevo entra arriba, lo
   * ya pintado se actualiza, y las páginas traídas con «Cargar más» y su
   * cursor se quedan —ni se pierde lo leído ni salta el scroll—. Las
   * solicitudes sí se cambian por las de ahora: se leen en vivo.
   *
   * Una recarga a la vez, y nunca con un «Cargar más» en vuelo: se apunta y se
   * hace al acabar. Si falla, se queda lo que había, sin avisos: no lo ha
   * pedido nadie.
   */
  const recarga = useCallback(async () => {
    if (!cargado.current || recargando.current) return;
    if (cargandoMas.current) {
      recargaPendiente.current = true;
      return;
    }
    recargando.current = true;
    const deQuien = deQuienRef.current;
    try {
      const page = await getFriendsFeedUseCase.execute({ limit: PAGE_SIZE });
      if (deQuienRef.current !== deQuien) return;
      const antes = cargados.current;
      ponEventos(mezclaArriba(antes, page.events));
      setAuthors((prev) => ({ ...prev, ...page.authors }));
      setCourses((prev) => ({ ...prev, ...page.courses }));
      setRequests(page.pendingFriendRequests || []);
      setUnseenCount(page.unseenCount || 0);
      // El cursor, coherente con la mezcla: si la página fresca enlaza con lo
      // cargado (comparte alguna entrada), entre las dos no falta nada y sigue
      // el cursor de siempre, el de la última página traída con «Cargar más».
      // Si no enlaza —no había nada, o han llegado más entradas de las que
      // caben en una página—, queda un hueco por debajo y manda el suyo: lo ya
      // pintado se queda y lo repetido no se duplica al seguir bajando
      const conocidos = new Set(antes.map((e) => e.id));
      // Una página fresca vacía solo «enlaza» si hay algo cargado: con el feed
      // vacío no hay cursor que llegue a su página siguiente (CodeRabbit FE #947)
      const enlaza =
        page.events.length === 0
          ? antes.length > 0
          : page.events.some((e) => conocidos.has(e.id));
      if (!enlaza) setNextCursor(page.nextCursor ?? null);
      marcaComoVisto();
    } catch {
      // Se queda lo que había
    } finally {
      recargando.current = false;
    }
  }, [ponEventos]);

  // La primera página, al entrar o con «Reintentar». Si cambia el usuario con
  // una en vuelo, la vieja ni se pinta ni avisa. `t` solo se usa en el aviso,
  // que se lee al llegar el fallo: cambiar de idioma no vuelve a pedir el feed
  const { cargando, recargar: reintentar } = useCargaCancelableEffect(
    () => getFriendsFeedUseCase.execute({ limit: PAGE_SIZE }),
    [userId],
    {
      activa: Boolean(userId),
      alCargar: (page) => {
        ponEventos(page.events);
        setAuthors(page.authors);
        setCourses(page.courses);
        setRequests(page.pendingFriendRequests || []);
        setUnseenCount(page.unseenCount || 0);
        setNextCursor(page.nextCursor);
        setLoadError(null);
        cargado.current = true;

        if (!yaMarcado.current) {
          yaMarcado.current = true;
          marcaComoVisto();
        }
      },
      alFallar: (err) => {
        // `catch` sin el error no dejaba distinguir un backend roto de no tener
        // cobertura, y las dos cosas acababan en el mismo aviso
        const deRed = esFalloDeRed(err);
        setLoadError(deRed ? 'red' : 'otro');
        customToast.error(
          t(deRed ? 'common:sinConexion.mensaje' : 'common:errors.generic'),
        );
      },
    },
  );
  // Sin usuario no se pide nada y se sigue esperando, como antes
  const isLoading = cargando || !userId;

  // El número sube mientras se mira Actividad: se recarga. Se escucha la
  // pieza que lo guarda, sin pasar por un estado: solo cuando CAMBIA y queda
  // por encima de cero —no por el que ya hubiera al entrar, que lo atiende la
  // primera carga, ni porque se vuelva a fijar el mismo—, y si marcar falla el
  // número no cambia, así que no vuelve a dispararse
  useEffect(() => {
    let visto = leeLasNovedades();
    return suscribeALasNovedades(() => {
      const ahora = leeLasNovedades();
      if (ahora === visto) return;
      visto = ahora;
      if (ahora > 0) recarga();
    });
  }, [recarga]);

  // Pulsar Actividad estando en Actividad no vuelve a montar la página, pero
  // sí cambia la entrada del historial
  const { key: entrada } = useLocation();
  const entradaVista = useRef(entrada);
  useEffect(() => {
    if (entradaVista.current === entrada) return;
    entradaVista.current = entrada;
    recarga();
  }, [entrada, recarga]);

  const handleLoadMore = async () => {
    if (!nextCursor || isLoadingMore) return;

    setIsLoadingMore(true);
    cargandoMas.current = true;
    const deQuien = deQuienRef.current;
    try {
      const page = await getFriendsFeedUseCase.execute({
        limit: PAGE_SIZE,
        cursor: nextCursor,
      });
      // Es de la cuenta anterior: no se mezcla en el feed de esta
      if (deQuienRef.current !== deQuien) return;
      // Sin repetir lo que una recarga ya hubiera traído
      ponEventos(mezclaAbajo(cargados.current, page.events));
      setAuthors((prev) => ({ ...prev, ...page.authors }));
      setCourses((prev) => ({ ...prev, ...page.courses }));
      setNextCursor(page.nextCursor);
    } catch (err) {
      if (deQuienRef.current !== deQuien) return;
      customToast.error(
        t(
          esFalloDeRed(err)
            ? 'common:sinConexion.mensaje'
            : 'common:errors.generic',
        ),
      );
    } finally {
      setIsLoadingMore(false);
      cargandoMas.current = false;
      // La recarga que llegó mientras tanto se hace ahora
      if (recargaPendiente.current) {
        recargaPendiente.current = false;
        recarga();
      }
    }
  };

  const respond = async (friendshipId, action) => {
    setRequestStates((prev) => ({ ...prev, [friendshipId]: 'enviando' }));
    try {
      await respondFriendRequestUseCase.execute(friendshipId, action);
      if (action === 'ACCEPT') {
        setRequestStates((prev) => ({ ...prev, [friendshipId]: 'aceptada' }));
      } else {
        setRequests((prev) =>
          prev.filter((r) => r.friendshipId !== friendshipId),
        );
      }
    } catch (err) {
      // La tarjeta se queda como estaba, con sus botones, para volver a probar
      setRequestStates((prev) => {
        const resto = { ...prev };
        delete resto[friendshipId];
        return resto;
      });
      customToast.error(
        t(
          esFalloDeRed(err)
            ? 'common:sinConexion.mensaje'
            : 'common:errors.generic',
        ),
      );
    }
  };

  const ahora = new Date();
  const linea = useMemo(
    () =>
      armaLaLineaDeActividad({
        eventos: events,
        solicitudes: requests,
        novedades: unseenCount,
        ahora: new Date(),
      }),
    [events, requests, unseenCount],
  );

  if (isLoadingUser || isLoading) {
    // La cabecera se queda puesta durante la espera: aparecer de golpe al
    // terminar es un salto, y de eso va justamente FE #495. El dibujo si es el
    // compartido.
    return (
      <div
        className={`${PANTALLA_MENOS_BARRA_INFERIOR} bg-fondo ${marcaDeAgua('green-bandera')}`}
      >
        <HeaderAuth user={user} />
        <BlockLoader texto={t('feed:loading')} />
      </div>
    );
  }

  // Una página puede llegar con menos entradas de las pedidas, o con ninguna
  // que se sepa pintar, y aun así traer cursor: entonces queda más que ver y
  // no se dice «no hay nada», se ofrece «Cargar más»
  const vacio =
    linea.dias.length === 0 && linea.solicitudes.length === 0 && !nextCursor;
  // Lo que de verdad pinta el vacío (con error se dice el error): con su
  // dibujo, y sin la marca de agua de detrás
  const muestraVacio = vacio && !loadError;

  return (
    <div
      className={`${PANTALLA_MENOS_BARRA_INFERIOR} bg-fondo ${marcaDeAgua(muestraVacio ? null : 'green-bandera')}`}
    >
      <HeaderAuth user={user} />

      <main className="max-w-2xl mx-auto px-4 py-6 pb-24">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h1 className="hidden md:block text-xl font-bold text-tinta">
              {t('feed:title')}
            </h1>
            <p className="text-sm text-tinta-suave">{t('feed:subtitle')}</p>
          </div>
          <Link
            to="/friends"
            className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-tinta border border-borde rounded-boton ${AL_PASAR_EN_ENLACE}`}
            data-testid="feed-friends-link"
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            {t('feed:tabs.friends')}
          </Link>
        </div>

        {/* La pregunta de los avisos, solo dentro de la app (ADR-018) */}
        <TarjetaDeAvisos />

        {loadError ? (
          <LoadError
            deRed={loadError === 'red'}
            onRetry={() => reintentar()}
            t={t}
          />
        ) : vacio ? (
          <EmptyFeed t={t} />
        ) : (
          <>
            {linea.solicitudes.length > 0 && (
              <div className="space-y-3 mb-6" data-testid="feed-solicitudes">
                {linea.solicitudes.map((solicitud) => (
                  <FriendRequestCard
                    key={solicitud.friendshipId}
                    solicitud={solicitud}
                    autores={authors}
                    estado={
                      requestStates[solicitud.friendshipId] || 'pendiente'
                    }
                    onAceptar={() => respond(solicitud.friendshipId, 'ACCEPT')}
                    onRechazar={() =>
                      respond(solicitud.friendshipId, 'DECLINE')
                    }
                    ahora={ahora}
                  />
                ))}
              </div>
            )}

            {linea.dias.length > 0 && (
              <DiasDeActividad
                dias={linea.dias}
                ahora={ahora}
                data-testid="feed-events"
                pintaTarjeta={(tarjeta) => (
                  <ActivityEventCard
                    key={tarjeta.clave}
                    tarjeta={tarjeta}
                    autores={authors}
                    campos={courses}
                    yoId={userId}
                    ahora={ahora}
                  />
                )}
              />
            )}

            {nextCursor && (
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={isLoadingMore}
                className={`mt-4 w-full py-2.5 text-sm font-medium text-tinta bg-tarjeta border border-linea rounded-lg disabled:opacity-60 ${AL_PASAR}`}
                data-testid="feed-load-more"
              >
                {isLoadingMore ? (
                  <Loader className="w-4 h-4 animate-spin mx-auto" />
                ) : (
                  t('feed:loadMore')
                )}
              </button>
            )}
          </>
        )}
      </main>
    </div>
  );
};

/**
 * No se ha podido cargar. Sin cobertura se dice así —«aún no hay nada que
 * contar» sería una afirmación que no se sostiene sin haber podido preguntar—,
 * y en los dos casos se ofrece volver a intentarlo.
 */
const LoadError = ({ deRed, onRetry, t }) => (
  <div
    data-testid={deRed ? 'feed-sin-cobertura' : 'feed-error'}
    className="flex flex-col items-center justify-center py-12 text-center"
  >
    {deRed ? (
      <WifiOff className="w-12 h-12 text-tinta-suave mb-3" aria-hidden="true" />
    ) : (
      <AlertCircle
        className="w-12 h-12 text-tinta-suave mb-3"
        aria-hidden="true"
      />
    )}
    <p className="text-tinta font-semibold mb-1">
      {deRed ? t('common:sinConexion.aviso') : t('feed:loadError')}
    </p>
    {deRed && (
      <p className="text-tinta-suave text-sm">
        {t('feed:sinCoberturaDetalle')}
      </p>
    )}
    <button
      type="button"
      onClick={onRetry}
      className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-sobre-contraste bg-contraste rounded-boton transition-opacity hover:opacity-90"
    >
      <RefreshCw className="w-4 h-4" aria-hidden="true" />
      {t('feed:retry')}
    </button>
  </div>
);

/**
 * El feed vacío es el estado normal al principio, no un error: sin amigos, con
 * amigos que aún no han jugado, o recién llegado. Se ofrece el único paso que
 * lo arregla en vez de dejar la pantalla en blanco.
 */
const EmptyFeed = ({ t }) => (
  <div
    className="text-center py-16 px-6 bg-tarjeta border border-contorno rounded-tarjeta"
    data-testid="feed-empty"
  >
    {/* Su dibujo; la página quita entonces la marca de agua (27 nov 2026) */}
    <DibujoDeMarca nombre="green" className="mx-auto h-32 w-32 text-tinta" />
    <h2 className="mt-3 text-base font-semibold text-tinta">
      {t('feed:empty.noActivity')}
    </h2>
    <p className="mt-1 text-sm text-tinta-suave">
      {t('feed:empty.noActivityHint')}
    </p>
    <Link
      to="/friends"
      className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-sobre-contraste bg-contraste rounded-boton transition-opacity hover:opacity-90"
    >
      <UserPlus className="w-4 h-4" aria-hidden="true" />
      {t('feed:empty.addFriends')}
    </Link>
  </div>
);

export default FeedPage;
