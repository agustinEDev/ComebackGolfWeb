import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Team } from '../../domain/value_objects/Team';

// La elegida, en el color macizo de su equipo: con un tinte suave no se
// distinguía de las demás, que van en arena (revisión, 25 nov 2026)
const COLOR_DEL_NOMBRE = {
  [Team.A]: 'border-l-team-a aria-selected:bg-team-a aria-selected:text-fondo',
  [Team.B]: 'border-l-team-b aria-selected:bg-team-b aria-selected:text-fondo',
};

const sinMovimiento = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Tarjetas que se pasan deslizando, una por participante (FE #739).
 *
 * En el móvil la tarjeta horizontal no cabía y se desplazaba de lado dentro de
 * su caja. Aquí lo que se desliza es la tarjeta ENTERA, que encaja en su sitio
 * (`scroll-snap`): la página no se mueve de lado. Arriba, los nombres para
 * saltar a una; abajo, un punto por tarjeta que dice en cuál estás.
 *
 * El deslizamiento lo hace el navegador; aquí solo se lee a qué tarjeta se ha
 * llegado para marcarla, y se mueve el carril cuando se toca un nombre.
 *
 * @param {Array<{clave: string, nombre: string, equipo?: 'A'|'B', contenido: ReactNode}>} tarjetas
 * @param {string} [inicial] - La clave de la tarjeta con la que arranca
 */
const CarruselDeTarjetas = ({ tarjetas, inicial }) => {
  const carril = useRef(null);
  // Los ids de los nombres, para que cada tarjeta se nombre con el suyo (FE #658)
  const base = useId();
  const idDelNombre = (clave) => `${base}-nombre-${clave}`;
  // Dónde arranca, fijado al montar: ni el sondeo (tarjetas nuevas) ni otra
  // `inicial` lo cambian, porque después manda quien desliza
  const [desde] = useState(() =>
    Math.max(
      0,
      tarjetas.findIndex((t) => t.clave === inicial),
    ),
  );
  const [actual, setActual] = useState(desde);

  // Arranca en la suya sin que se vea el viaje desde la primera. `desde` no
  // cambia nunca: corre solo al montar
  useLayoutEffect(() => {
    const el = carril.current;
    if (el && desde > 0) el.scrollLeft = desde * el.clientWidth;
  }, [desde]);

  const ir = (indice) => {
    const destino = Math.min(Math.max(indice, 0), tarjetas.length - 1);
    setActual(destino);
    const el = carril.current;
    el?.scrollTo?.({
      left: destino * el.clientWidth,
      behavior: sinMovimiento() ? 'auto' : 'smooth',
    });
  };

  const alDeslizar = () => {
    const el = carril.current;
    if (!el?.clientWidth) return;
    const llegada = Math.round(el.scrollLeft / el.clientWidth);
    if (llegada !== actual) setActual(llegada);
  };

  const alTeclear = (e) => {
    // Las de un diálogo abierto dentro de una tarjeta (la hoja de compartir) son
    // suyas, y las de un desplegable o un campo (el corrector del organizador)
    // Tampoco las de un botón o un enlace de dentro (los formularios del
    // perfil, 23 dic 2026): pasaría de tarjeta con el foco en la que ya no se ve
    if (
      e.target?.closest?.('[role="dialog"], select, input, textarea, button, a')
    )
      return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      ir(actual + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      ir(actual - 1);
    }
  };

  const varias = tarjetas.length > 1;

  return (
    <div data-testid="carrusel-de-tarjetas" className="space-y-2">
      {varias && (
        <div role="tablist" className="flex flex-wrap gap-1.5">
          {tarjetas.map((tarjeta, i) => (
            <button
              key={tarjeta.clave}
              type="button"
              role="tab"
              id={idDelNombre(tarjeta.clave)}
              aria-selected={i === actual}
              aria-controls={`tarjeta-${tarjeta.clave}`}
              onClick={() => ir(i)}
              className={`rounded-full border border-contorno bg-tarjeta px-3 py-1 text-xs font-semibold text-tinta-suave ${
                tarjeta.equipo
                  ? `border-l-4 ${COLOR_DEL_NOMBRE[tarjeta.equipo]}`
                  : // Lo elegido, con la variante del propio atributo
                    'aria-selected:border-forest aria-selected:bg-lime aria-selected:text-forest'
              } focus:outline-none focus-visible:ring-2 focus-visible:ring-tinta`}
            >
              {tarjeta.nombre}
            </button>
          ))}
        </div>
      )}

      {/* `relative`: lo absoluto de dentro (los textos para lectores de pantalla
          de una figura) se recorta con su antepasado posicionado. Sin él, los de
          la segunda tarjeta escapaban y el móvil alejaba la vista a 522 px */}
      <div
        ref={carril}
        data-testid="carril-de-tarjetas"
        tabIndex={varias ? 0 : undefined}
        onScroll={alDeslizar}
        onKeyDown={varias ? alTeclear : undefined}
        className="relative flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-tinta rounded-xl"
      >
        {tarjetas.map((tarjeta, i) => (
          <div
            key={tarjeta.clave}
            id={`tarjeta-${tarjeta.clave}`}
            role="tabpanel"
            // La que no se ve no recibe el foco ni la leen los lectores: con
            // formularios dentro, el tabulador recorría los de todas
            inert={i !== actual}
            // Sin nombres arriba (una sola tarjeta), se nombra a sí misma
            aria-labelledby={varias ? idDelNombre(tarjeta.clave) : undefined}
            aria-label={varias ? undefined : tarjeta.nombre}
            className="w-full flex-none snap-center"
          >
            {tarjeta.contenido}
          </div>
        ))}
      </div>

      {varias && (
        <div className="flex justify-center gap-1.5" aria-hidden="true">
          {tarjetas.map((tarjeta, i) => (
            <span
              key={tarjeta.clave}
              data-testid={`punto-${tarjeta.clave}`}
              data-activo={String(i === actual)}
              className={`h-1.5 rounded-full transition-all motion-reduce:transition-none ${
                i === actual ? 'w-4 bg-contraste' : 'w-1.5 bg-borde'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default CarruselDeTarjetas;
