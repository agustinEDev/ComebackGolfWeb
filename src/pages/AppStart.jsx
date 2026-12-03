import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useStandalone } from '../hooks/useStandalone';
import { useRedirectIfAuthenticated } from '../hooks/useRedirectIfAuthenticated';
import GoogleSignInButton from '../components/ui/GoogleSignInButton';
import AppleSignInButton from '../components/ui/AppleSignInButton';
import FullScreenLoader from '../components/ui/FullScreenLoader';
import BrandMark, { Wordmark } from '../components/ui/BrandMark';
import {
  ENLACE_PRINCIPAL,
  ENLACE_SECUNDARIO,
} from '../components/auth/clasesDeAcceso';
import { laPantallaEstaLista } from '../utils/cortinaDeArranque';
import { DESDE_LA_PORTADA_DE_LAS_APPS } from '../utils/standalone';

/**
 * Por donde arranca la aplicacion instalada (FE #465).
 *
 * Es la ruta del `start_url` del manifiesto, y existe para que `/` deje de
 * hacer dos papeles. Antes la aplicacion abria en la portada y habia que
 * ADIVINAR, mirando el tipo de navegacion, si aquello era un arranque o una
 * visita normal; adivinar fallo dos veces —quien entraba por un enlace
 * compartido y luego pulsaba el logo, y quien volvia atras desde el panel—.
 * Aqui no hay nada que adivinar: a esta pantalla solo se llega arrancando.
 *
 * Con sesion se va al panel. Sin ella, la portada de las apps (la de las
 * tiendas y la instalada desde la web): las formas de entrar o de crear una
 * cuenta, que es lo que uno espera de una aplicacion abierta desde su icono. La
 * portada web es para el navegador, donde tiene sentido enseñarla o
 * compartirla, y desde aqui se llega por su enlace.
 */
