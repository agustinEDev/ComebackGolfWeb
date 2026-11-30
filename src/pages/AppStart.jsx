import { useEffect } from 'react';
import { Link, Navigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useStandalone } from '../hooks/useStandalone';
import { useRedirectIfAuthenticated } from '../hooks/useRedirectIfAuthenticated';
import GoogleSignInButton from '../components/ui/GoogleSignInButton';
import FullScreenLoader from '../components/ui/FullScreenLoader';
import BrandMark, { Wordmark } from '../components/ui/BrandMark';
import {
  PRINCIPAL,
  SECUNDARIO,
  AL_PULSAR_ENLACE,
} from '../components/ui/clasesDeBoton';
import { laPantallaEstaLista } from '../utils/cortinaDeArranque';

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
 * Con sesion se va al panel. Sin ella se entra, que es lo que uno espera de una
 * aplicacion abierta desde su icono: la portada es para el navegador, donde
 * tiene sentido enseñarla o compartirla, y desde aqui se llega por el enlace
 * del pie.
 */
const AppStart = () => {
  const { t, ready: textosListos } = useTranslation(['auth', 'common']);
  const esAplicacionInstalada = useStandalone();
  const comprobandoSesion = useRedirectIfAuthenticated({
    enabled: esAplicacionInstalada,
    // En el campo no hay cobertura, y esta es la pantalla por la que se entra:
    // si la sesion no se puede COMPROBAR —que no es lo mismo que ser rechazada—
    // se entra con la guardada, en vez de dejar un formulario que no se puede
    // enviar. Solo aqui: en el navegador la portada sigue siendo utilizable.
    entrarSinRed: true,
  });

  // El aviso a la cortina del arranque (FE #485). Esta es la otra salida: sin
  // sesion se entra por aqui, y el formulario es la pantalla terminada.
  //
  // Con sesion NO se avisa, y no hace falta ningun guardia para ello:
  // `useRedirectIfAuthenticated` deja `comprobandoSesion` arriba mientras
  // redirige —a proposito, para no pintar el formulario un instante—, asi que
  // la cortina sigue puesta hasta que el panel avise por su cuenta.
  // Los textos cuentan: los trozos de i18n llegan en diferido y sin ellos esta
  // pantalla enseña `appStart.title` en crudo, con su cambio de texto un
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
  // acceso directo que abre en pestaña—, quien tenga sesion aterrizaria aqui en
  // la portada en vez de en el panel. No hay red para eso: la deteccion antigua
  // de `Landing` exige `useStandalone()`, que es justo lo que habria fallado, y
  // ademas se llega con `REPLACE`, no con `POP`. Se asume: el caso es raro y la
  // portada sigue siendo utilizable, con su boton de entrar.
  if (!esAplicacionInstalada) {
    return <Navigate to="/" replace />;
  }

  // Mientras se resuelve la sesion no se enseña nada: apareceria el formulario
  // entero para desaparecer un segundo despues.
  if (comprobandoSesion) {
    return <FullScreenLoader />;
  }

  // La portada de las apps (la de las tiendas y la instalada desde la web): la
  // marca arriba, en Deep Forest, y abajo una hoja con las formas de entrar. Se
  // pinta con sus propios colores arriba en los dos temas; la hoja, con los del
  // tema. Dentro de las apps no hay pie: la privacidad y los terminos van aqui,
  // que las tiendas los piden alcanzables sin sesion
  return (
    <div
      data-paleta="propia"
      className="flex min-h-[100dvh] w-full flex-col bg-forest [--cbg-foco:var(--cbg-lime)]"
    >
      <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-6 pb-8 pt-[calc(2rem+env(safe-area-inset-top))]">
        {/* El sello CG, grande y tenue, de marca de agua: decorativo */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-[0.05] select-none"
        >
          <BrandMark tinta="acid" className="w-[22rem] max-w-none" />
        </span>
        {/* El wordmark, que ya es el nombre; para el lector de pantalla, el
            encabezado */}
        <Wordmark
          className="relative h-24 w-auto [@media(min-height:720px)]:h-32"
          tinta="acid"
        />
        <h1 className="sr-only">Comeback Golf</h1>
        <p className="relative mt-4 text-sm font-bold tracking-wide text-lime">
          {t('appStart.tagline')}
        </p>
      </div>

      <div className="w-full rounded-t-3xl bg-tarjeta px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-8 text-tinta">
        <div className="mx-auto w-full max-w-md">
          <h2 className="font-poppins text-xl font-black">
            {t('appStart.title')}
          </h2>
          <p className="mt-1 text-sm text-tinta-suave">
            {t('appStart.subtitle')}
          </p>

          <div className="mt-6 grid gap-3">
            <Link
              to="/register"
              className={`block py-4 ${PRINCIPAL} ${AL_PULSAR_ENLACE}`}
            >
              {t('appStart.createAccount')}
            </Link>
            <Link
              to="/login"
              className={`block py-4 ${SECUNDARIO} ${AL_PULSAR_ENLACE}`}
            >
              {t('appStart.signInWithEmail')}
            </Link>
            <GoogleSignInButton flow="login" />
          </div>

          {/* La salida hacia la portada: discreta, para quien quiera saber que
              es esto sin que compita con lo que de verdad se viene a hacer */}
          <Link
            to="/"
            className="mt-6 block text-center text-sm text-tinta-suave underline underline-offset-4"
          >
            {t('appStart.whatIsThis')}
          </Link>
          <nav
            aria-label="Legal"
            className="mt-3 flex justify-center gap-4 text-xs text-tinta-suave"
          >
            <Link to="/privacy" className="underline-offset-4 hover:underline">
              {t('footer.privacy', { ns: 'common' })}
            </Link>
            <Link to="/terms" className="underline-offset-4 hover:underline">
              {t('footer.terms', { ns: 'common' })}
            </Link>
          </nav>
        </div>
      </div>
    </div>
  );
};

export default AppStart;
