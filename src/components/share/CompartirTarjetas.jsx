import { useTranslation } from 'react-i18next';
import BotonDeCompartir from './BotonDeCompartir';

/**
 * «Compartir» la tarjeta de cada jugador de una tabla con todos (la del partido de
 * la Ryder, ADR-069): un botón por jugador con algo que compartir, con su nombre.
 * Sin ninguno, nada.
 *
 * @param {Object} props
 * @param {string} props.scope - De qué es la tarjeta (RYDER_MATCH)
 * @param {string} props.targetId
 * @param {Array<{id: string, nombre: string}>} props.jugadores
 */
const CompartirTarjetas = ({ scope, targetId, jugadores }) => {
  const { t } = useTranslation('common');
  if (!targetId || jugadores.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2" data-testid="compartir-tarjetas">
      {jugadores.map(({ id, nombre }) => (
        <BotonDeCompartir
          key={id}
          kind="SCORECARD"
          scope={scope}
          targetId={targetId}
          subjectId={id}
          que="SCORECARD"
          texto={nombre}
          etiqueta={t('share.cardOf', { name: nombre })}
        />
      ))}
    </div>
  );
};

export default CompartirTarjetas;
