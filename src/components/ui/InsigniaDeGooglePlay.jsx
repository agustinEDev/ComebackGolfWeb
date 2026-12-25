import { useTranslation } from 'react-i18next';
import {
  URL_DE_GOOGLE_PLAY,
  insigniaDeGooglePlay,
} from '../../utils/tiendaDeGooglePlay';

// Ancho entre alto de la insignia de Google, ya sin su margen transparente
const PROPORCION = 3.36;

/**
 * La insignia oficial «Disponible en Google Play», tal cual la da Google: sus
 * normas no dejan cambiarla. Una sola, negra con su borde, para fondos claros y
 * oscuros. 40 px de alto por defecto, como la de la App Store, a cuyo lado va
 * (más con `alto`), en `rem` para que crezca con la letra que elija el usuario,
 * y con el tamaño puesto para que la página no salte al cargarla. Se sirve
 * desde nuestro dominio: la CSP solo deja cargar imágenes propias. La imagen no
 * se anuncia: lo dice el enlace, una vez.
 *
 * @param {number} alto - En píxeles: 40 o más; el ancho sale de las
 *   proporciones de la insignia
 * @param {string} enlace - La ficha; la de la app si no se dice
 */
const InsigniaDeGooglePlay = ({ alto = 40, enlace = URL_DE_GOOGLE_PLAY }) => {
  const { t, i18n } = useTranslation('common');
  // Nunca por debajo del mínimo, ni con un valor que no sea un número
  const altura = Math.max(40, Number(alto) || 40);

  return (
    <a
      href={enlace}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('googlePlay.badgeAlt')}
      className="inline-flex rounded-lg"
    >
      <img
        src={insigniaDeGooglePlay(i18n.language)}
        alt=""
        width={Math.round(altura * PROPORCION)}
        height={altura}
        loading="lazy"
        style={{ height: `${altura / 16}rem` }}
        className="w-auto"
      />
    </a>
  );
};

export default InsigniaDeGooglePlay;
