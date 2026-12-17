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
  compartirImagen,
  copiarEnlace,
  seComparteLaImagen,
} from '../../utils/compartirEnlace';
import { hayCompartirDeLaApp } from '../../utils/compartirDelMovil';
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
 * Lo que hace la hoja de compartir (ADR-068, casos F). El tema va en el enlace (la
 * página `/c/` y la vista previa de WhatsApp enseñan el suyo), así que hay un
 * compartido POR TEMA, creado cuando hace falta: al abrir, el del tema de la app;
 * al elegir el otro, el suyo, una sola vez. Cada uno trae su imagen, que se
 * descarga para compartirla como fichero; mientras llega la del tema elegido, se
 * sigue viendo la de antes (sin parpadeo).
 *
 * «Enviar» comparte en el mismo toque (Safari): en el móvil necesita la imagen ya
 * descargada; en el ordenador abre WhatsApp Web con el enlace, sin esperarla. Si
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
  // Por tema: lo creado, su imagen, su dirección local y su problema
  const [estados, setEstados] = useState({});
  const [ultimoVisto, setUltimoVisto] = useState(null);
  const [intento, setIntento] = useState(0);
  // Si ese tema ya tiene su imagen o su problema: leído al correr el efecto
  const yaEsta = useEffectEvent((cual) =>
    Boolean(estados[cual]?.imagen || estados[cual]?.problema),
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
            pon({ imagen, url });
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
  // En el móvil (y en la app, con su hoja) se comparte el fichero; en el
  // ordenador basta el enlace. En la app, si la imagen falla o no la hay, su hoja
  // manda el texto y el enlace: nunca se queda bloqueado
  const sinImagenQueEsperar =
    hayCompartirDeLaApp() &&
    (delTema?.problema === PROBLEMA_DE_LA_IMAGEN ||
      delTema?.problema === SIN_IMAGEN);
  const lista = Boolean(
    creado && (delTema.imagen || !seComparteLaImagen() || sinImagenQueEsperar),
  );

  /**
   * Comparte el del tema elegido, en este mismo toque, sin esperar nada antes.
   * @returns {Promise<string|undefined>} cómo acabó ('fallo' si la hoja falló)
   */
  const envia = useCallback(() => {
    if (!lista) return Promise.resolve(undefined);
    return compartirImagen({
      imagen: delTema.imagen ?? null,
      mensaje: creado.mensaje,
      url: creado.url,
    });
  }, [lista, delTema, creado]);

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
