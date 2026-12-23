import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Team } from '../../domain/value_objects/Team';

// La elegida, en el color macizo de su equipo: con un tinte suave no se
// distinguía de las demás, que van en arena (revisión, 25 nov 2026)
const COLOR_DEL_NOMBRE = {
  [Team.A]: 'border-l-team-a aria-selected:bg-team-a aria-selected:text-fondo',
  [Team.B]: 'border-l-team-b aria-selected:bg-team-b aria-selected:text-fondo',
};

// Lo que separa un nombre del siguiente (`gap-1.5`)
const SEPARACION_PX = 6;

// Cuánto puede faltar para dar por hecha una llegada (el encaje no cae siempre
// en el píxel exacto), en anchos de tarjeta
const HOLGURA = 0.02;

// El ancho de verdad, con sus décimas: `offsetWidth` redondea, y 328,4 px
// contra 328 daba «cabe» con el último nombre ya partido abajo
const ancho = (nodo) => nodo.getBoundingClientRect().width;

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
 * @param {boolean} [pestanasRepartidas] - Si los nombres no caben en una fila,
 *   van en dos con la mitad en cada una (4 → 2 y 2), en vez de dejar uno suelto
 *   abajo. Para los bloques del perfil (Agustín, 23 dic 2026)
 * @param {boolean} [altoDeLaVisible] - El carril mide lo que la tarjeta que se
 *   ve, no lo que la más alta: bajo un bloque corto del perfil quedaba un hueco
 */
