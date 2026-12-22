/**
 * Las marcas pequeñas de la tarjeta, las mismas en la casilla y en su leyenda:
 * los golpes recibidos o cedidos en un hoyo y la bola que cuenta para la
 * pareja.
 */

// Más de dos no caben bajo la figura, y más de dos golpes en un hoyo no se dan
export const MAX_PUNTOS_DE_GOLPES = 2;

// Lo que aún no ha validado el marcador, en la casilla y en la leyenda. Al
// 70 %: al 50 % no llegaba a 4,5:1 (2,95 en claro) y al sol no se leía
export const ATENUADO = 'opacity-70';

/**
 * Los golpes de hándicap de un hoyo: recibidos, un punto por golpe; cedidos
 * (hándicap plus), una raya. Por forma y no por color: en oscuro los dos
 * colores de antes casi coincidían, y un punto hueco de 6 px no se distingue
 * de uno relleno.
 *
 * @param {number} props.golpes - Con signo: negativo si los cede
 * @param {string} [props.titulo] - Lo que dice al pasar por encima
 */
export const PuntosDeGolpes = ({ golpes, titulo, testId = 'stroke-dots' }) => {
  const cuantos = Math.min(Math.abs(golpes ?? 0), MAX_PUNTOS_DE_GOLPES);
  if (cuantos === 0) return null;
  return (
    <span className="flex gap-0.5" data-testid={testId} title={titulo}>
      {Array.from({ length: cuantos }).map((_, i) => (
        <span
          key={i}
          className={`w-1.5 bg-tinta ${golpes > 0 ? 'h-1.5 rounded-full' : 'h-0.5 self-center'}`}
        />
      ))}
    </span>
  );
};

/**
 * La bola que cuenta para la pareja en el hoyo (mejor bola): un punto lima con
 * su borde de tinta, a la izquierda del golpe (Agustín, 22 dic 2026, variante
 * B). Antes era un fondo de fila entera, que se leía como «no validado», y una
 * raya debajo del golpe parecía la sombra del círculo o del cuadrado.
 */
export const PuntoDeLaPareja = ({ className = '' }) => (
  <span
    aria-hidden="true"
    data-testid="punto-de-la-pareja"
    className={`inline-block h-2 w-2 rounded-full border border-tinta bg-lime ${className}`}
  />
);
