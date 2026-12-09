import { useTranslation } from 'react-i18next';
import {
  ENLACE_DE_LA_APP_STORE,
  insigniaDeLaAppStore,
} from '../../utils/tiendaDeApple';

/**
 * La insignia oficial «Consíguelo en el App Store», tal cual la da Apple: sus
 * normas no dejan cambiarla. 40 px de alto, el mínimo que piden en pantalla,
 * con el tamaño puesto para que la página no salte al cargarla. Se sirve desde
 * nuestro dominio: la CSP solo deja cargar imágenes propias.
 */
const InsigniaDeLaAppStore = () => {
  const { t, i18n } = useTranslation('common');

  return (
    <a
      href={ENLACE_DE_LA_APP_STORE}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex rounded-lg"
    >
      <img
        src={insigniaDeLaAppStore(i18n.language)}
        alt={t('appStore.badgeAlt')}
        width="120"
        height="40"
        className="h-10 w-auto"
      />
    </a>
  );
};

export default InsigniaDeLaAppStore;
