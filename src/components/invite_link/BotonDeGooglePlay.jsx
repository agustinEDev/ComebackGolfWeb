import { useTranslation } from 'react-i18next';
import { AL_PULSAR_ENLACE, SECUNDARIO } from '../ui/clasesDeBoton';

/**
 * La ficha de la app en Google Play. Vacía hasta que la app esté publicada
 * (15 dic 2026: aún no): con ella vacía, el botón no sale. Al publicarla, su
 * dirección aquí y nada más.
 */
export const URL_DE_GOOGLE_PLAY = null;

const esAndroid = (
  agente = globalThis.navigator?.userAgent,
  plataforma = globalThis.navigator?.userAgentData?.platform,
) => /android/i.test(agente ?? '') || plataforma === 'Android';

/**
 * «Google Play» arriba de la página de un enlace de invitación, en Android y
 * solo con la app publicada (R16): quien no la tiene la instala y vuelve a
 * pulsar el enlace. En iPhone lo hace el banner de la App Store.
 *
 * @param {{url?: string|null, enAndroid?: boolean}} props
 */
const BotonDeGooglePlay = ({
  url = URL_DE_GOOGLE_PLAY,
  enAndroid = esAndroid(),
}) => {
  const { t } = useTranslation('invitations');
  if (!url || !enAndroid) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`block w-full px-5 py-3 text-center ${SECUNDARIO} ${AL_PULSAR_ENLACE}`}
    >
      {t('inviteLink.googlePlay')}
    </a>
  );
};

export default BotonDeGooglePlay;
