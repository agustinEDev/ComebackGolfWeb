import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AL_PULSAR_ENLACE, SECUNDARIO } from './clasesDeBoton';
import {
  enlaceParaAbrirEnLaApp,
  laAppEstaInstalada,
} from '../../utils/abrirEnLaApp';
import { ABRIR_EN_LA_APP } from '../../utils/appDeLasTiendas';
import { detectStandalone, esDispositivoIOS } from '../../utils/standalone';
import { enAndroidAhora } from '../../utils/tiendaDeGooglePlay';

/**
 * «Abrir en la app» en la página de lo compartido (`/c/`) o de una invitación
 * (`/i/`), en el navegador (ADR-021; `utils/abrirEnLaApp`).
 *
 * - Cada plataforma, solo con su interruptor encendido (`ABRIR_EN_LA_APP`: el
 *   iPhone sí; Android, cuando la app esté en Google Play).
 * - En el iPhone, siempre: con la app, iOS la abre en esta página; sin ella, el
 *   host del enlace manda a la App Store.
 * - En Android, solo si Chrome confirma que la app está instalada.
 * - Dentro de la app, en la web instalada (`detectStandalone`: también la del
 *   iPhone añadida a la pantalla de inicio) y en el ordenador, nada.
 *
 * @param {{tipo: 'c'|'i', token: string, className?: string, interruptor?: {ios: boolean, android: boolean}, enLaApp?: boolean, enIOS?: boolean, enAndroid?: boolean, nav?: Navigator}} props
 */
const BotonAbrirEnLaApp = ({
  tipo,
  token,
  className = '',
  interruptor = ABRIR_EN_LA_APP,
  enLaApp = detectStandalone(),
  enIOS = esDispositivoIOS(),
  enAndroid = enAndroidAhora(),
  nav = globalThis.navigator,
}) => {
  const { t } = useTranslation('invitations');
  const enElIPhone = interruptor.ios && !enLaApp && enIOS;
  const preguntaAChrome =
    interruptor.android && !enLaApp && !enIOS && enAndroid;
  const [instalada, setInstalada] = useState(false);
  useEffect(() => {
    if (!preguntaAChrome) return undefined;
    let vigente = true;
    laAppEstaInstalada(nav).then((si) => {
      if (vigente) setInstalada(si);
    });
    return () => {
      vigente = false;
    };
  }, [preguntaAChrome, nav]);

  let plataforma = null;
  if (enElIPhone) plataforma = 'ios';
  else if (preguntaAChrome && instalada) plataforma = 'android';
  const enlace = enlaceParaAbrirEnLaApp(tipo, token, plataforma);
  if (!enlace) return null;
  return (
    <a
      href={enlace}
      rel="noreferrer"
      data-testid="abrir-en-la-app"
      className={`block w-full px-5 py-3 text-center ${SECUNDARIO} ${AL_PULSAR_ENLACE} ${className}`.trim()}
    >
      {t('inviteLink.openInApp')}
    </a>
  );
};

export default BotonAbrirEnLaApp;
