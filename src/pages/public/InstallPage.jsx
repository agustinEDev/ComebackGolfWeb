import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Wordmark } from '../../components/ui/BrandMark';
import InsigniaDeLaAppStore from '../../components/ui/InsigniaDeLaAppStore';
import {
  AL_PULSAR_BOTON,
  AL_PULSAR_ENLACE,
  PRINCIPAL,
  SECUNDARIO,
} from '../../components/ui/clasesDeBoton';
import { useAuth } from '../../hooks/useAuth';
// Las utilidades del arranque llegan por prop (`delArranque`), no se importan: desde
// aquí el empaquetador las sacaría a ficheros propios del arranque. `esAndroid` y
// `useAuth` sí: sus trozos no cambian por importarlos desde esta página
import { esAndroid } from '../../utils/tiendaDeApple';

// Si no se sabe aún si hay sesión, cuánto se espera antes de ofrecer entrar, como
// en `/c/`: que nunca se quede sin salida, y que con sesión no parpadeen los botones
const TOPE_DE_LA_SESION_MS = 3000;

/**
 * Qué se ofrece en este dispositivo. Dentro de la app de las tiendas, nada que
 * instalar. En iPhone y iPad, la App Store, también con la web ya añadida a la
 * pantalla de inicio (como el aviso de abajo, 9 dic 2026). En Android, la web
 * instalada desde Chrome (la app aún no está en Google Play), salvo que ya se
 * esté usando instalada. El resto es un ordenador: el QR para abrirla en el móvil.
 * @returns {'instalada'|'ios'|'android'|'ordenador'}
 */
const queSeOfrece = ({ enLaApp, esIOS, instalada }) => {
  if (enLaApp()) return 'instalada';
  if (esIOS()) return 'ios';
  if (esAndroid(navigator.userAgent, navigator.userAgentData?.platform)) {
    return instalada() ? 'instalada' : 'android';
  }
  return 'ordenador';
};

/**
 * El aviso de instalar de Chrome (`beforeinstallprompt`), recogido antes de
 * montar la aplicación (FE #334). Sin mirar si se cerró el aviso de abajo: a
 * esta página se viene a instalar. El aviso es de un solo uso: tras pulsar se
 * olvida, y si se rechaza (o falla, por estar ya gastado) quedan los pasos a mano.
 * Si Chrome avisa de que se ha instalado (`appinstalled`, que llega como `null`),
 * `alInstalarse`: no es lo mismo que no tener aviso.
 */
const useAvisoDelNavegador = (
  { avisoCapturado, alAviso, olvidaElAviso },
  alInstalarse,
) => {
  const [aviso, setAviso] = useState(avisoCapturado);
  const [aceptado, setAceptado] = useState(false);

  // También el que llegue después de montar; y `null` si se instala
  useEffect(() => {
    const baja = alAviso((evento) =>
      evento ? setAviso(evento) : alInstalarse(),
    );
    return () => {
      baja();
    };
  }, [alAviso, alInstalarse]);

  const instalar = async () => {
    const evento = aviso;
    setAviso(null);
    // Y en la captura: volviendo a esta página sin recargar saldría otra vez
    olvidaElAviso();
    try {
      await evento.prompt();
      const { outcome } = await evento.userChoice;
      setAceptado(outcome === 'accepted');
    } catch {
      setAceptado(false);
    }
  };

  return { hayAviso: aviso !== null, aceptado, instalar };
};

/** Los pasos a mano en Android: Chrome, su menú ⋮, «Instalar aplicación». */
const PasosDeAndroid = ({ t }) => (
  <ol
    data-testid="pasos-de-android"
    className="mt-4 list-decimal space-y-2 pl-6 text-left font-medium text-tinta"
  >
    <li>{t('installPage.android.steps.chrome')}</li>
    <li>{t('installPage.android.steps.menu')}</li>
    <li>{t('installPage.android.steps.install')}</li>
  </ol>
);

const Titulo = ({ children }) => (
  <h1 className="text-[2rem] leading-tight font-black tracking-tight text-tinta">
    {children}
  </h1>
);

const ParaIOS = ({ t }) => (
  <>
    <Titulo>{t('installPage.ios.title')}</Titulo>
    <div className="mt-6 flex justify-center">
      <InsigniaDeLaAppStore alto={56} />
    </div>
    <p className="mt-4 text-center font-semibold text-tinta">
      {t('installPage.ios.body')}
    </p>
  </>
);

const ParaAndroid = ({ t, delArranque, alInstalarse }) => {
  const { hayAviso, aceptado, instalar } = useAvisoDelNavegador(
    delArranque,
    alInstalarse,
  );
  let contenido;
  if (aceptado) {
    contenido = (
      <p role="status" className="mt-6 font-semibold text-tinta">
        {t('installPage.android.installing')}
      </p>
    );
  } else if (hayAviso) {
    contenido = (
      <button
        type="button"
        onClick={instalar}
        className={`mt-6 w-full px-5 py-3 ${PRINCIPAL} ${AL_PULSAR_BOTON}`}
      >
        {t('installPage.android.install')}
      </button>
    );
  } else {
    contenido = (
      <>
        <p className="mt-3 font-medium text-tinta-suave">
          {t('installPage.android.stepsIntro')}
        </p>
        <PasosDeAndroid t={t} />
      </>
    );
  }
  return (
    <>
      <Titulo>{t('installPage.android.title')}</Titulo>
      {contenido}
    </>
  );
};

