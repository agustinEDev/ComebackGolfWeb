import { AL_PASAR, ELEGIDO } from './clasesDeComportamiento';

/**
 * Los filtros de una lista (Activos / Próximos / Finalizados): el único sitio
 * donde la marca usa cápsulas. El elegido va en lima, como todo lo elegido; los
 * demás, con contorno fino.
 *
 * La letra es pequeña (11 px, en rem para que crezca con la del móvil) y el
 * margen poco: con la letra de Android al 145 %, las tres caben a partes iguales
 * en un móvil de 360 px. Con 14 px se pisaban (2 dic 2026). Solo en el móvil:
 * desde `sm` hay sitio y vuelven los 14 px de siempre (revisión de la PR #121).
 *
 * Y si aun así no caben (la Montserrat de entonces era más ancha que en las
 * pruebas: «Finalizados» se salía de su cápsula en Chrome), la última baja a
 * una segunda fila en vez de desbordar: cada una parte de cero y crece a partes
 * iguales (`flex-1`), pero nunca más estrecha que su texto (`min-w-fit`), y el
 * grupo envuelve. Mientras caben, todo sigue igual: tres tercios en una fila.
 *
 * Son botones con `aria-pressed`, no pestañas: filtran la misma lista, no
 * cambian de panel.
 *
 * @param {{ valor: string, texto: string }[]} opciones
 * @param {string} valor - el elegido
 * @param {(valor: string) => void} alCambiar
 * @param {string} nombre - nombre accesible del grupo
 */
const FiltrosDeLista = ({
  opciones,
  valor,
  alCambiar,
  nombre,
  className = '',
}) => (
  <div
    role="group"
    aria-label={nombre}
    className={`flex flex-wrap gap-2 ${className}`}
  >
    {opciones.map((opcion) => {
      const elegido = opcion.valor === valor;
      return (
        <button
          key={opcion.valor}
          type="button"
          aria-pressed={elegido}
          onClick={() => alCambiar(opcion.valor)}
          className={`min-h-[44px] min-w-fit flex-1 whitespace-nowrap rounded-full px-1 text-[0.6875rem] font-semibold tracking-tight transition-colors sm:px-2 sm:text-sm sm:tracking-normal ${
            elegido ? ELEGIDO : `border border-borde text-tinta ${AL_PASAR}`
          }`}
        >
          {opcion.texto}
        </button>
      );
    })}
  </div>
);

export default FiltrosDeLista;
