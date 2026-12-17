import { useCallback, useEffect, useRef, useState } from 'react';
import {
  crearCompartidoUseCase,
  imagenDelCompartidoUseCase,
} from '../../composition/compartidos';
import { compartirImagen, copiarEnlace } from '../../utils/compartirEnlace';
import { ProblemaDelCompartido } from '../../domain/value_objects/Compartido';

/** El problema de la imagen (no se ha podido descargar): se reintenta solo ella. */
export const PROBLEMA_DE_LA_IMAGEN = 'IMAGE';

/**
 * Lo que hace la hoja de compartir (ADR-068, casos F): al abrirla crea el
 * compartido, con el tema de la app, el idioma y la zona de quien comparte, y
 * descarga la imagen de ese tema. Elegir el otro tema descarga la suya (la misma
 * referencia, otra ruta) sin dejar de enseñar la de antes hasta que llega: sin
 * parpadeo. «Enviar» solo con la imagen del tema elegido ya descargada, para que
 * la hoja del sistema salga en el mismo toque (Safari); si falla de verdad, se
 * copia el enlace.
 *
 * @param {{peticion: {kind: string, scope: string, targetId?: string|null, subjectId?: string|null}, temaInicial: 'light'|'dark', idioma: string, zona: string}} opciones
 */
export const useHojaDeCompartir = ({ peticion, temaInicial, idioma, zona }) => {
  // Lo que se pide, fijado al abrir: la hoja crea UN compartido
  const [pedido] = useState(() => ({
    ...peticion,
    theme: temaInicial,
    language: idioma,
    timeZone: zona,
  }));
  const [creado, setCreado] = useState(null);
  const [problemaAlCrear, setProblemaAlCrear] = useState(null);
  const [intento, setIntento] = useState(0);
  const [tema, setTema] = useState(temaInicial);
  // Cada tema: su imagen y su dirección local (object URL)
  const [imagenes, setImagenes] = useState({});
  // El último tema que se ha visto: se enseña mientras llega el elegido
  const [ultimoVisto, setUltimoVisto] = useState(null);
  const [fallidas, setFallidas] = useState(() => new Set());
  const [descargas, setDescargas] = useState(0);
  const temaElegido = useRef(temaInicial);
  const pidiendo = useRef(new Set());
  const direcciones = useRef([]);
  const montada = useRef(true);

  useEffect(() => {
    montada.current = true;
    const lasDeAhora = direcciones.current;
    return () => {
      montada.current = false;
      lasDeAhora.forEach((url) => globalThis.URL.revokeObjectURL(url));
    };
  }, []);

  useEffect(() => {
    let vigente = true;
    crearCompartidoUseCase.execute(pedido).then(
      (datos) => {
        if (vigente) setCreado(datos);
      },
      (error) => {
        if (vigente)
          setProblemaAlCrear(error?.problem ?? ProblemaDelCompartido.UNKNOWN);
      },
    );
    return () => {
      vigente = false;
    };
  }, [pedido, intento]);

  const descarga = useCallback((cual, ruta) => {
    if (pidiendo.current.has(cual)) return;
    pidiendo.current.add(cual);
    imagenDelCompartidoUseCase
      .execute(ruta)
      .then((imagen) => {
        if (!montada.current) return;
        const url = globalThis.URL.createObjectURL(imagen);
        direcciones.current.push(url);
        setImagenes((antes) => ({ ...antes, [cual]: { imagen, url } }));
        if (temaElegido.current === cual) setUltimoVisto(cual);
      })
      .catch(() => {
        if (!montada.current) return;
        pidiendo.current.delete(cual);
        setFallidas((antes) => new Set(antes).add(cual));
      });
  }, []);

  // La imagen del tema elegido, en cuanto hay compartido (y otra vez al reintentar)
  useEffect(() => {
    if (!creado || imagenes[tema] || fallidas.has(tema)) return;
    descarga(tema, creado.rutasDeLaImagen?.[tema]);
  }, [creado, tema, imagenes, fallidas, descarga, descargas]);

  const elige = useCallback(
    (cual) => {
      temaElegido.current = cual;
      setTema(cual);
      if (imagenes[cual]) setUltimoVisto(cual);
    },
    [imagenes],
  );

  const reintenta = useCallback(() => {
    if (!creado) {
      setProblemaAlCrear(null);
      setIntento((n) => n + 1);
      return;
    }
    setFallidas(new Set());
    setDescargas((n) => n + 1);
  }, [creado]);

  const lista = Boolean(creado && imagenes[tema]);

  /**
   * Comparte la imagen del tema elegido. `compartirImagen` sale en este mismo
   * toque, sin esperar nada antes. Si la hoja falla de verdad, copia el enlace.
   * @returns {Promise<string|undefined>} cómo acabó: 'copiado' o 'sinCopiar' si falló
   */
  const envia = useCallback(async () => {
    const delTema = imagenes[tema];
    if (!creado || !delTema) return undefined;
    const como = await compartirImagen({
      imagen: delTema.imagen,
      mensaje: creado.mensaje,
      url: creado.url,
    });
    if (como !== 'fallo') return como;
    return (await copiarEnlace(creado.url)) ? 'copiado' : 'sinCopiar';
  }, [creado, imagenes, tema]);

  const copia = useCallback(
    () => (creado ? copiarEnlace(creado.url) : Promise.resolve(false)),
    [creado],
  );

  let problema = problemaAlCrear;
  if (!problema && creado && fallidas.has(tema))
    problema = PROBLEMA_DE_LA_IMAGEN;

  return {
    tema,
    elige,
    lista,
    creando: !creado && !problemaAlCrear,
    problema,
    url: creado?.url ?? null,
    vista: imagenes[tema]?.url ?? imagenes[ultimoVisto]?.url ?? null,
    envia,
    copia,
    reintenta,
  };
};
