import { useState } from 'react';
import { esLaAppDeAndroid } from '../../utils/standalone';

const FRANJA = 'franja-del-sistema pointer-events-none fixed inset-x-0 z-[25]';

/**
 * Dos franjas fijas con el fondo de la página bajo las barras del sistema, en
 * la app de Android (2 dic 2026): va de borde a borde, la barra de estado y la
 * de navegación son transparentes, y al desplazarse el texto de la página se
 * leía a través de ellas. Miden lo que mide cada barra
 * (`env(safe-area-inset-*)`): sin barra, nada.
 *
 * El color, uno para cada una (`--franja-arriba`, `--franja-abajo`, en
 * `index.css`): el fondo del tema, o el de la página si lo cambia —se marca con
 * `data-fondo-de-la-pagina`—. Lo que pinta su propia zona segura y se mueve con
 * la página (el pie, el aviso de Términos) pone encima SOLO esa banda, con
 * `data-zona-segura-arriba` / `data-zona-segura-abajo`. Por
 * encima del contenido (los `z-10` y `z-20` de dentro de las páginas) y por
 * debajo de lo que ya pinta su propia zona segura: la barra de entregar la
 * tarjeta (30), la navegación inferior (40), los diálogos y el aviso sin
 * conexión (50), la barra de carga (100) y los avisos emergentes. Por eso no
 * hay banda doble: lo que pinta su zona queda encima.
 * En cualquier ancho: una tableta Android también tiene sus barras.
 */
const FranjasDelSistema = () => {
  // Se mira al montar: la marca del userAgent no cambia en una visita
  const [enAndroid] = useState(esLaAppDeAndroid);
  if (!enAndroid) return null;

  return (
    <>
      <div
        aria-hidden="true"
        data-testid="franja-de-arriba"
        data-franja="arriba"
        className={`${FRANJA} top-0 h-[env(safe-area-inset-top)]`}
      />
      <div
        aria-hidden="true"
        data-testid="franja-de-abajo"
        data-franja="abajo"
        className={`${FRANJA} bottom-0 h-[env(safe-area-inset-bottom)]`}
      />
    </>
  );
};

export default FranjasDelSistema;
