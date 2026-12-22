import TarjetaHorizontal from './TarjetaHorizontal';
import TarjetaVertical from './TarjetaVertical';

/**
 * La tarjeta de un jugador, la misma en toda la aplicación (Agustín, 22 dic
 * 2026: «la tarjeta que se haga con tres componentes diferentes no tiene
 * sentido»). Solo dibuja: cabecera, hoyo a hoyo, sumas, la leyenda de lo que
 * aparece en ella y el pie que le ponga quien la usa.
 *
 * En el móvil va de arriba abajo; en tablet y ordenador, tumbada. Las dos
 * reciben lo mismo, así que quien la usa arma los datos una vez.
 *
 * La usan la partida rápida (`QuickMatchScorecardTable`) y la partida de un
 * torneo Stableford o Medal (`TarjetasDeLaPartida`). El partido de la Ryder
 * (`ScorecardTable`) pinta la vertical en el móvil; su tabla de ordenador, con
 * los cuatro jugadores juntos, pasará aquí después.
 *
 * @param {boolean} props.vertical - En el móvil (`useEsMovil`)
 * @see TarjetaVertical para el resto de las propiedades
 */
const Tarjeta = ({ vertical, ...props }) =>
  vertical ? <TarjetaVertical {...props} /> : <TarjetaHorizontal {...props} />;

export default Tarjeta;
