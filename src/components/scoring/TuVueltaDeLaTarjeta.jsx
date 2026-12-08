import { useMemo } from 'react';
import { vueltaDeLaTarjeta } from '../../domain/services/vueltaDeLaTarjeta';
import LineaDeTuVuelta from './LineaDeTuVuelta';

/**
 * «Tu vuelta» en la tarjeta propia de un torneo, la de la ronda que se ve
 * (Agustín, 8 dic 2026). Sin la línea del hándicap entero: la vista no trae
 * el índice ni la valoración de la barra para calcularla. Nada si quien mira
 * no juega, en la Ryder por parejas (fourball y foursomes) o sin hoyos propios.
 *
 * @param {{ scoringView: ?Object, scores?: Array<Object>, userId: ?string }} props
 */
const TuVueltaDeLaTarjeta = ({ scoringView, scores, userId }) => {
  const vuelta = useMemo(
    () => vueltaDeLaTarjeta({ scoringView, scores, userId }),
    [scoringView, scores, userId],
  );
  return (
    <LineaDeTuVuelta
      valor={vuelta?.toParLabel ?? null}
      testId="tu-vuelta-tarjeta"
      className="pb-2"
    />
  );
};

export default TuVueltaDeLaTarjeta;
