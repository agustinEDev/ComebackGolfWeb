import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Team } from '../../domain/value_objects/Team';

// La elegida, en el color macizo de su equipo: con un tinte suave no se
// distinguía de las demás, que van en arena (revisión, 25 nov 2026)
const COLOR_DEL_NOMBRE = {
  [Team.A]: 'border-l-team-a aria-selected:bg-team-a aria-selected:text-fondo',
  [Team.B]: 'border-l-team-b aria-selected:bg-team-b aria-selected:text-fondo',
};

// Cuánto puede faltar para dar por hecha una llegada (el encaje no cae siempre
// en el píxel exacto), en anchos de tarjeta
const HOLGURA = 0.02;

// Cuánto sin moverse para darlo por parado, donde el navegador no lo avisa
const QUIETO_MS = 150;
// Cuánto se apaga, se desenfoca y se encoge un bloque del todo fuera de su
// sitio; a mitad de camino, la mitad
const APAGADO = 0.8;
const DESENFOQUE_PX = 10;
const ENCOGIDO = 0.06;
// Lo que puede faltar para estar en su sitio: el navegador descansa a veces
// en una posición con décimas
const MARGEN_PX = 2;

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
 * @param {Array<{clave: string, nombre: string, equipo?: 'A'|'B', icono?: ComponentType, contenido: ReactNode}>} tarjetas
 * @param {string} [inicial] - La clave de la tarjeta con la que arranca
 * @param {boolean} [pestanasEnBarra] - Los nombres, en una barra de una sola
 *   fila a partes iguales, cada uno con su `icono` encima (el de su tarjeta).
 *   Para las secciones del perfil (Agustín, 23 dic 2026)
 * @param {boolean} [cambioConFundido] - Tocar un nombre cambia el bloque en su
 *   sitio, con un fundido corto, en vez de viajar de lado
 * @param {boolean} [altoDeLaVisible] - El carril mide lo que la tarjeta que se
 *   ve, no lo que la más alta: bajo un bloque corto del perfil quedaba un hueco
 */
