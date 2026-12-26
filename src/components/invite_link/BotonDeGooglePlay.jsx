import InsigniaDeGooglePlay from '../ui/InsigniaDeGooglePlay';
import { esLaAppDeLasTiendas } from '../../utils/standalone';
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
 * oficial de Google, centrada, como la de la App Store en el iPhone. Dentro de
 * la app de la tienda, nada: ya la tiene (un enlace que Android abre en ella).
 *
 * @param {{url?: string|null, enAndroid?: boolean, enLaApp?: boolean}} props
 */
const BotonDeGooglePlay = ({
  url = URL_DE_GOOGLE_PLAY,
  enAndroid = enAndroidAhora(),
  enLaApp = esLaAppDeLasTiendas(),
}) => {
  if (enLaApp || !seOfreceGooglePlay(url, enAndroid)) return null;
  return (
    <div className="flex justify-center">
      <InsigniaDeGooglePlay alto={52} enlace={url} />
    </div>
  );
};

export default BotonDeGooglePlay;
