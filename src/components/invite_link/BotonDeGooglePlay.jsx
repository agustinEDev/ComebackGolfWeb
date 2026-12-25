import InsigniaDeGooglePlay from '../ui/InsigniaDeGooglePlay';
import {
  URL_DE_GOOGLE_PLAY,
  enAndroidAhora,
  seOfreceGooglePlay,
} from '../../utils/tiendaDeGooglePlay';

// La de siempre, desde donde vive ahora (la usan sus tests)
export { URL_DE_GOOGLE_PLAY };

/**
 * Google Play en la página de un enlace (`/c/`, `/i/`), solo en Android (R16):
 * quien no tiene la app la instala y vuelve a pulsar el enlace. Con la insignia
 * oficial de Google, centrada, como la de la App Store en el iPhone.
 *
 * @param {{url?: string|null, enAndroid?: boolean}} props
 */
const BotonDeGooglePlay = ({
  url = URL_DE_GOOGLE_PLAY,
  enAndroid = enAndroidAhora(),
}) => {
  if (!seOfreceGooglePlay(url, enAndroid)) return null;
  return (
    <div className="flex justify-center">
      <InsigniaDeGooglePlay alto={52} enlace={url} />
    </div>
  );
};

export default BotonDeGooglePlay;
