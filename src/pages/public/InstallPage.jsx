import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Wordmark } from '../../components/ui/BrandMark';
import InsigniaDeLaAppStore from '../../components/ui/InsigniaDeLaAppStore';
import InsigniaDeGooglePlay from '../../components/ui/InsigniaDeGooglePlay';
import {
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
 * instalar. En iPhone y iPad, la App Store, y en Android, Google Play (25 dic
 * 2026): también con la web ya añadida a la pantalla de inicio, como el aviso
 * de abajo, que la app de la tienda trae avisos y la web instalada no. El resto
 * es un ordenador: el QR para abrirla en el móvil.
 * @returns {'instalada'|'ios'|'android'|'ordenador'}
 */
const queSeOfrece = ({ enLaApp, esIOS }) => {
  if (enLaApp()) return 'instalada';
  if (esIOS()) return 'ios';
  if (esAndroid(navigator.userAgent, navigator.userAgentData?.platform)) {
    return 'android';
  }
  return 'ordenador';
};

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

const ParaAndroid = ({ t }) => (
  <>
    <Titulo>{t('installPage.android.title')}</Titulo>
    <div className="mt-6 flex justify-center">
      <InsigniaDeGooglePlay alto={56} />
    </div>
    <p className="mt-4 text-center font-semibold text-tinta">
      {t('installPage.ios.body')}
    </p>
  </>
);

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
    <div className="mt-3 flex flex-col items-start gap-2">
      <InsigniaDeGooglePlay alto={48} />
      <p className="font-medium text-tinta">{t('installPage.ios.body')}</p>
    </div>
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
 * App Store; Android, Google Play; ordenador, el QR). Con el logo grande,
 * como `/c/`, sin la cabecera de la aplicación, y abajo entrar o crear cuenta.
 * Se puede indexar (sin `noindex`), y el aviso de instalar de abajo no sale en
 * ella: la página es ese aviso (`esPuertaDeEntrada`).
 *
 * @param {object} delArranque - Lo que usa del arranque, pasado por `App.jsx`
 *   para no sacarlo de él a ficheros propios: `enLaApp` y `esIOS`
 *   (`utils/standalone`)
 */
const InstallPage = ({ delArranque }) => {
  const { t } = useTranslation('landing');
  const [dispositivo] = useState(() => queSeOfrece(delArranque));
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
          <Contenido t={t} />
        </section>
      </main>
      <footer className="mx-auto w-full max-w-xl px-4 pb-[calc(1.75rem+env(safe-area-inset-bottom))] text-center">
        {pie}
      </footer>
    </div>
  );
};

export default InstallPage;
