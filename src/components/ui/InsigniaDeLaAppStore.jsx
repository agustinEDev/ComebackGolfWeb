import { useTranslation } from 'react-i18next';
import {
  ENLACE_DE_LA_APP_STORE,
  insigniaDeLaAppStore,
} from '../../utils/tiendaDeApple';

// Las dos tintas a la vez, como el logo: `index.css` esconde la que no toca
// (`solo-claro`, `solo-oscuro`). Las imágenes no se anuncian: lo dice el enlace
const TINTAS = [
  { tinta: 'negra', clase: 'solo-claro' },
  { tinta: 'blanca', clase: 'solo-oscuro' },
];

/**
 * La insignia oficial «Consíguelo en el App Store», tal cual la da Apple: sus
 * normas no dejan cambiarla. Negra en el tema claro y blanca en el oscuro. 40 px
 * de alto, el mínimo que piden en pantalla, con el tamaño puesto para que la
 * página no salte al cargarla. Se sirve desde nuestro dominio: la CSP solo deja
 * cargar imágenes propias.
 */
const InsigniaDeLaAppStore = () => {
  const { t, i18n } = useTranslation('common');

  return (
    <a
      href={ENLACE_DE_LA_APP_STORE}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('appStore.badgeAlt')}
      className="inline-flex rounded-lg"
    >
      {TINTAS.map(({ tinta, clase }) => (
        <img
          key={tinta}
          src={insigniaDeLaAppStore(i18n.language, tinta)}
          alt=""
          width="120"
          height="40"
          className={`h-10 w-auto ${clase}`}
        />
      ))}
    </a>
  );
};

export default InsigniaDeLaAppStore;