const CarruselDeTarjetas = ({
  tarjetas,
  inicial,
  pestanasEnBarra = false,
  altoDeLaVisible = false,
  cambioConFundido = false,
}) => {
  const carril = useRef(null);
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
  const dedo = useRef(false);
  // Si ya se recolocó en esta parada, y la espera en marcha
  const corregido = useRef(false);
  const espera = useRef(null);
  // El bloque al que se acaba de llegar tocando su nombre: aparece con un
  // fundido corto. Solo por un toque: al entrar en la pantalla, nada
  const [fundido, setFundido] = useState(null);

  // Arranca en la suya sin que se vea el viaje desde la primera. `desde` no
  // cambia nunca: corre solo al montar
  useLayoutEffect(() => {
    const el = carril.current;
    if (el && desde > 0) el.scrollLeft = desde * el.clientWidth;
  }, [desde]);

  const cuantas = tarjetas.length;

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

  const asienta = useCallback(() => {
    const el = carril.current;
    // Con el dedo puesto no ha parado: lo sujeta él
    if (!el?.clientWidth || dedo.current) return;
    const posicion = el.scrollLeft / el.clientWidth;
    const destino = Math.round(posicion);
    if (Math.abs(posicion - destino) * el.clientWidth <= MARGEN_PX) {
      corregido.current = false;
    } else if (!corregido.current) {
      // Se quedó a medias: a su sitio, sin animar. Una sola vez por parada: si
      // el navegador descansa donde quiere (anchos con décimas), no se insiste
      corregido.current = true;
      el.scrollTo?.({ left: destino * el.clientWidth, behavior: 'auto' });
    }
    setALaVista(String(destino));
  }, []);
  const asientaEnUnRato = () => {
    clearTimeout(espera.current);
    espera.current = setTimeout(asienta, QUIETO_MS);
  };

  // En el perfil, tocar un nombre cambia el bloque EN SU SITIO, sin viaje de
  // lado: a mitad de camino se veían los dos bloques pegados, y en el iPhone el
  // cambio de alto cortaba la animación y dejaba el bloque a medias (Agustín,
  // 23 dic 2026). Deslizar con el dedo sigue pasando de bloque
  const enSuSitio = altoDeLaVisible || cambioConFundido;

  const ir = (indice) => {
    const destino = Math.min(Math.max(indice, 0), tarjetas.length - 1);
    if (enSuSitio) {
      // Quien toca un nombre no tiene el dedo en el carril, aunque el final
      // de su toque anterior no llegara (lo tocado se quitó de la pantalla)
      dedo.current = false;
      corregido.current = false;
      setALaVista(String(destino));
      if (cambioConFundido && destino !== actual) setFundido(destino);
    }
    setActual(destino);
    const el = carril.current;
    el?.scrollTo?.({
      left: destino * el.clientWidth,
      behavior: enSuSitio || sinMovimiento() ? 'auto' : 'smooth',
    });
  };

  // Al pasar de un bloque a otro con el dedo, el que se va y el que llega se
  // difuminan y se apagan según lo lejos que están de su sitio, y se aclaran al
  // llegar (Agustín, 23 dic 2026: se veían los dos enteros, pegados). Se escribe
  // en el propio bloque, sin repintar: solo opacidad, desenfoque y escala, que
  // no mueven la maqueta ni cortan el deslizamiento
  const difumina = (el, posicion) => {
    // Apagarse y desenfocarse no es moverse: quien pide menos movimiento lo ve
    // igual, sin el encogido
    const sinEncoger = sinMovimiento();
    [...el.children].forEach((bloque, i) => {
      const lejos = Math.abs(posicion - i);
      // En su sitio, nítido; y el que no asoma, sin nada puesto: un desenfoque
      // en lo que no se ve es trabajo de más para el móvil (revisor)
      const nitido = lejos < HOLGURA || lejos >= 1;
      bloque.style.opacity = nitido ? '' : String(1 - APAGADO * lejos);
      bloque.style.filter = nitido ? '' : `blur(${DESENFOQUE_PX * lejos}px)`;
      bloque.style.transform =
        nitido || sinEncoger ? '' : `scale(${1 - ENCOGIDO * lejos})`;
    });
  };

  const alDeslizar = () => {
    const el = carril.current;
    if (!el?.clientWidth) return;
    const posicion = el.scrollLeft / el.clientWidth;
    const llegada = Math.round(posicion);
    if (llegada !== actual) {
      setActual(llegada);
      // Pasado a otro deslizando, el efecto del toque anterior se quita: así
      // vuelve a salir la próxima vez que se toque el mismo nombre (/code-review)
      setFundido(null);
    }
    if (cambioConFundido) difumina(el, posicion);
    if (!altoDeLaVisible) return;
    asientaEnUnRato();
    const una = Math.floor(posicion + HOLGURA);
    const otra = Math.ceil(posicion - HOLGURA);
    // Entre dos, cuentan las dos ya (el alto sube); con una sola, cuando pare
    if (una !== otra) setALaVista(`${una},${otra}`);
  };

  // Un gesto nuevo: si vuelve a quedar a medias, se vuelve a colocar
  const alMoverLaRueda = () => {
    corregido.current = false;
  };
  const alPonerElDedo = () => {
    dedo.current = true;
    corregido.current = false;
  };
  const alQuitarElDedo = (e) => {
    // Con dos dedos en el carril, hasta que no se levanta el último sigue
    // sujeto. Los de fuera no cuentan: su final no llegaría aquí (revisor)
    if (e.targetTouches?.length > 0) return;
    dedo.current = false;
    asientaEnUnRato();
  };

  // El navegador que avisa de que ha parado (`scrollend`) ahorra la espera; el
  // que no (Safari hasta hace poco), la espera de arriba
  useEffect(() => {
    const el = carril.current;
    if (!altoDeLaVisible || !el) return undefined;
    el.addEventListener('scrollend', asienta);
    return () => {
      el.removeEventListener('scrollend', asienta);
      clearTimeout(espera.current);
    };
  }, [altoDeLaVisible, asienta]);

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
        <div
          role="tablist"
          className={
            pestanasEnBarra
              ? 'grid gap-1 rounded-tarjeta border border-contorno bg-tarjeta p-1'
              : 'flex flex-wrap gap-1.5'
          }
          // A partes iguales y en una fila, quepa lo que quepa: el nombre que
          // no entre en su parte se corta, no empuja a los demás. Sin margen a
          // los lados dentro de cada parte: a 320 px «Seguridad» se cortaba
          style={
            pestanasEnBarra
              ? { gridTemplateColumns: `repeat(${cuantas}, minmax(0, 1fr))` }
              : undefined
          }
        >
          {tarjetas.map((tarjeta, i) => {
            const Icono = pestanasEnBarra ? tarjeta.icono : null;
            return (
              <button
                key={tarjeta.clave}
                type="button"
                role="tab"
                id={idDelNombre(tarjeta.clave)}
                aria-selected={i === actual}
                aria-controls={`tarjeta-${tarjeta.clave}`}
                onClick={() => ir(i)}
                className={`${
                  pestanasEnBarra
                    ? 'flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl border border-transparent py-1.5'
                    : 'rounded-full border border-contorno bg-tarjeta px-3 py-1'
                } text-xs font-semibold text-tinta-suave ${
                  tarjeta.equipo
                    ? `border-l-4 ${COLOR_DEL_NOMBRE[tarjeta.equipo]}`
                    : // Lo elegido, con la variante del propio atributo
                      'aria-selected:border-forest aria-selected:bg-lime aria-selected:text-forest'
                } focus:outline-none focus-visible:ring-2 focus-visible:ring-tinta`}
              >
                {Icono && (
                  <Icono className="h-[18px] w-[18px]" aria-hidden="true" />
                )}
                {pestanasEnBarra ? (
                  <span className="max-w-full truncate">{tarjeta.nombre}</span>
                ) : (
                  tarjeta.nombre
                )}
              </button>
            );
          })}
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
        onTouchStart={altoDeLaVisible ? alPonerElDedo : undefined}
        onTouchEnd={altoDeLaVisible ? alQuitarElDedo : undefined}
        onTouchCancel={altoDeLaVisible ? alQuitarElDedo : undefined}
        onWheel={altoDeLaVisible ? alMoverLaRueda : undefined}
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
            className={`w-full flex-none snap-center ${
              fundido === i ? 'bloque-que-aparece' : ''
            }`}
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
