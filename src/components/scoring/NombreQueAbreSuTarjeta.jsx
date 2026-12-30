import { Link } from 'react-router';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { rutaDeSuTarjeta } from '../../utils/rutasDeUnAmigo';

const CLASE =
  // El anillo de foco del proyecto, hacia dentro: el contenedor recorta lo que
  // sobresale (WCAG 2.4.7; revisor)
  // Con aire a los lados: el anillo no se pega a la inicial (Agustín, 30 dic 2026)
  '-mx-1.5 -my-2.5 flex min-h-11 w-[calc(100%+0.75rem)] items-center gap-1 rounded-md px-1.5 py-2.5 text-left focus-visible:-outline-offset-2';

/**
 * El nombre de un jugador en la clasificación, que abre su tarjeta (29 dic
 * 2026). Con una sola tarjeta, un enlace a su partida; con varias jornadas, un
 * botón que despliega la lista para elegir. Sin nada que abrir, el nombre sin
 * más: `Clasificacion` ni lo monta.
 *
 * @param {Object} props
 * @param {Object} props.fila - Con `name`, `userId` y `playedCards`
 * @param {string} props.competitionId
 * @param {boolean} props.eligiendo - Si su lista de jornadas está abierta
 * @param {() => void} props.onElegir - Abre o cierra la lista
 * @param {string} props.listaId - El id de la lista que controla
 * @param {() => void} [props.alAbrir] - Justo antes de irse a su tarjeta
 */
const NombreQueAbreSuTarjeta = ({
  fila,
  competitionId,
  eligiendo,
  onElegir,
  listaId,
  alAbrir,
}) => {
  const { t } = useTranslation('scoring');
  const etiqueta = t('partida.openCardOf', { nombre: fila.name });
  if (fila.playedCards.length === 1) {
    return (
      <Link
        to={rutaDeSuTarjeta(
          competitionId,
          fila.playedCards[0].groupId,
          fila.userId,
        )}
        onClick={alAbrir}
        aria-label={etiqueta}
        data-testid={`abrir-tarjeta-${fila.userId}`}
        className={CLASE}
      >
        <span className="min-w-0 break-words">{fila.name}</span>
        <ChevronRight
          className="h-3.5 w-3.5 shrink-0 text-tinta-suave"
          aria-hidden="true"
        />
      </Link>
    );
  }
  const Flecha = eligiendo ? ChevronDown : ChevronRight;
  return (
    <button
      type="button"
      onClick={onElegir}
      aria-label={etiqueta}
      aria-expanded={eligiendo}
      // Con la lista cerrada no hay nada que controlar (revisor)
      aria-controls={eligiendo ? listaId : undefined}
      data-testid={`elegir-tarjeta-${fila.userId}`}
      className={`${CLASE} font-[inherit]`}
    >
      <span className="min-w-0 break-words">{fila.name}</span>
      <Flecha
        className="h-3.5 w-3.5 shrink-0 text-tinta-suave"
        aria-hidden="true"
      />
    </button>
  );
};

export default NombreQueAbreSuTarjeta;
