import { useTranslation } from 'react-i18next';
import { Figura, figuraDelGolpe } from './figuraDelGolpe';

// El lado de la figura: en la tarjeta y, más pequeña, en su leyenda
const LADO = { normal: 28, pequena: 20 };
const CAJA = { normal: 'w-7 h-7', pequena: 'w-5 h-5' };
const LETRA = { normal: 'text-xs', pequena: 'text-[10px]' };

/**
 * La figura del hoyo: el golpe anotado con su forma, o un hueco.
 *
 * Un solo código en toda la aplicación, el mismo de las imágenes que se
 * comparten por WhatsApp (Agustín, 22 dic 2026: cuatro colores —rojo, dorado,
 * azul y morado— que nadie explicaba eran «demasiadas cosas»):
 *
 *   eagle o mejor   doble círculo, relleno lima
 *   birdie          círculo, relleno lima
 *   par             el número solo
 *   bogey           cuadrado
 *   doble o peor    doble cuadrado
 *
 * El trazo va en la tinta del tema; el lima es el mismo en claro y en oscuro,
 * y el número de dentro, en Deep Forest fijo, como el botón principal.
 *
 * `pickedUp` es la RAYA —el jugador recogió la bola— y NO es lo mismo que un
 * hoyo sin anotar, aunque los dos lleguen aquí sin número. Se dibujan distinto
 * a propósito: con el mismo guion gris para ambos, quien mira la tarjeta no
 * sabe si a ese hoyo le falta el golpe o si ya está cerrado, que es justo lo
 * que hay que poder distinguir para dar la partida por terminada.
 *
 * @param {'normal' | 'pequena'} [props.tamano] - `pequena`, en la leyenda
 */
const GolfFigure = ({ score, par, pickedUp = false, tamano = 'normal' }) => {
  const { t } = useTranslation('scoring');
  const caja = CAJA[tamano];
  const letra = LETRA[tamano];

  if (pickedUp) {
    return (
      <span
        data-testid="golf-figure"
        data-picked-up="true"
        title={t('input.pickedUpLabel')}
        className={`inline-flex items-center justify-center ${caja} text-base font-bold text-tinta-suave`}
      >
        {/* El trazo es decorativo: no dice nada leído en voz alta, y el `title`
            no llega a quien navega con teclado ni se anuncia igual en todos los
            lectores. El texto va aparte, solo para ellos. */}
        <span aria-hidden="true">—</span>
        <span className="sr-only">{t('input.pickedUpLabel')}</span>
      </span>
    );
  }

  // Hoyo sin anotar: la casilla se queda VACÍA. Un guion aquí se confundía con
  // la raya —dos trazos horizontales que solo cambiaban de gris y de largo— y
  // en el móvil no había forma de saber, de un vistazo, si al hoyo le faltaba
  // el golpe o si ya estaba cerrado. El hueco conserva su tamaño para no
  // descuadrar la fila, y se anuncia para quien no lo ve.
  if (score === null || score === undefined) {
    return (
      <span data-testid="golf-figure" className={`inline-flex ${caja}`}>
        <span className="sr-only">{t('input.notEntered')}</span>
      </span>
    );
  }

  const figura = figuraDelGolpe(score, par);

  // Hay golpes pero no se sabe el par de ese hoyo: se enseña el número tal
  // cual. Antes se escondía tras un guion, y perder el golpe anotado es peor
  // que quedarse sin figura — además de ser el último guion que podía pasar
  // por una raya. El par va igual: el número solo.
  if (figura === null || figura === Figura.PAR) {
    return (
      <span
        data-testid="golf-figure"
        data-figura={figura ?? undefined}
        title={figura ? t('figures.par') : undefined}
        className={`inline-flex items-center justify-center ${caja} ${letra} font-bold text-tinta`}
      >
        {score}
      </span>
    );
  }

  const lado = LADO[tamano];
  const bajoPar = figura === Figura.EAGLE || figura === Figura.BIRDIE;
  const trazo = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 };

  return (
    <span
      data-testid="golf-figure"
      data-figura={figura}
      title={t(`figures.${figura}`)}
      className="inline-flex items-center justify-center text-tinta"
    >
      <svg width={lado} height={lado} viewBox="0 0 28 28">
        {figura === Figura.EAGLE && (
          <>
            <circle cx="14" cy="14" r="13" {...trazo} />
            <circle cx="14" cy="14" r="9.5" {...trazo} className="fill-lime" />
          </>
        )}
        {figura === Figura.BIRDIE && (
          <circle cx="14" cy="14" r="12" {...trazo} className="fill-lime" />
        )}
        {figura === Figura.BOGEY && (
          <rect x="2" y="2" width="24" height="24" rx="3" {...trazo} />
        )}
        {figura === Figura.DOBLE_BOGEY && (
          <>
            <rect x="1" y="1" width="26" height="26" rx="4" {...trazo} />
            <rect x="4.5" y="4.5" width="19" height="19" rx="2" {...trazo} />
          </>
        )}
        <text
          x="14"
          y="18"
          textAnchor="middle"
          // Sobre el lima, Deep Forest en los dos temas; fuera, la tinta
          className={`text-xs font-bold ${bajoPar ? 'fill-forest' : 'fill-current'}`}
        >
          {score}
        </text>
      </svg>
    </span>
  );
};

export default GolfFigure;