const YaInstalada = ({ t }) => (
  <>
    <Titulo>{t('installPage.installed.title')}</Titulo>
    <Link
      to="/start"
      className={`mt-6 block w-full px-5 py-3 text-center ${PRINCIPAL} ${AL_PULSAR_ENLACE}`}
    >
      {t('installPage.installed.enter')}
    </Link>
  </>
);

/**
 * El QR estático a comebackgolf.com/app: el normal, oscuro sobre claro, en los
 * dos temas (Agustín, 21 dic 2026). Invertido en el oscuro no lo lee cualquier
 * lector; el recuadro claro, con su zona tranquila, va dentro del SVG.
 */
const ParaOrdenador = ({ t }) => (
  <>
    <Titulo>{t('installPage.desktop.title')}</Titulo>
    <p className="mt-3 font-medium text-tinta-suave">
      {t('installPage.desktop.body')}
    </p>
    <div className="mt-6 flex justify-center">
      <img
        src="/images/instalar/qr-app.svg"
        alt={t('installPage.desktop.qrAlt')}
        width={222}
        height={222}
        className="size-[222px] rounded-lg"
      />
    </div>
    <h2 className="mt-8 text-lg font-extrabold text-tinta">
      {t('installPage.desktop.iphone')}
    </h2>
    <div className="mt-3 flex flex-col items-start gap-2">
      <InsigniaDeLaAppStore alto={48} />
      <p className="font-medium text-tinta">{t('installPage.ios.body')}</p>
    </div>
    <h2 className="mt-8 text-lg font-extrabold text-tinta">
      {t('installPage.desktop.android')}
    </h2>
    <PasosDeAndroid t={t} />
  </>
);

const SEGUN_EL_DISPOSITIVO = {
  ios: ParaIOS,
  android: ParaAndroid,
  instalada: YaInstalada,
  ordenador: ParaOrdenador,
};

/**
 * La página de instalar, `/app`: la dirección única del mensaje de WhatsApp y
 * del cartel con QR. Pública y sin sesión; decide según el dispositivo (iPhone,
 * App Store; Android, instalar la web; ordenador, el QR). Con el logo grande,
 * como `/c/`, sin la cabecera de la aplicación, y abajo entrar o crear cuenta.
 * Se puede indexar (sin `noindex`), y el aviso de instalar de abajo no sale en
 * ella: la página es ese aviso (`esPuertaDeEntrada`).
 *
 * @param {object} delArranque - Lo que usa del arranque, pasado por `App.jsx`
 *   para no sacarlo de él a ficheros propios: `avisoCapturado`, `alAviso` y
 *   `olvidaElAviso` (la captura del aviso de Chrome, `installPromptCapture`) y
 *   `enLaApp`, `esIOS` e `instalada` (`utils/standalone`)
 */
const InstallPage = ({ delArranque }) => {
  const { t } = useTranslation('landing');
  const [dispositivo, setDispositivo] = useState(() =>
    queSeOfrece(delArranque),
  );
  // Instalada desde aquí (Chrome lo avisa): «Ya la tienes instalada»
  const alInstalarse = useCallback(() => setDispositivo('instalada'), []);
  const Contenido = SEGUN_EL_DISPOSITIVO[dispositivo];
  const { user, loading: sinSaberLaSesion } = useAuth();
  const [tardaLaSesion, setTardaLaSesion] = useState(false);
  // Sabida ya la sesión, que pase el tope no cambia nada
  useEffect(() => {
    const espera = setTimeout(
      () => setTardaLaSesion(true),
      TOPE_DE_LA_SESION_MS,
    );
    return () => clearTimeout(espera);
  }, []);
  const seSabeLaSesion = !sinSaberLaSesion || tardaLaSesion;

  // Abajo: sin sesión, entrar o crear cuenta; con ella, «Entrar» al panel (como
  // «Ir a Comeback Golf» en `/c/`), salvo si ya está instalada, que arriba lo lleva
  let pie = null;
  if (user) {
    if (dispositivo !== 'instalada') {
      pie = (
        <Link
          to="/dashboard"
          className={`block w-full px-5 py-3 text-center ${SECUNDARIO} ${AL_PULSAR_ENLACE}`}
        >
          {t('installPage.installed.enter')}
        </Link>
      );
    }
  } else if (seSabeLaSesion) {
    pie = (
      <>
        <p className="font-medium text-tinta">
          {t('installPage.haveAccount')}{' '}
          <Link
            to="/login"
            className="font-bold text-tinta underline underline-offset-2"
          >
            {t('installPage.signIn')}
          </Link>
        </p>
        <Link
          to="/register"
          className={`mt-4 block w-full px-5 py-3 text-center ${SECUNDARIO} ${AL_PULSAR_ENLACE}`}
        >
          {t('installPage.signUp')}
        </Link>
      </>
    );
  }

  return (
    <div className="flex min-h-screen w-full flex-col bg-fondo text-tinta">
      {/* Arriba, el hueco de la barra de estado (en la app y en la web instalada) */}
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-[calc(2.5rem+env(safe-area-inset-top))] pb-8">
        <Wordmark
          forma="linea"
          title="Comeback Golf"
          className="mx-auto h-[76px] w-[300px] max-w-full"
        />
        <section className="mt-8">
          <Contenido
            t={t}
            delArranque={delArranque}
            alInstalarse={alInstalarse}
          />
        </section>
      </main>
      <footer className="mx-auto w-full max-w-xl px-4 pb-[calc(1.75rem+env(safe-area-inset-bottom))] text-center">
        {pie}
      </footer>
    </div>
  );
};

export default InstallPage;