const AppStart = () => {
  const { t, ready: textosListos } = useTranslation(['auth', 'common']);
  const esAplicacionInstalada = useStandalone();
  // Un intento con Apple en marcha (la hoja nativa de iOS): mientras, ni Google
  // ni las otras formas de entrar
  const [appleEnCurso, setAppleEnCurso] = useState(false);
  // Y que se vea: como un botón desactivado
  const pareceDesactivado = appleEnCurso
    ? ' opacity-50 cursor-not-allowed pointer-events-none'
    : '';
  const mientrasApple = appleEnCurso
    ? {
        'aria-disabled': true,
        tabIndex: -1,
        onClick: (e) => e.preventDefault(),
      }
    : {};
  const comprobandoSesion = useRedirectIfAuthenticated({
    enabled: esAplicacionInstalada,
    // En el campo no hay cobertura, y esta es la pantalla por la que se entra:
    // si la sesion no se puede COMPROBAR —que no es lo mismo que ser rechazada—
    // se entra con la guardada, en vez de dejar unas formas de entrar que sin
    // red no llevan a ninguna parte. Solo aqui: en el navegador la portada sigue siendo utilizable.
    entrarSinRed: true,
  });

  // El aviso a la cortina del arranque (FE #485). Esta es la otra salida: sin
  // sesion se entra por aqui, y la portada de las apps es la pantalla terminada.
  //
  // Con sesion NO se avisa, y no hace falta ningun guardia para ello:
  // `useRedirectIfAuthenticated` deja `comprobandoSesion` arriba mientras
  // redirige —a proposito, para no pintar la portada un instante—, asi que
  // la cortina sigue puesta hasta que el panel avise por su cuenta.
  // Los textos cuentan: los trozos de i18n llegan en diferido y sin ellos esta
  // pantalla enseña `appStart.tagline` en crudo, con su cambio de texto un
  // instante despues. Es el mismo parpadeo con otra cara.
  useEffect(() => {
    if (!comprobandoSesion && esAplicacionInstalada && textosListos) {
      laPantallaEstaLista();
    }
  }, [comprobandoSesion, esAplicacionInstalada, textosListos]);

  // En el navegador esta ruta no pinta nada: la puerta es la portada. Puede
  // llegarse por un enlace copiado o por una instalacion que se desinstalo.
  //
  // Si un arranque instalado NO llegara a detectarse —modo `minimal-ui`, un
  // acceso directo que abre en pestaña—, se veria
  // la landing, como en el navegador: `Landing` tambien decide con
  // `useStandalone()`, que es justo lo que habria fallado. Se asume: el caso es
  // raro y la landing sigue siendo utilizable, con sus botones de entrar.
  if (!esAplicacionInstalada) {
    return <Navigate to="/" replace />;
  }

  // Mientras se resuelve la sesion no se enseña nada: apareceria la portada
  // entera para desaparecer un segundo despues.
  if (comprobandoSesion) {
    return <FullScreenLoader />;
  }

  // La portada de las apps (la de las tiendas y la instalada desde la web): el
  // nombre arriba, con el sello detras, y debajo las formas de entrar, sin
  // recuadros, a lo minimo. Un solo fondo, en los colores del tema: clara en claro y verde oscuro en
  // oscuro, sin mezclar los de uno con los del otro. Dentro de las apps no hay
  // pie: los textos legales van aqui, que las tiendas piden la politica de
  // privacidad alcanzable sin sesion
  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col overflow-hidden bg-fondo text-tinta">
      {/* El sello, grande, de marca de agua: empieza cerca del borde de arriba,
          sin cortarse, y sigue hacia abajo por detras de los botones (Agustin,
          en el iPhone, 1 dic 2026: encajado alrededor del nombre quedaba
          forzado). Decorativo, tenue como las marcas de agua, en la tinta del
          tema; con tope en las tabletas */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[calc(1.25rem+env(safe-area-inset-top))] -translate-x-1/2 select-none opacity-[0.07]"
      >
        <BrandMark tinta="tema" className="w-[min(150vw,52rem)] max-w-none" />
      </span>
      <div className="flex flex-1 flex-col items-center justify-center px-6 pb-4 pt-[calc(2rem+env(safe-area-inset-top))]">
        {/* El nombre y el lema, delante del sello */}
        <div className="relative flex flex-col items-center">
          {/* El wordmark, que ya es el nombre; para el lector de pantalla, el
              encabezado. En la tinta del tema */}
          <Wordmark
            className="relative h-24 w-auto [@media(min-height:720px)]:h-32"
            tinta="tema"
          />
          <h1 className="sr-only">Comeback Golf</h1>
          {/* El lema, en texto llano: sin chapa, que la pantalla va a lo minimo */}
          <p className="relative mt-3 text-sm font-semibold text-tinta-suave">
            {t('appStart.tagline')}
          </p>
        </div>
      </div>

      {/* Posicionado, para ir delante del sello: en un movil bajo el sello llega
          hasta aqui, y sin esto se pintaba encima de los botones */}
      <div className="relative w-full px-6 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto w-full max-w-md">
          <div className="grid gap-3">
            <Link
              to="/register"
              className={`${ENLACE_PRINCIPAL}${pareceDesactivado}`}
              {...mientrasApple}
            >
              {t('appStart.createAccount')}
            </Link>
            <Link
              to="/login"
              className={`${ENLACE_SECUNDARIO}${pareceDesactivado}`}
              {...mientrasApple}
            >
              {t('appStart.signInWithEmail')}
            </Link>
            {/* Apple encima de Google, del mismo tamaño (ADR-016): negro o
                blanco segun el tema, se ve sin borde */}
            <AppleSignInButton onEnCurso={setAppleEnCurso} />
            {/* El boton de Google se pinta con el fondo de la app: sobre esta
                pantalla, del mismo color, necesita su borde para verse boton */}
            <div className="border border-linea">
              <GoogleSignInButton flow="login" disabled={appleEnCurso} />
            </div>
          </div>

          {/* La salida hacia la portada: discreta, para quien quiera saber que
              es esto sin que compita con lo que de verdad se viene a hacer */}
          <Link
            to="/"
            state={DESDE_LA_PORTADA_DE_LAS_APPS}
            className="mt-4 block text-center text-sm text-tinta-suave underline underline-offset-4"
          >
            {t('appStart.whatIsThis')}
          </Link>
          {/* Los legales, en una sola linea y con nombres cortos, con un alto
              tocable (44 px, lo que pide Apple) aunque el texto sea pequeño */}
          <nav
            aria-label={t('appStart.legal')}
            className="mt-1 flex justify-center gap-x-3 text-xs text-tinta-suave"
          >
            {[
              ['/privacy', 'appStart.privacy'],
              ['/terms', 'appStart.terms'],
              ['/legal', 'appStart.legalNotice'],
            ].map(([ruta, clave]) => (
              <Link
                key={ruta}
                to={ruta}
                className="inline-flex min-h-11 items-center px-2 underline-offset-4 hover:underline"
              >
                {t(clave)}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </div>
  );
};

export default AppStart;
