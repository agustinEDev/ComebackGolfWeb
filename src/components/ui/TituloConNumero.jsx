import NumeroDeLaSeccion from './NumeroDeLaSeccion';

/**
 * El título de una sección con su número, para ir dentro de una fila flex.
 *
 * El texto ocupa lo que sobra y se parte si no cabe; el número, en su
 * pastilla, va al borde derecho y centrado en altura. Dentro del texto, a 360
 * px se quedaba solo en la línea siguiente. Así lo decidió Agustín en la
 * ronda 2 de pruebas, igual en todas las secciones de la ficha.
 */
// Con la letra grande de Android una palabra sola («Jugadores») podía no
// caber y se metía bajo el número: se corta con guion, por sílabas, solo si
// hace falta (2 dic 2026)
const TituloConNumero = ({ texto, numero, claseDelTexto = '' }) => (
  <>
    <span
      className={`min-w-0 flex-1 break-words hyphens-auto ${claseDelTexto}`}
    >
      {texto}
    </span>
    <NumeroDeLaSeccion numero={numero} />
  </>
);

export default TituloConNumero;