const CarruselDeTarjetas = ({
  tarjetas,
  inicial,
  pestanasRepartidas = false,
  altoDeLaVisible = false,
}) => {
  const carril = useRef(null);
  const cajaDeNombres = useRef(null);
  const regla = useRef(null);
  const [enDosFilas, setEnDosFilas] = useState(false);
  const [alto, setAlto] = useState(null);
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
  // Las tarjetas cuyo alto cuenta: la que se ve y, mientras se pasa de una a
  // otra, también la que entra. En texto («0» o «0,1»): igual texto, sin repintar
  const [aLaVista, setALaVista] = useState(() => String(desde));
  // A cuál se va cuando el viaje lo lanza un nombre o una flecha
  const viaje = useRef(null);

  // Arranca en la suya sin que se vea el viaje desde la primera. `desde` no
  // cambia nunca: corre solo al montar
  useLayoutEffect(() => {
    const el = carril.current;
    if (el && desde > 0) el.scrollLeft = desde * el.clientWidth;
  }, [desde]);

  // ¿Caben los nombres en una fila? Se mide una copia invisible de la fila
  // entera contra el ancho disponible, y otra vez si cambia cualquiera de los
  // dos (girar el móvil, la letra que termina de cargar)
  const cuantas = tarjetas.length;
  useLayoutEffect(() => {
    if (!pestanasRepartidas || typeof globalThis.ResizeObserver === 'undefined')
      return undefined;
    const caja = cajaDeNombres.current;
    const fila = regla.current;
    if (!caja || !fila) return undefined;
    const mide = () => {
      const hueco = ancho(caja);
      // En dos filas cada columna mide lo que su nombre más ancho. Si ni así
      // caben (letra grande del sistema, nombres largos), se parten como
      // siempre: una rejilla no se parte sola y se saldría de la pantalla
      const anchos = [...fila.children].map(ancho);
      const columnas = Math.ceil(anchos.length / 2);
      const enDos = anchos
        .slice(0, columnas)
        .reduce(
          (suma, ancho, i) => suma + Math.max(ancho, anchos[i + columnas] ?? 0),
          SEPARACION_PX * (columnas - 1),
        );
      setEnDosFilas(ancho(fila) > hueco && enDos <= hueco);
    };
    mide();
    const ojo = new globalThis.ResizeObserver(mide);
    ojo.observe(caja);
    ojo.observe(fila);
    return () => ojo.disconnect();
  }, [pestanasRepartidas, cuantas]);

  // El alto de lo que se ve, y otra vez si cambia (un desplegable que se abre).
  // Mientras se pasa de una a otra manda la más alta de las dos: la que entra
  // no se ve cortada y lo de debajo no salta a mitad del gesto
  useLayoutEffect(() => {
    if (!altoDeLaVisible || typeof globalThis.ResizeObserver === 'undefined')
      return undefined;
    const el = carril.current;
    const bloques = aLaVista
      .split(',')
      .map((i) => el?.children[Number(i)])
      .filter(Boolean);
    if (!bloques.length) return undefined;
    const mide = () => {
      setAlto(Math.max(...bloques.map((bloque) => bloque.offsetHeight)));
      // Lo que queda bajo el corte no se desplaza: si un foco lo movió, vuelve.
      // Solo si se movió: escribirlo siempre cancelaba el deslizamiento suave
      // recién lanzado por un nombre, y el carril no llegaba a su bloque
      if (el.scrollTop !== 0) el.scrollTop = 0;
    };
    mide();
    const ojo = new globalThis.ResizeObserver(mide);
    bloques.forEach((bloque) => ojo.observe(bloque));
    return () => ojo.disconnect();
  }, [altoDeLaVisible, aLaVista, cuantas]);

  const ir = (indice) => {
    const destino = Math.min(Math.max(indice, 0), tarjetas.length - 1);
    if (altoDeLaVisible && destino !== actual) {
      // De «Datos» a «Cuentas» se pasa por las de en medio: sus altos no
      // cuentan, solo el de salida y el de llegada
      viaje.current = destino;
      setALaVista(`${actual},${destino}`);
    }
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
    const posicion = el.scrollLeft / el.clientWidth;
    const llegada = Math.round(posicion);
    if (llegada !== actual) setActual(llegada);
    if (!altoDeLaVisible) return;
    if (viaje.current !== null) {
      if (Math.abs(posicion - viaje.current) > HOLGURA) return;
      viaje.current = null;
    }
    const una = Math.floor(posicion + HOLGURA);
    const otra = Math.ceil(posicion - HOLGURA);
    setALaVista(una === otra ? String(una) : `${una},${otra}`);
  };

  // Quien pone el dedo o la rueda manda: el viaje programado se da por dejado
  const sueltaElViaje = () => {
    viaje.current = null;
  };

  // Parado: cuenta solo la que ha quedado, llegara o no adonde iba. Donde el
  // navegador no avisa de que ha parado, basta con lo de arriba
  useEffect(() => {
    const el = carril.current;
    if (!altoDeLaVisible || !el) return undefined;
    const alAsentarse = () => {
      if (!el.clientWidth) return;
      viaje.current = null;
      setALaVista(String(Math.round(el.scrollLeft / el.clientWidth)));
    };
    el.addEventListener('scrollend', alAsentarse);
    return () => el.removeEventListener('scrollend', alAsentarse);
  }, [altoDeLaVisible]);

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
        <div ref={cajaDeNombres}>
          {pestanasRepartidas && (
            // La regla: la fila entera sin partir, solo para medirla. En una
            // caja sin alto que la recorta: invisible y todo, más ancha que la
            // pantalla la haría desplazarse de lado (/code-review)
            <div className="h-0 overflow-hidden" aria-hidden="true">
              <div
                ref={regla}
                data-testid="regla-de-nombres"
                className="pointer-events-none invisible flex w-max gap-1.5"
              >
                {tarjetas.map((tarjeta) => (
                  <span
                    key={tarjeta.clave}
                    // Lo que da ancho a un nombre, y nada más
                    className={`whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold ${
                      tarjeta.equipo ? 'border-l-4' : ''
                    }`}
                  >
                    {tarjeta.nombre}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div
            role="tablist"
            className={
              enDosFilas
                ? 'grid justify-start gap-1.5'
                : 'flex flex-wrap gap-1.5'
            }
            style={
              enDosFilas
                ? {
                    gridTemplateColumns: `repeat(${Math.ceil(cuantas / 2)}, max-content)`,
                  }
                : undefined
            }
          >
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
        onTouchStart={altoDeLaVisible ? sueltaElViaje : undefined}
        onWheel={altoDeLaVisible ? sueltaElViaje : undefined}
        onKeyDown={varias ? alTeclear : undefined}
        // Con el alto de la que se ve, las demás no lo estiran ni asoman por
        // debajo: cada una mide lo suyo y lo que sobra no se desplaza
        // Sin medida (0) no se fija nada: dejaría el carril cerrado
        style={altoDeLaVisible && alto ? { height: alto } : undefined}
        className={`relative flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-tinta rounded-xl ${
          altoDeLaVisible ? 'items-start overflow-y-hidden' : ''
        }`}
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
