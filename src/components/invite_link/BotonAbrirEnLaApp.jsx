import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AL_PULSAR_ENLACE, SECUNDARIO } from '../ui/clasesDeBoton';
import {
  enlaceParaAbrirEnLaApp,
  laAppEstaInstalada,
} from '../../utils/abrirEnLaApp';
import { esDispositivoIOS, esLaAppDeLasTiendas } from '../../utils/standalone';
import { enAndroidAhora } from '../../utils/tiendaDeGooglePlay';

/**
 * «Abrir en la app» en la página de lo compartido (`/c/`) o de una invitación
 * (`/i/`), fuera de la app (app 1.3; `utils/abrirEnLaApp`).
 *
 * - En el iPhone, siempre: con la app, iOS la abre en esta página; sin ella, el
 *   host del enlace manda a la App Store.
 * - En Android, solo si Chrome confirma que la app está instalada: sin ella no
 *   hay nada que abrir (aún no está en Google Play).
 * - En el ordenador y dentro de la app, nada.
 *
 * @param {{tipo: 'c'|'i', token: string, className?: string, enLaApp?: boolean, enIOS?: boolean, enAndroid?: boolean, nav?: Navigator}} props
 */
const BotonAbrirEnLaApp = ({
  tipo,
  token,
  className = '',
  enLaApp = esLaAppDeLasTiendas(),
  enIOS = esDispositivoIOS(),
  enAndroid = enAndroidAhora(),
  nav = globalThis.navigator,
}) => {
  const { t } = useTranslation('invitations');
  const preguntaAChrome = !enLaApp && !enIOS && enAndroid;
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
  if (!enLaApp && enIOS) plataforma = 'ios';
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
