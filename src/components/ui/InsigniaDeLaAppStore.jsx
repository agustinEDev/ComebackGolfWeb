import { useTranslation } from 'react-i18next';
import {
  ENLACE_DE_LA_APP_STORE,
  insigniaDeLaAppStore,
} from '../../utils/tiendaDeApple';

// Qué tinta va sobre cada fondo. Con las dos, `index.css` esconde la que no
// toca (`solo-claro`, `solo-oscuro`), como el logo
const TINTAS_SEGUN_EL_FONDO = {
  // El de la página: oscuro en el tema oscuro
  pagina: [
    { tinta: 'negra', clase: 'solo-claro' },
    { tinta: 'blanca', clase: 'solo-oscuro' },
  ],
  // Uno que se invierte con el tema: el bloque final de la landing, verde
  // oscuro en el tema claro y arena en el oscuro
  invertido: [
    { tinta: 'negra', clase: 'solo-oscuro' },
    { tinta: 'blanca', clase: 'solo-claro' },
  ],
  // Uno oscuro en los dos temas: el aviso de abajo
  oscuro: [{ tinta: 'blanca', clase: '' }],
};

/**
 * La insignia oficial «Consíguelo en el App Store», tal cual la da Apple: sus
 * normas no dejan cambiarla. Negra sobre fondo claro y blanca sobre oscuro.
 * 40 px de alto por defecto, el mínimo que piden en pantalla (más con `alto`),
 * en `rem` para que crezca con la letra que elija el usuario, y con el tamaño
 * puesto para que la página no salte al cargarla. Se sirve desde nuestro dominio: la CSP solo
 * deja cargar imágenes propias. En diferido, para que no se descargue la que
 * está escondida. Las imágenes no se anuncian: lo dice el enlace, una vez.
 *
 * @param {'pagina'|'invertido'|'oscuro'} fondo - Sobre qué va
 * @param {number} alto - En píxeles: 40 (el mínimo de Apple) o más; el ancho
 *   sale de las proporciones de la insignia, 3 a 1
 */
const InsigniaDeLaAppStore = ({ fondo = 'pagina', alto = 40 }) => {
  const { t, i18n } = useTranslation('common');
  // Nunca por debajo del mínimo de Apple, ni con un valor que no sea un número
  const altura = Math.max(40, Number(alto) || 40);

  return (
    <a
      href={ENLACE_DE_LA_APP_STORE}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('appStore.badgeAlt')}
      className="inline-flex rounded-lg"
    >
      {/* Un fondo desconocido no puede tirar la página: el de la página */}
      {(TINTAS_SEGUN_EL_FONDO[fondo] ?? TINTAS_SEGUN_EL_FONDO.pagina).map(
        ({ tinta, clase }) => (
          <img
            key={tinta}
            src={insigniaDeLaAppStore(i18n.language, tinta)}
            alt=""
            width={altura * 3}
            height={altura}
            loading="lazy"
            style={{ height: `${altura / 16}rem` }}
            className={`w-auto ${clase}`.trim()}
          />
        ),
      )}
    </a>
  );
};

export default InsigniaDeLaAppStore;
