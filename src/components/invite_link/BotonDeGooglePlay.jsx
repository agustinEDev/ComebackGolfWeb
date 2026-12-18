import { useTranslation } from 'react-i18next';
import { AL_PULSAR_ENLACE, SECUNDARIO } from '../ui/clasesDeBoton';
import {
  URL_DE_GOOGLE_PLAY,
  enAndroidAhora,
  seOfreceGooglePlay,
} from '../../utils/tiendaDeGooglePlay';

// La de siempre, desde donde vive ahora (la usan sus tests)
export { URL_DE_GOOGLE_PLAY };

/**
 * «Google Play» arriba de la página de un enlace de invitación, en Android y
 * solo con la app publicada (R16): quien no la tiene la instala y vuelve a
 * pulsar el enlace. En iPhone lo hace el banner de la App Store.
 *
 * @param {{url?: string|null, enAndroid?: boolean}} props
 */
const BotonDeGooglePlay = ({
  url = URL_DE_GOOGLE_PLAY,
  enAndroid = enAndroidAhora(),
}) => {
  const { t } = useTranslation('invitations');
  if (!seOfreceGooglePlay(url, enAndroid)) return null;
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
