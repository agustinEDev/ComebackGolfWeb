import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import {
  crearCompartidoUseCase,
  imagenDelCompartidoUseCase,
} from '../../composition/compartidos';
import {
  compartirLoCompartido,
  copiarEnlace,
} from '../../utils/compartirEnlace';
import { ProblemaDelCompartido } from '../../domain/value_objects/Compartido';

/** La imagen no se ha podido descargar: se reintenta solo ella. */
export const PROBLEMA_DE_LA_IMAGEN = 'IMAGE';
/** Lo creado no trae imagen de ese tema: no hay nada que reintentar. */
export const SIN_IMAGEN = 'NO_IMAGE';

/**
 * Lo pedido una vez, guardado en la memoria de la pantalla mientras siga montada:
 * volver a abrir la hoja, cambiar de pestaña o el doble efecto de StrictMode no
 * repiten el POST ni la descarga. Lo que falla se olvida, para poder reintentarlo.
 * La clave lleva la petición entera: otra competición, partido o jugador nunca
 * reutiliza lo de otro.
 */
const unaVez = (memoria, clave, pide) => {
  memoria.promesas ??= new Map();
  let promesa = memoria.promesas.get(clave);
  if (!promesa) {
    promesa = pide();
    memoria.promesas.set(clave, promesa);
    promesa.catch(() => {
      if (memoria.promesas.get(clave) === promesa)
        memoria.promesas.delete(clave);
    });
  }
  return promesa;
};

/**
 * Lo que hace la hoja de compartir (ADR-069, casos F). El tema va en el enlace (la
 * página `/c/` y la vista previa de WhatsApp enseñan el suyo), así que hay un
 * compartido POR TEMA, creado cuando hace falta: al abrir, el del tema de la app;
 * al elegir el otro, el suyo, una sola vez. Cada uno trae su imagen, que se
 * descarga solo para la vista previa de la hoja; mientras llega la del tema
 * elegido, se sigue viendo la de antes (sin parpadeo).
 *
 * «Enviar» comparte en el mismo toque (Safari) SOLO el mensaje y el enlace, sin
 * esperar a la imagen: la pone WhatsApp con la vista previa del enlace (en la fila
 * de recientes de iOS se quedaba solo con la imagen; decidido el 17 dic 2026). Si
 * la hoja del sistema falla de verdad, lo dice ('fallo') y la hoja enseña el
 * enlace: copiarlo tras esperar a la hoja ya no lo deja Safari.
 *
 * @param {{peticion: {kind: string, scope: string, targetId?: string|null, subjectId?: string|null}, temaInicial: 'light'|'dark', idioma: string, zona: string, memoria: Object}} opciones
 */
export const useHojaDeCompartir = ({
  peticion,
  temaInicial,
  idioma,
  zona,
  memoria,
}) => {
  // Lo que se pide, fijado al abrir; el tema va aparte, uno por compartido
  const [base] = useState(() => ({
    ...peticion,
    language: idioma,
    timeZone: zona,
  }));
  // Quién es esta petición en la memoria de la pantalla
  const [identidad] = useState(() =>
    [peticion.kind, peticion.scope, peticion.targetId, peticion.subjectId]
      .map((parte) => parte ?? '')
      .join('|'),
  );
  const [tema, setTema] = useState(temaInicial);
  // Por tema: lo creado, la dirección local de su imagen (la vista previa) y su problema
  const [estados, setEstados] = useState({});
  const [ultimoVisto, setUltimoVisto] = useState(null);
  const [intento, setIntento] = useState(0);
  // Si ese tema ya tiene su vista previa o su problema: leído al correr el efecto
  const yaEsta = useEffectEvent((cual) =>
    Boolean(estados[cual]?.url || estados[cual]?.problema),
  );
  const temaElegido = useRef(temaInicial);
  const direcciones = useRef([]);

  useEffect(() => {
    const lasDeAhora = direcciones.current;
    return () =>
      lasDeAhora.forEach((url) => globalThis.URL.revokeObjectURL(url));
  }, []);

  useEffect(() => {
    if (yaEsta(tema)) return undefined;
    let vigente = true;
    const pon = (cambio) => {
      if (!vigente) return;
      setEstados((antes) => ({
        ...antes,
        [tema]: { ...antes[tema], ...cambio },
      }));
    };
    unaVez(memoria, `${identidad}|crear|${tema}`, () =>
      crearCompartidoUseCase.execute({ ...base, theme: tema }),
    ).then(
      (creado) => {
        if (!vigente) return;
        pon({ creado });
        const ruta = creado.rutasDeLaImagen?.[tema];
        if (!ruta) {
          pon({ problema: SIN_IMAGEN });
          return;
        }
        unaVez(memoria, `${identidad}|imagen|${tema}`, () =>
          imagenDelCompartidoUseCase.execute(ruta),
        ).then(
          (imagen) => {
            if (!vigente) return;
            const url = globalThis.URL.createObjectURL(imagen);
            direcciones.current.push(url);
            pon({ url });
            if (temaElegido.current === tema) setUltimoVisto(tema);
          },
          () => pon({ problema: PROBLEMA_DE_LA_IMAGEN }),
        );
      },
      (error) =>
        pon({ problema: error?.problem ?? ProblemaDelCompartido.UNKNOWN }),
    );
    return () => {
      vigente = false;
    };
  }, [tema, intento, base, memoria, identidad]);

  const elige = useCallback(
    (cual) => {
      temaElegido.current = cual;
      setTema(cual);
      if (estados[cual]?.url) setUltimoVisto(cual);
    },
    [estados],
  );

  const reintenta = useCallback(() => {
    setEstados((antes) => ({
      ...antes,
      [tema]: { ...antes[tema], problema: null },
    }));
    setIntento((n) => n + 1);
  }, [tema]);

  const delTema = estados[tema];
  const creado = delTema?.creado ?? null;
  // «Enviar» comparte solo el mensaje y el enlace: listo en cuanto existe el
  // compartido. La imagen es solo la vista previa de la hoja
  const lista = Boolean(creado);

  /**
   * Comparte el del tema elegido, en este mismo toque, sin esperar nada antes.
   * @returns {Promise<string|undefined>} cómo acabó ('fallo' si la hoja falló)
   */
  const envia = useCallback(() => {
    if (!creado) return Promise.resolve(undefined);
    return compartirLoCompartido({ mensaje: creado.mensaje, url: creado.url });
  }, [creado]);

  const copia = useCallback(
    () => (creado ? copiarEnlace(creado.url) : Promise.resolve(false)),
    [creado],
  );

  const problema = delTema?.problema ?? null;
  return {
    tema,
    elige,
    lista,
    creando: !creado && !problema,
    problema,
    url: creado?.url ?? null,
    vista: delTema?.url ?? estados[ultimoVisto]?.url ?? null,
    envia,
    copia,
    reintenta,
  };
};
