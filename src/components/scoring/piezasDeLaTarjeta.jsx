import { Team } from '../../domain/value_objects/Team';
import LeyendaDeLaTarjeta from './LeyendaDeLaTarjeta';
import { PuntoDeLaPareja } from './marcasDeLaTarjeta';

/**
 * Lo que comparten la tarjeta vertical y la tumbada: la cabecera, la casilla
 * del golpe con la marca de la pareja, y lo que va debajo (leyenda y pie).
 */

const CABECERA_DEL_EQUIPO = {
  [Team.A]: 'bg-team-a-suave/65 border-b-2 border-team-a',
  [Team.B]: 'bg-team-b-suave/65 border-b-2 border-team-b',
};

/**
 * La cabecera: con el color del equipo, con el fondo de realce si es la de
 * quien mira, o la de siempre. Translúcida al 65 %, como toda la tarjeta
 * (Agustín, 26 nov 2026).
 */
export const CabeceraDeLaTarjeta = ({ equipo, esMia, children }) => (
  <div
    data-testid="cabecera-de-la-tarjeta"
    className={`px-3 py-2 ${
      CABECERA_DEL_EQUIPO[equipo] ??
      (esMia
        ? 'bg-realce/65 border-b border-linea'
        : 'bg-tarjeta/65 border-b border-linea')
    }`}
  >
    {children}
  </div>
);

/**
 * La casilla del golpe. Si es la bola que cuenta para la pareja, lleva el
 * punto lima a su izquierda (variante B, 22 dic 2026) y lo dice también a
 * quien no lo ve. El punto va fuera del flujo: el golpe no se descentra.
 */
export const CasillaDelGolpe = ({ casilla, mejorBola, textoDeLaPareja }) =>
  mejorBola ? (
    <span className="relative inline-flex">
      <PuntoDeLaPareja className="absolute -left-2.5 top-1/2 -translate-y-1/2" />
      {casilla}
      <span className="sr-only">{textoDeLaPareja}</span>
    </span>
  ) : (
    casilla
  );

/** Debajo de los hoyos: la leyenda de lo que aparece y el pie de quien la usa. */
export const BajoLaTarjeta = ({ marcas, pie }) => (
  <>
    {marcas?.length > 0 && (
      <div className="border-t border-linea">
        <LeyendaDeLaTarjeta marcas={marcas} />
      </div>
    )}
    {pie && (
      <div
        data-testid="pie-de-la-tarjeta"
        className="border-t border-linea bg-fondo/65 px-3 py-2"
      >
        {pie}
      </div>
    )}
  </>
);
